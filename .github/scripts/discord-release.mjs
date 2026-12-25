import { readFileSync } from 'node:fs';

// usage: node discord-release.mjs <channel,channel> <title> <version> <url> [changelog] [changelog section]
// DISCORD_WEBHOOKS holds {"channel": "webhook url"}
const [channels, title, version, url, changelog, wanted = version] = process.argv.slice(2);
const MAX_ENTRIES = 8;

function changes() {
  if (!changelog) return '';
  const sections = readFileSync(changelog, 'utf8').split(/^## /m);
  const find = (name) => sections.find((text) => text.startsWith(`[${name}]`) || text.startsWith(`${name}\n`));
  const section = find(wanted) ?? find(wanted.split('-')[0]) ?? '';
  const note = section.match(/^\*\*(.+?)\*\*/m)?.[0];
  const entries = [...section.matchAll(/^- \*\*(.+?)\*\*/gm)].map(([, lead]) => `- ${lead}`);
  const more = entries.length > MAX_ENTRIES ? [`- [and ${entries.length - MAX_ENTRIES} more](${url})`] : [];
  return [...(note ? [note, ''] : []), ...entries.slice(0, MAX_ENTRIES), ...more].join('\n');
}

function fields() {
  const list = [{ name: 'Version', value: `\`v${version}\``, inline: true }];
  const { GITHUB_REPOSITORY: repo, GITHUB_RUN_ID: run, REPO_IS_PUBLIC: isPublic } = process.env;
  if (isPublic !== 'true') return list;
  const base = `https://github.com/${repo}`;
  return [
    ...list,
    { name: 'Repository', value: `[${repo}](${base})`, inline: true },
    { name: 'Workflow', value: `[Release](${base}/actions/runs/${run})`, inline: true },
  ];
}

if (!process.env.DISCORD_WEBHOOKS) {
  console.log('[discord] DISCORD_WEBHOOKS is not set, nothing posted');
  process.exit(0);
}

const webhooks = JSON.parse(process.env.DISCORD_WEBHOOKS);
const body = JSON.stringify({
  username: 'camera.ui',
  avatar_url: 'https://cameraui.com/logo-256.png',
  allowed_mentions: { parse: [] },
  embeds: [{ title: `${title} ${version}`, url, color: 0xe22852, description: changes(), fields: fields(), timestamp: new Date().toISOString() }],
});

for (const channel of channels.split(',')) {
  if (!webhooks[channel]) {
    console.log(`[discord] no webhook for #${channel}`);
    continue;
  }
  const response = await fetch(webhooks[channel], { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
  console.log(`[discord] #${channel}: ${response.status}`);
  if (!response.ok) process.exitCode = 1;
}
