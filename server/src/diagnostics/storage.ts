import { access, constants, readFile, realpath, statfs } from 'node:fs/promises';
import { dirname, join, sep } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fsSize } from 'systeminformation';

import { msg } from './message.js';

import type { Check, Section, Text } from './types.js';

interface Drive {
  device: string;
  type: string;
  mount: string;
  free: number;
  total: number;
}

const GB = 1024 ** 3;
const ERROR_GB = 1;
const WARNING_GB = 5;
const SMALLEST_DRIVE_GB = 8;
const ANSWER_MS = 5_000;
const SKIPPED_TYPES = new Set(['overlay', 'tmpfs', 'devtmpfs', 'squashfs', 'efivarfs', 'fuse.snapfuse']);
const SKIPPED_MOUNTS = /^\/(boot|snap|etc|System|private|run\/(?!media)|var\/lib\/docker)(\/|$)/;

export async function checkStorage(dataPath: string, recordingsPath?: string): Promise<Section> {
  const drives = (await inTime(listDrives())) ?? [];
  const dataDrive = driveOf(drives, dataPath);
  const recordingsDrive = recordingsPath ? driveOf(drives, recordingsPath) : undefined;
  const others = drives.filter((drive) => drive !== dataDrive && drive !== recordingsDrive && isWorthShowing(drive, dataDrive));

  const checks = [await dataSpace(dataPath, dataDrive), await folderCheck(msg('data_folder'), dataPath)];
  if (recordingsPath) checks.push(await recordingsCheck(recordingsPath, recordingsDrive, recordingsDrive !== undefined && recordingsDrive === dataDrive));
  for (const [index, drive] of others.entries()) {
    checks.push({ label: msg('drive_label', { number: index + 1 }), name: drive.mount, status: 'info', value: [space(drive), ...(await driveKind(drive))] });
  }
  return { id: 'storage', checks: checks.filter((check) => check !== undefined) };
}

async function dataSpace(path: string, drive?: Drive): Promise<Check | undefined> {
  const room = await spaceAt(path);
  if (!room) return undefined;
  const low = room.free < WARNING_GB;
  return {
    label: msg('disk'),
    status: room.free < ERROR_GB ? 'error' : low ? 'warning' : 'ok',
    value: [space(room), ...(await driveKind(drive))],
    hint: low ? msg('disk_low') : undefined,
  };
}

async function folderCheck(label: Text, path: string): Promise<Check> {
  const writable = await canWrite(path);
  return { label, status: writable ? 'ok' : 'error', value: msg(writable ? 'writable' : 'not_writable'), hint: writable ? undefined : msg('not_writable_hint') };
}

async function recordingsCheck(path: string, drive: Drive | undefined, shared: boolean): Promise<Check> {
  const label = msg('recordings');
  const room = await spaceAt(path);
  if (!room) return { label, name: path, status: 'error', value: msg('recordings_unreachable'), hint: msg('recordings_unreachable_hint') };
  if (!(await canWrite(path))) return { label, name: path, status: 'error', value: msg('not_writable'), hint: msg('not_writable_hint') };
  return { label, name: path, status: 'ok', value: [space(room), ...(await driveKind(drive)), ...(shared ? [msg('recordings_shared')] : [])] };
}

async function listDrives(): Promise<Drive[]> {
  return (await fsSize()).map(({ fs, type, mount, size, available }) => ({ device: fs, type, mount, free: available / GB, total: size / GB }));
}

function driveOf(drives: Drive[], path: string): Drive | undefined {
  return drives.filter(({ mount }) => contains(mount, path)).sort((a, b) => b.mount.length - a.mount.length)[0];
}

function contains(mount: string, path: string): boolean {
  const [parent, child] = process.platform === 'win32' ? [mount.toLowerCase(), path.toLowerCase()] : [mount, path];
  return child === parent || child.startsWith(parent.endsWith(sep) ? parent : `${parent}${sep}`);
}

function isWorthShowing(drive: Drive, dataDrive?: Drive): boolean {
  return drive.device !== dataDrive?.device && drive.total >= SMALLEST_DRIVE_GB && !SKIPPED_TYPES.has(drive.type) && !SKIPPED_MOUNTS.test(drive.mount);
}

async function driveKind(drive?: Drive): Promise<string[]> {
  if (!drive) return [];
  if (!drive.device.startsWith('/dev/') || process.platform !== 'linux') return [drive.type];

  try {
    const block = await realpath(join('/sys/class/block', drive.device.slice('/dev/'.length)));
    const usb = block.includes('/usb');
    const rotational = await readFile(join(block, 'queue/rotational'), 'utf8').catch(() => readFile(join(dirname(block), 'queue/rotational'), 'utf8'));
    const spins = rotational.trim() === '1';
    // USB adapters often report no rotation for hard disks and the other way round
    return [drive.type, usb ? 'USB' : spins ? 'HDD' : 'SSD'];
  } catch {
    return [drive.type];
  }
}

async function spaceAt(path: string): Promise<{ free: number; total: number } | undefined> {
  const stats = await inTime(statfs(path));
  return stats && { free: (stats.bavail * stats.bsize) / GB, total: (stats.blocks * stats.bsize) / GB };
}

async function canWrite(path: string): Promise<boolean> {
  return (await inTime(access(path, constants.W_OK).then(() => true))) ?? false;
}

function inTime<T>(work: Promise<T>): Promise<T | undefined> {
  return Promise.race([work.catch(() => undefined), sleep(ANSWER_MS, undefined, { ref: false })]);
}

function space({ free, total }: { free: number; total: number }): Text {
  return msg('disk_value', { free: Math.round(free * 10) / 10, total: Math.round(total * 10) / 10 });
}
