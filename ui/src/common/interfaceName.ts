import { PluginInterface } from '@camera.ui/sdk';

import { i18n } from '@/i18n/index.js';

import type { InterfaceKey } from '@camera.ui/locales/interface';

const NAMES: Partial<Record<string, InterfaceKey>> = {
  [PluginInterface.MotionDetection]: 'detection.tab.motion_detection',
  [PluginInterface.ObjectDetection]: 'detection.tab.object_detection',
  [PluginInterface.AudioDetection]: 'detection.tab.audio_detection',
  [PluginInterface.FaceDetection]: 'detection.tab.face_detection',
  [PluginInterface.FaceEmbedding]: 'detection.tab.face_recognition',
  [PluginInterface.PersonEmbedding]: 'detection.tab.person_embedding',
  [PluginInterface.Segmentation]: 'detection.tab.segmentation',
  [PluginInterface.LicensePlateDetection]: 'detection.tab.license_plate_detection',
  [PluginInterface.ClassifierDetection]: 'detection.tab.classifier_detection',
  [PluginInterface.ClipDetection]: 'detection.tab.clip_detection',
};

export function interfaceName(name: string): string {
  const key = NAMES[name];
  return key ? i18n.global.t(key) : name.replace(/([a-z])([A-Z])/g, '$1 $2');
}
