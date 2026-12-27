import { isText } from '@camera.ui/locales';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const LITERAL = /(['"`])([a-z][a-z0-9_]*(?:\.[\w-]+)+)\1/g;
const COMPOSED = /`([a-z][a-z0-9_]*\.[^`\s]*\$\{[^`]*)`/g;
const CALL = /(?<![\w.])(?:\$?t|te|i18n\.global\.te?|i18nGlobal\.te?)\(\s*(?=['"`])/g;

const { values: options, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    unused: { type: 'boolean' },
    // another app with its own texts: --texts locales/en folder
    texts: { type: 'string' },
  },
});
const roots = [...(options.texts ? [] : [resolve(import.meta.dirname, '../src')]), ...positionals.map((path) => resolve(path))];

const texts = await loadTexts();
const topics = new Set([...texts.keys()].map((key) => key.split('.')[0]));
const groups = new Set([...texts.keys()].map(groupOf));
const used = new Set();
const problems = [];

for (const root of roots) {
  for (const file of filesIn(root)) check(file, readFileSync(file, 'utf8'));
}

if (options.unused) {
  for (const key of texts.keys()) if (!used.has(key)) console.log(key);
} else {
  for (const problem of problems) console.log(problem);
  console.log(`${used.size} of ${texts.size} texts in use, ${problems.length} problems`);
  process.exitCode = problems.length ? 1 : 0;
}

function check(file, source) {
  const report = (index, message) => problems.push(`${relative(process.cwd(), file)}:${source.slice(0, index).split('\n').length} ${message}`);

  for (const match of source.matchAll(LITERAL)) {
    if (texts.has(match[2])) used.add(match[2]);
    else if (groups.has(groupOf(match[2])) && match[2].split('.').length === 3) report(match.index, `no text for ${match[2]}`);
  }

  for (const match of source.matchAll(COMPOSED)) {
    if (topics.has(match[1].split('.')[0]) && !markComposed(match[1])) report(match.index, `no text for ${match[1]}`);
  }

  for (const match of source.matchAll(CALL)) {
    const start = match.index + match[0].length;
    const key = stringAt(source, start);
    if (key === undefined) continue;
    if (key.includes('${')) {
      if (!key.startsWith('${') && !markComposed(key)) report(start, `no text for ${key}`);
      continue;
    }
    if (!texts.has(key)) {
      if (key.split('.').length !== 3 || !groups.has(groupOf(key))) report(start, `no text for ${key}`);
      continue;
    }
    if (!match[0].includes('te(')) checkParams(source, start + key.length + 2, key, (message) => report(start, message));
  }
}

function groupOf(key) {
  return key.split('.').slice(0, 2).join('.');
}

function markComposed(template) {
  const pattern = new RegExp(`^${withoutExpressions(template).map(escapeRegExp).join('[\\w.-]+')}$`);
  const matches = [...texts.keys()].filter((key) => pattern.test(key));
  matches.forEach((key) => used.add(key));
  return matches.length > 0;
}

function checkParams(source, index, key, report) {
  const wanted = texts.get(key);
  const rest = source.slice(index).trimStart();
  if (rest.startsWith(')')) {
    if (wanted.size) report(`${key} needs ${[...wanted].join(', ')}`);
    return;
  }
  const object = /^,\s*\{/.exec(rest);
  if (!object) {
    if (rest.startsWith(',') && wanted.size) report(`${key} gets no names, needs ${[...wanted].join(', ')}`);
    return;
  }
  const body = balanced(rest, object[0].length - 1);
  if (body === undefined || body.includes('...')) return;
  const names = splitTop(body)
    .map((part) => /^\s*['"]?(\w+)/.exec(part)?.[1])
    .filter(Boolean);
  const missing = [...wanted].filter((name) => !names.includes(name));
  const extra = names.filter((name) => !wanted.has(name) && name !== 'count' && name !== 'locale');
  if (missing.length) report(`${key} needs ${missing.join(', ')}`);
  if (extra.length) report(`${key} does not know ${extra.join(', ')}`);
}

function stringAt(source, index) {
  const quote = source[index];
  let depth = 0;
  for (let i = index + 1; i < source.length; i++) {
    if (source[i] === '\\') i++;
    else if (quote === '`' && source.startsWith('${', i)) depth++;
    else if (depth && source[i] === '}') depth--;
    else if (!depth && source[i] === quote) return source.slice(index + 1, i);
  }
  return undefined;
}

function withoutExpressions(template) {
  const parts = [''];
  let depth = 0;
  for (let i = 0; i < template.length; i++) {
    if (template.startsWith('${', i)) {
      if (!depth) parts.push('');
      depth++;
      i++;
    } else if (depth && template[i] === '{') depth++;
    else if (depth && template[i] === '}') depth--;
    else if (!depth) parts[parts.length - 1] += template[i];
  }
  return parts;
}

function balanced(source, open) {
  let depth = 0;
  for (let i = open; i < source.length; i++) {
    if ('{(['.includes(source[i])) depth++;
    else if ('})]'.includes(source[i]) && --depth === 0) return source.slice(open + 1, i);
  }
  return undefined;
}

function splitTop(body) {
  const parts = [''];
  let depth = 0;
  for (const char of body) {
    if ('{(['.includes(char)) depth++;
    else if ('})]'.includes(char)) depth--;
    if (char === ',' && !depth) parts.push('');
    else parts[parts.length - 1] += char;
  }
  return parts;
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function filesIn(root) {
  return readdirSync(root, { recursive: true })
    .map((name) => join(root, name))
    .filter((name) => /\.(ts|vue)$/.test(name) && !name.endsWith('.d.ts') && !name.includes('__tests__'));
}

async function loadTexts() {
  const found = new Map();
  if (options.texts) {
    for (const file of readdirSync(options.texts)) collect(JSON.parse(readFileSync(join(options.texts, file), 'utf8')), `${file.replace('.json', '')}.`);
  } else {
    const { texts: all } = await import(new URL('./en.js', import.meta.resolve('@camera.ui/locales/interface')));
    collect(all, '');
  }
  return found;

  function collect(node, prefix) {
    for (const [key, value] of Object.entries(node)) {
      if (isText(value)) found.set(prefix + key, placeholdersOf(value));
      else collect(value, `${prefix}${key}.`);
    }
  }
}

function placeholdersOf(text) {
  const all = typeof text === 'string' ? text : Object.values(text).join(' ');
  const names = new Set([...all.replace(/\{\{\w+\}\}/g, '').matchAll(/\{(\w+)\}/g)].map((match) => match[1]));
  if (typeof text !== 'string') names.add('count');
  return names;
}
