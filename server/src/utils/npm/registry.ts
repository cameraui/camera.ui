import { createHash } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { chmod, mkdir, mkdtemp, readdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { lte, prerelease, rcompare } from 'semver';
import { extract, list } from 'tar';
import { EnvHttpProxyAgent, ProxyAgent, fetch } from 'undici';

import { resolveNpmOptions } from './auth.js';

import type { Dispatcher } from 'undici';

const CORGI_ACCEPT = 'application/vnd.npm.install-v1+json; q=1.0, application/json; q=0.8, */*';
const FULL_ACCEPT = 'application/json';
const REQUEST_TIMEOUT_MS = 5 * 60 * 1000;
const RETRIES = 2;
const RETRY_DELAY_MS = 500;
const MAX_DOCUMENT_BYTES = 32 * 1024 * 1024;
const MAX_TARBALL_BYTES = 1024 * 1024 * 1024;
const MAX_UNPACKED_BYTES = 4 * 1024 * 1024 * 1024;
const MAX_ENTRIES = 100_000;
const PACKAGE_NAME = /^(?:@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/i;

export interface PackageDist {
  tarball: string;
  integrity?: string;
  shasum?: string;
}

export interface PackageManifest {
  name: string;
  version: string;
  dist: PackageDist;
  bin?: string | Record<string, string>;
  engines?: Record<string, string>;
  os?: string[];
  cpu?: string[];
  deprecated?: string;
  displayName?: string;
  cameraui?: { protocolLevel?: number; workerProtocol?: { level?: number; min?: number }; libc?: string[] };
  [key: string]: unknown;
}

export interface Packument {
  name: string;
  'dist-tags': Record<string, string>;
  versions: Record<string, PackageManifest>;
  time?: Record<string, string> & { modified?: string };
  description?: string;
  homepage?: string;
  keywords?: string[];
  license?: string;
  maintainers?: { name?: string; email?: string }[];
  repository?: { url?: string };
  bugs?: { url?: string };
  displayName?: string;
  [key: string]: unknown;
}

export interface SearchObject {
  name: string;
  version: string;
  description?: string;
  keywords?: string[];
  links?: Record<string, string>;
  author?: { name?: string };
  publisher?: { username?: string };
  date?: string;
}

export interface RegistryError extends Error {
  code?: string;
  statusCode?: number;
}

let dispatcher: Dispatcher | undefined;

export async function fetchPackument(name: string, full: boolean): Promise<Packument> {
  const url = packumentUrl(name);

  try {
    return await fetchJson<Packument>(url, full ? FULL_ACCEPT : CORGI_ACCEPT);
  } catch (error) {
    // not every registry serves the abbreviated document
    if (!full && (error as RegistryError).code === 'E404') {
      return fetchJson<Packument>(url, FULL_ACCEPT);
    }
    throw error;
  }
}

export async function fetchVersionManifest(name: string, version: string): Promise<PackageManifest> {
  return fetchJson<PackageManifest>(`${packumentUrl(name)}/${encodeURIComponent(version)}`, FULL_ACCEPT);
}

export function resolveManifest(packument: Packument, spec: string, wanted: string): PackageManifest {
  const tagged = liveDistTags(packument)[wanted];
  const version = tagged ?? wanted;
  const manifest = packument.versions?.[version];

  if (!manifest) {
    throw registryError(`No matching version found for ${spec}`, 'ETARGET');
  }

  return { ...manifest, _resolved: manifest.dist?.tarball, _integrity: manifest.dist?.integrity };
}

export function liveDistTags(packument: Packument): Record<string, string> {
  const versions = packument.versions ?? {};
  const tags = packument['dist-tags'] ?? {};
  if (!Object.values(tags).some((version) => versions[version]?.deprecated)) return tags;

  const live = Object.keys(versions)
    .filter((version) => !versions[version].deprecated)
    .sort(rcompare);
  const result: Record<string, string> = {};
  for (const [tag, version] of Object.entries(tags)) {
    if (!versions[version]?.deprecated) {
      result[tag] = version;
      continue;
    }
    // a deprecated version hands its tag to the newest live version before it on the same track
    const track = prerelease(version)?.[0];
    const fallback = live.find((entry) => lte(entry, version) && prerelease(entry)?.[0] === track);
    if (fallback) result[tag] = fallback;
  }
  return result;
}

export async function searchRegistry(query: string, size: number): Promise<SearchObject[]> {
  const registry = registryFor();
  const url = `${trimSlashes(registry)}/-/v1/search?text=${encodeURIComponent(query)}&size=${size}`;
  const result = await fetchJson<{ objects?: { package: SearchObject }[] }>(url, FULL_ACCEPT);

  return (result.objects ?? []).map((entry) => entry.package);
}

export async function extractTarball(manifest: PackageManifest, dest: string, signal?: AbortSignal): Promise<void> {
  await withVerifiedTarball(manifest, (tarball) => unpackTarball(tarball, dest, manifest), signal);
}

export async function readTarballEntry(manifest: PackageManifest, fileName: string, maxBytes: number): Promise<Buffer | undefined> {
  return withVerifiedTarball(manifest, async (tarball) => {
    let content: Buffer | undefined;
    await list({
      file: tarball,
      filter: (path, entry) => path.slice(path.indexOf('/') + 1) === fileName && 'size' in entry && entry.size <= maxBytes,
      onEntry: async (entry) => {
        content ??= Buffer.from(await entry.arrayBuffer());
      },
    });
    return content;
  });
}

export async function unpackTarball(file: string, dest: string, manifest: Pick<PackageManifest, 'name' | 'bin'>): Promise<void> {
  await emptyDir(dest);
  let entries = 0;
  let bytes = 0;
  await extract({
    file,
    cwd: dest,
    strip: 1,
    chmod: false,
    noMtime: true,
    preserveOwner: false,
    filter: (_path, entry) => {
      if (entry.type.endsWith('Link')) {
        return false;
      }
      entries++;
      bytes += 'size' in entry ? entry.size : 0;
      if (entries > MAX_ENTRIES || bytes > MAX_UNPACKED_BYTES) {
        throw registryError(`${manifest.name} unpacks to more than ${MAX_ENTRIES} files or ${MAX_UNPACKED_BYTES} bytes`, 'ETOOLARGE');
      }
      entry.mode = entryMode(manifest, entry.path, entry.mode ?? 0, entry.type);
      return entry.type.endsWith('File');
    },
  });
}

export async function readTarballPackageJson(file: string): Promise<Record<string, any>> {
  let manifest: string | undefined;
  await list({
    file,
    filter: (path) => /^[^/]+\/package\.json$/.test(path),
    onEntry: async (entry) => {
      manifest = await entry.text();
    },
  });

  if (manifest === undefined) {
    throw new Error('The archive has no package.json at its top level.');
  }
  return JSON.parse(manifest);
}

export async function markBins(manifest: PackageManifest, dir: string): Promise<void> {
  await Promise.all(
    packageBins(manifest).map(async (bin) => {
      const path = join(dir, bin);
      const { mode } = await stat(path);
      await chmod(path, mode | 0o111);
    }),
  );
}

export function registryFor(name?: string): string {
  const options = resolveNpmOptions();
  const scope = name?.startsWith('@') ? name.slice(0, name.indexOf('/')) : '';
  const scoped = scope ? options[`${scope}:registry`] : '';

  return scoped || options.registry || 'https://registry.npmjs.org/';
}

export function authHeaders(url: string): Record<string, string> {
  const options = resolveNpmOptions();

  for (const key of nerfDarts(url)) {
    const token = options[`${key}:_authToken`];
    if (token) {
      return { authorization: `Bearer ${token}` };
    }

    const auth = options[`${key}:_auth`];
    if (auth) {
      return { authorization: `Basic ${auth}` };
    }

    const username = options[`${key}:username`];
    const password = options[`${key}:_password`];
    if (username && password) {
      const decoded = Buffer.from(password, 'base64').toString('utf8');
      return { authorization: `Basic ${Buffer.from(`${username}:${decoded}`).toString('base64')}` };
    }
  }

  return {};
}

function packumentUrl(name: string): string {
  if (!PACKAGE_NAME.test(name)) throw registryError(`${name} is not a valid package name`, 'EINVALIDPACKAGENAME');
  return `${trimSlashes(registryFor(name))}/${name.replace('/', '%2f')}`;
}

function trimSlashes(url: string): string {
  return url.replace(/\/+$/, '');
}

function nerfDarts(url: string): string[] {
  const parsed = new URL(url);
  const segments = parsed.pathname.split('/').filter(Boolean);
  const darts: string[] = [];

  for (let depth = segments.length; depth >= 0; depth--) {
    darts.push(`//${parsed.host}/${segments.slice(0, depth).join('/')}${depth > 0 ? '/' : ''}`.replace(/\/+$/, '/'));
  }

  return [...new Set(darts)];
}

function requestDispatcher(): Dispatcher {
  if (dispatcher) {
    return dispatcher;
  }

  const options = resolveNpmOptions();
  const proxy = options['https-proxy'] || options.proxy;

  dispatcher = proxy ? new ProxyAgent({ uri: proxy, connectTimeout: 30_000 }) : new EnvHttpProxyAgent({ connectTimeout: 30_000 });
  return dispatcher;
}

async function fetchJson<T>(url: string, accept: string): Promise<T> {
  const response = await request(url, accept);
  return JSON.parse((await readLimited(response, MAX_DOCUMENT_BYTES)).toString('utf8')) as T;
}

async function readLimited(response: Response, maxBytes: number): Promise<Buffer> {
  const tooLarge = (): RegistryError => registryError(`${response.url} answered with more than ${maxBytes} bytes`, 'ETOOLARGE');
  if (Number(response.headers.get('content-length')) > maxBytes) {
    await response.body?.cancel();
    throw tooLarge();
  }

  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response.body ?? []) {
    size += chunk.byteLength;
    if (size > maxBytes) throw tooLarge();
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function withVerifiedTarball<T>(manifest: PackageManifest, use: (tarball: string) => Promise<T>, signal?: AbortSignal): Promise<T> {
  const staging = await mkdtemp(join(tmpdir(), 'camera.ui-pkg-'));
  const tarball = join(staging, 'package.tgz');

  try {
    const [sha512, sha1] = await download(manifest.dist.tarball, tarball, ['sha512', 'sha1'], signal);
    verifyIntegrity(manifest, sha512, sha1);
    return await use(tarball);
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}

async function request(url: string, accept: string, signal?: AbortSignal): Promise<Response> {
  let lastError: RegistryError | undefined;

  for (let attempt = 0; attempt <= RETRIES; attempt++) {
    if (attempt > 0) {
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS * attempt));
    }
    signal?.throwIfAborted();

    try {
      const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
      const response = (await fetch(url, {
        headers: { accept, 'user-agent': userAgent(), ...authHeaders(url) },
        dispatcher: requestDispatcher(),
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        redirect: 'follow',
      })) as unknown as Response;

      if (response.ok) {
        return response;
      }

      lastError = httpError(url, response.status);

      // npm-registry-fetch retries 408, 429 and 5xx only, the rest stays failed
      if (response.status < 500 && response.status !== 429 && response.status !== 408) {
        break;
      }
    } catch (error) {
      signal?.throwIfAborted();
      lastError = error as RegistryError;
    }
  }

  throw lastError ?? registryError(`Request failed: ${url}`, 'EUNKNOWN');
}

export async function download(url: string, dest: string, algorithms: string[], signal?: AbortSignal): Promise<Buffer[]> {
  const response = await request(url, '*/*', signal);
  if (!response.body) {
    throw registryError(`Empty response for ${url}`, 'EEMPTYBODY');
  }

  if (Number(response.headers.get('content-length')) > MAX_TARBALL_BYTES) {
    await response.body.cancel();
    throw registryError(`${url} is larger than ${MAX_TARBALL_BYTES} bytes`, 'ETOOLARGE');
  }

  const hashes = algorithms.map((algorithm) => createHash(algorithm));
  const body = Readable.fromWeb(response.body as never);
  let size = 0;

  body.on('data', (chunk: Buffer) => {
    size += chunk.length;
    if (size > MAX_TARBALL_BYTES) {
      body.destroy(registryError(`${url} is larger than ${MAX_TARBALL_BYTES} bytes`, 'ETOOLARGE'));
      return;
    }
    for (const hash of hashes) {
      hash.update(chunk);
    }
  });

  await pipeline(body, createWriteStream(dest));

  return hashes.map((hash) => hash.digest());
}

export async function fetchText(url: string): Promise<string> {
  const response = await request(url, 'text/plain');
  return (await readLimited(response, MAX_DOCUMENT_BYTES)).toString('utf8');
}

function verifyIntegrity(manifest: PackageManifest, sha512Digest: Buffer, sha1Digest: Buffer): void {
  const sha512 = `sha512-${sha512Digest.toString('base64')}`;
  const expected = manifest.dist.integrity;

  if (expected) {
    const matches = expected
      .split(/\s+/)
      .filter(Boolean)
      .some((entry) => entry === sha512);

    if (!matches) {
      throw registryError(`Integrity check failed for ${manifest.name}@${manifest.version}: expected ${expected}, got ${sha512}`, 'EINTEGRITY');
    }
    return;
  }

  if (manifest.dist.shasum) {
    const actual = sha1Digest.toString('hex');
    if (actual !== manifest.dist.shasum) {
      throw registryError(`Integrity check failed for ${manifest.name}@${manifest.version}: expected ${manifest.dist.shasum}, got ${actual}`, 'EINTEGRITY');
    }
    return;
  }

  throw registryError(`No integrity published for ${manifest.name}@${manifest.version}`, 'EINTEGRITY');
}

function entryMode(manifest: Pick<PackageManifest, 'name' | 'bin'>, path: string, mode: number, type: string): number {
  const floor = /Directory|GNUDumpDir/.test(type) ? 0o777 : type.endsWith('File') ? 0o666 : 0;
  const executable = isPackageBin(manifest, path) ? 0o111 : 0;

  return mode | floor | executable | 0o600;
}

function isPackageBin(manifest: Pick<PackageManifest, 'name' | 'bin'>, path: string): boolean {
  const relative = path.replace(/^[^\\/]*\//, '');
  return packageBins(manifest).includes(relative);
}

function packageBins(manifest: Pick<PackageManifest, 'name' | 'bin'>): string[] {
  if (!manifest.bin) {
    return [];
  }
  return Object.values(typeof manifest.bin === 'string' ? { [manifest.name]: manifest.bin } : manifest.bin);
}

async function emptyDir(dir: string): Promise<void> {
  await mkdir(dir, { recursive: true });

  const entries = await readdir(dir);
  await Promise.all(entries.map((entry) => rm(join(dir, entry), { recursive: true, force: true })));
}

function userAgent(): string {
  return `camera.ui/${process.env.npm_package_version ?? 'server'} node/${process.version}`;
}

function httpError(url: string, status: number): RegistryError {
  const code = status === 404 ? 'E404' : `E${status}`;
  const error = registryError(`${status} ${statusText(status)} - GET ${url}`, code);
  error.statusCode = status;
  return error;
}

function statusText(status: number): string {
  if (status === 404) {
    return 'Not Found';
  }
  if (status === 401) {
    return 'Unauthorized';
  }
  if (status === 403) {
    return 'Forbidden';
  }
  return 'Error';
}

function registryError(message: string, code: string): RegistryError {
  const error = new Error(message) as RegistryError;
  error.code = code;
  return error;
}

export function resetDispatcher(): void {
  dispatcher = undefined;
}
