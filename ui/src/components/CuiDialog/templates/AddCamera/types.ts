import { SOURCE_ROLE_KEYS } from '@/common/cameraOptions.js';
import { randomLetter } from '@/common/utils.js';

import type { CameraSetupForm } from '@/components/CuiCameraSetup/types.js';

export const DEFAULT_CAMERA: CameraSetupForm = {
  name: '',
  type: 'camera',
  room: 'Default',
  roomId: null,
  info: {
    manufacturer: '',
    model: '',
    hardware: '',
    serialNumber: '',
    firmwareVersion: '',
    supportUrl: '',
    power: 'mains',
  },
  isCloud: false,
  sources: [
    {
      _id: randomLetter(8),
      name: SOURCE_ROLE_KEYS['high-resolution'].sourceName,
      role: 'high-resolution',
      urls: [''],
      useForSnapshot: false,
      hotMode: true,
      preload: true,
      muted: false,
      backchannelDisabled: false,
    },
  ],
  activityMode: 'always-on',
  snapshotMode: 'interval',
  recordingMode: 'continuous',
  plugins: [],
};
