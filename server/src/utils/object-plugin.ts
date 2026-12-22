import { pathExists } from 'fs-extra/esm';

import { collectSystemInfo } from './system-info.js';

import type { SetupPlugin } from '../api/types/index.js';

export interface ObjectPluginHost {
  platform: string;
  arch: string;
  cpu: string;
  gpu: string;
  cuda: boolean;
}

const COREML: SetupPlugin = { pluginName: '@camera.ui/camera-ui-coreml', displayName: 'CoreML' };
const NCNN: SetupPlugin = { pluginName: '@camera.ui/camera-ui-ncnn', displayName: 'NCNN' };
const ONNX: SetupPlugin = { pluginName: '@camera.ui/camera-ui-onnx', displayName: 'ONNX' };
const OPENVINO: SetupPlugin = { pluginName: '@camera.ui/camera-ui-openvino', displayName: 'OpenVINO' };
const OPENVINO_LEGACY: SetupPlugin = { pluginName: '@camera.ui/camera-ui-openvino-legacy', displayName: 'OpenVINO Legacy' };
const OLD_INTEL_GPU = /\bU?HD Graphics (5|6)\d\d\b/i;

export function objectPluginFor({ platform, arch, cpu, gpu, cuda }: ObjectPluginHost): SetupPlugin {
  if (platform === 'darwin') return COREML;
  if (cuda) return ONNX;
  if (platform === 'linux' && arch === 'arm64') return NCNN;
  if (!/intel/i.test(cpu)) return ONNX;
  return platform === 'win32' && OLD_INTEL_GPU.test(gpu) ? OPENVINO_LEGACY : OPENVINO;
}

export async function objectPluginForThisHost(version: string): Promise<SetupPlugin> {
  const { platform, arch } = process;
  if (platform === 'darwin') return COREML;

  const { cpu, gpu = '' } = await collectSystemInfo(version);
  const cuda = platform === 'linux' ? await pathExists('/dev/nvidiactl') : /nvidia/i.test(gpu);
  return objectPluginFor({ platform, arch, cpu, gpu, cuda });
}
