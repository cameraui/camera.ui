import { IS_DOCKER } from '@camera.ui/common/utils';
import { execFile } from 'node:child_process';
import { accessSync, closeSync, constants, existsSync, openSync, readdirSync, readFileSync, readlinkSync } from 'node:fs';
import { basename } from 'node:path';

import { installKind } from './install.js';
import { msg } from './message.js';

import type { Check, DiagnosticMessage, Text } from './types.js';

export type NodeState = 'ok' | 'missing' | 'no_access' | 'blocked';
export type GpuVendor = 'intel' | 'amd' | 'nvidia';

interface HostDevice {
  name: string;
  path: string;
  state: NodeState;
  driver: boolean;
  gpu?: GpuVendor;
  optional?: boolean;
}

interface PciDevice {
  kind: string;
  id: string;
  driver?: string;
}

const PCI_PATH = '/sys/bus/pci/devices';
const USB_PATH = '/sys/bus/usb/devices';
const NVIDIA_DRIVER_PATH = '/proc/driver/nvidia/version';
const NVIDIA_SMI_TIMEOUT_MS = 10_000;
const DISPLAY = '0x03';
const PROCESSING = '0x12';
const PASSTHROUGH_DRIVER = 'vfio-pci';
const CORAL_USB_IDS = new Set(['1a6e:089a', '18d1:9302']);

export function nodeState(path: string): NodeState {
  if (!existsSync(path)) return 'missing';
  try {
    accessSync(path, constants.R_OK | constants.W_OK);
    closeSync(openSync(path, constants.O_RDONLY | constants.O_NONBLOCK));
    return 'ok';
  } catch (error) {
    // the file rights allow it, the container does not
    if (error.code === 'EPERM') return 'blocked';
    return error.code === 'EACCES' ? 'no_access' : 'ok';
  }
}

export function listNodes(folder: string, prefix: string): string[] {
  return entries(folder)
    .filter((name) => name.startsWith(prefix))
    .map((name) => `${folder}/${name}`);
}

export function hostDevices(): HostDevice[] {
  if (process.platform !== 'linux') return [];

  const pci = pciDevices();
  const devices: HostDevice[] = [];
  const add = (device: Omit<HostDevice, 'state'>) => devices.push({ ...device, state: nodeState(device.path) });
  const card = (name: string, gpu: GpuVendor, vendor: string) => {
    const found = pci.filter((device) => device.kind === DISPLAY && device.id.startsWith(vendor));
    if (!found.length) return;
    const path = gpu === 'nvidia' ? '/dev/nvidiactl' : (listNodes('/dev/dri', 'renderD')[0] ?? '/dev/dri');
    add({ name, gpu, path, driver: gpu === 'nvidia' ? existsSync(NVIDIA_DRIVER_PATH) : found.some(hasDriver) });
  };

  card('Intel GPU', 'intel', '0x8086:');
  card('AMD GPU', 'amd', '0x1002:');
  card('NVIDIA GPU', 'nvidia', '0x10de:');

  const npu = pci.find((device) => device.kind === PROCESSING && device.id.startsWith('0x8086:'));
  if (npu) add({ name: 'Intel NPU', path: '/dev/accel/accel0', driver: hasDriver(npu), optional: true });
  const hailo = pci.find((device) => device.id.startsWith('0x1e60:'));
  if (hailo) add({ name: 'Hailo', path: '/dev/hailo0', driver: hasDriver(hailo) });
  const coral = pci.find((device) => device.id === '0x1ac1:0x089a');
  if (coral) add({ name: 'Coral TPU', path: '/dev/apex_0', driver: hasDriver(coral) });
  if (hasUsbCoral()) add({ name: 'Coral TPU (USB)', path: '/dev/bus/usb', driver: true });

  return devices;
}

export async function deviceChecks(hardwareDecodes: boolean): Promise<Check[]> {
  return Promise.all(
    hostDevices().map(async (device) => {
      if (device.state === 'ok') {
        const problem = device.gpu === 'nvidia' ? await nvidiaProblem() : undefined;
        if (problem) {
          return { label: device.name, status: 'warning', value: msg('driver_says', { message: problem }), hint: msg('nvidia_mismatch_hint') } satisfies Check;
        }
        return { label: device.name, status: 'ok', value: msg('device_ready', { path: device.path }) } satisfies Check;
      }

      const harmless = device.optional === true || (device.gpu !== undefined && hardwareDecodes);
      return {
        label: device.name,
        status: harmless ? 'info' : 'warning',
        value: problemText(device),
        hint: msg(problemHint(device), { path: device.path }),
      } satisfies Check;
    }),
  );
}

function problemText({ state, path, driver }: HostDevice): Text {
  if (state === 'blocked') return msg('device_blocked', { path });
  if (state === 'no_access') return msg('no_access', { path });
  if (!driver) return msg('device_no_driver');
  return msg(IS_DOCKER ? 'device_not_passed' : 'device_no_node', { path });
}

function problemHint({ state, driver, gpu }: HostDevice): DiagnosticMessage {
  if (state === 'blocked') return 'device_blocked_hint';
  if (state === 'no_access') return 'no_access_hint';
  if (!driver) return IS_DOCKER ? 'device_no_driver_host_hint' : 'device_no_driver_hint';
  if (!IS_DOCKER) return 'device_no_node_hint';

  const install = installKind();
  if (install === 'ha') return 'device_not_passed_ha_hint';
  if (gpu === 'nvidia') return 'device_not_passed_nvidia_hint';
  return install === 'proxmox' ? 'device_not_passed_proxmox_hint' : 'device_not_passed_hint';
}

function hasDriver(device: PciDevice): boolean {
  return device.driver !== undefined && device.driver !== PASSTHROUGH_DRIVER;
}

function pciDevices(): PciDevice[] {
  return entries(PCI_PATH).map((slot) => {
    const path = `${PCI_PATH}/${slot}`;
    return { kind: read(`${path}/class`).slice(0, 4), id: `${read(`${path}/vendor`)}:${read(`${path}/device`)}`, driver: linkName(`${path}/driver`) };
  });
}

function hasUsbCoral(): boolean {
  return entries(USB_PATH).some((port) => CORAL_USB_IDS.has(`${read(`${USB_PATH}/${port}/idVendor`)}:${read(`${USB_PATH}/${port}/idProduct`)}`));
}

function nvidiaProblem(): Promise<string | undefined> {
  return new Promise((resolve) => {
    execFile('nvidia-smi', ['-L'], { timeout: NVIDIA_SMI_TIMEOUT_MS, killSignal: 'SIGKILL' }, (error, stdout, stderr) => {
      const missing = error?.code === 'ENOENT';
      resolve(error && !missing ? (`${stdout}\n${stderr}`.split('\n').find((line) => line.trim()) ?? 'nvidia-smi').trim().slice(0, 160) : undefined);
    });
  });
}

function entries(folder: string): string[] {
  try {
    return readdirSync(folder);
  } catch {
    return [];
  }
}

function read(path: string): string {
  try {
    return readFileSync(path, 'utf8').trim();
  } catch {
    return '';
  }
}

function linkName(path: string): string | undefined {
  try {
    return basename(readlinkSync(path));
  } catch {
    return undefined;
  }
}
