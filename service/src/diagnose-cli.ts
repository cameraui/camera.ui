import { IS_DEV, sleep } from '@camera.ui/common/utils';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';

import { Spinner } from './spinner.js';

import type { CameraUiApi, Credentials, Prompt } from './backup-cli.js';

export interface DiagnoseOptions {
  script: string;
  dataPath: string;
  port: number;
  launcher: string;
  credentials: Credentials;
  prompt: Prompt;
  output?: string;
  json: boolean;
}

interface DiagnosticStatus {
  running: boolean;
  report?: { errors: number };
  text?: string;
}

interface Outcome {
  output: string;
  passed: boolean;
}

const POLL_MS = 1000;
const WAIT_MS = 10 * 60_000;

export async function diagnoseCommand(api: CameraUiApi, options: DiagnoseOptions): Promise<boolean> {
  const signedIn = Boolean(options.credentials.token ?? options.credentials.username);
  const { output, passed } = signedIn ? await serverReport(api, options) : await localReport(options);

  if (options.output) {
    await writeFile(options.output, output);
    console.log(`Report written to ${options.output}`);
  } else {
    process.stdout.write(output);
  }

  if (!signedIn && !options.json) console.log('\nAdd --username <admin> to check plugins, workers and cameras too.');
  return passed;
}

async function serverReport(api: CameraUiApi, options: DiagnoseOptions): Promise<Outcome> {
  await api.signIn(options.credentials, options.prompt, false);
  const spinner = startSpinner();

  try {
    let status = await api.json<DiagnosticStatus>('POST', '/api/server/diagnostics');
    const giveUpAt = Date.now() + WAIT_MS;
    while (status.running) {
      if (Date.now() > giveUpAt) throw new Error('The check did not finish in time.');
      await sleep(POLL_MS);
      status = await api.json<DiagnosticStatus>('GET', '/api/server/diagnostics');
    }
    if (!status.report || !status.text) throw new Error('The server could not finish the check, its log names the reason.');
    return { output: options.json ? `${JSON.stringify(status.report, null, 2)}\n` : status.text, passed: status.report.errors === 0 };
  } finally {
    spinner?.stop();
    await api.signOut();
  }
}

async function localReport(options: DiagnoseOptions): Promise<Outcome> {
  if (!existsSync(options.script)) throw new Error('The installed server has no check yet. Update it with: cameraui update-server');

  const args = [options.script, '--data', options.dataPath, '--port', String(options.port), '--launcher', options.launcher];
  if (options.json) args.push('--json');
  const spinner = startSpinner();

  try {
    return await new Promise<Outcome>((resolve, reject) => {
      const child = spawn(process.execPath, [...(IS_DEV ? ['--import=tsx'] : []), ...args], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
      let output = '';
      let problem = '';
      child.stdout.on('data', (data: Buffer) => (output += data.toString()));
      child.stderr.on('data', (data: Buffer) => (problem += data.toString()));
      child.once('error', reject);
      child.once('close', (code) => {
        if (output) resolve({ output, passed: code === 0 });
        else reject(new Error(`The check did not start: ${problem.trim().split('\n').at(-1) ?? 'no reason given'}`));
      });
    });
  } finally {
    spinner?.stop();
  }
}

function startSpinner(): Spinner | undefined {
  return process.stdout.isTTY ? new Spinner({ text: 'Checking, this can take a minute...' }).start() : undefined;
}
