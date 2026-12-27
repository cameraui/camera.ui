import { APP_SERVER_NAME } from '@camera.ui/common/utils';
import { readFileSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { NVR_PLUGIN_NAMES } from '../plugins/nvrNames.js';
import { checkContainer } from './container.js';
import { checkHardware } from './hardware.js';
import { msg } from './message.js';
import { answers } from './network.js';
import { recordingsPath } from './recordings.js';
import { localizeReport, reportText } from './render.js';
import { checkStorage } from './storage.js';
import { checkSystem } from './system.js';
import { nodeAvVersion } from './versions.js';

import type { DiagnosticMessage, Report, Section } from './types.js';

const SELF = fileURLToPath(import.meta.url);
const PACKAGE_PATHS = ['../../package.json', '../../../package.json'];

const { values: options } = parseArgs({
  options: {
    data: { type: 'string', default: process.cwd() },
    port: { type: 'string', default: '3443' },
    launcher: { type: 'string', default: '?' },
    json: { type: 'boolean', default: false },
  },
});

function serverVersion(): string {
  for (const path of PACKAGE_PATHS) {
    try {
      const manifest = JSON.parse(readFileSync(join(dirname(SELF), path), 'utf8'));
      if (manifest.name === APP_SERVER_NAME) return manifest.version;
    } catch {
      // the other layout
    }
  }
  return '?';
}

async function attempt(id: DiagnosticMessage, check: () => Section | undefined | Promise<Section>): Promise<Section | undefined> {
  try {
    return await check();
  } catch {
    return { id, checks: [{ label: msg(id), status: 'error', value: msg('section_failed') }] };
  }
}

async function localReport(): Promise<Report> {
  const version = serverVersion();
  const port = Number(options.port);
  const running = await answers('127.0.0.1', port);
  const versions: Section = {
    id: 'versions',
    checks: [
      { label: msg('server'), status: 'info', value: version },
      { label: msg('launcher'), status: 'info', value: options.launcher },
      { label: msg('node'), status: 'info', value: process.version },
      { label: msg('node_av'), status: 'info', value: nodeAvVersion() },
      {
        label: msg('server_process'),
        status: running ? 'ok' : 'error',
        value: msg(running ? 'server_answers' : 'server_silent', { port: String(port) }),
        hint: running ? undefined : msg('server_silent_hint'),
      },
    ],
  };

  return {
    createdAt: Date.now(),
    scope: 'local',
    sections: [
      await attempt('system', () => checkSystem(version)),
      await attempt('container', () => checkContainer(options.data)),
      versions,
      await attempt('storage', async () => checkStorage(options.data, await recordingsPath(options.data, NVR_PLUGIN_NAMES[0]))),
      await attempt('hardware', async () => (await checkHardware(join(dirname(SELF), `probe${extname(SELF)}`), [{ type: 'auto' }])).section),
    ].filter((section) => section !== undefined),
  };
}

const report = await localReport();
const localized = localizeReport(report, 'en');
process.stdout.write(options.json ? `${JSON.stringify(localized, null, 2)}\n` : reportText(report));
process.exitCode = localized.errors ? 1 : 0;
