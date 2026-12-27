import type { InterfaceKey } from '@camera.ui/locales/interface';
import type { CameraInformation, CameraType } from '@camera.ui/sdk';

export interface CameraDetailsForm {
  name: string;
  type: CameraType;
  room: string;
  roomId: string | null;
  info: CameraInformation;
}

export const BRANDING_FIELDS = [
  { key: 'manufacturer', label: 'common.field.manufacturer', hint: 'camera_settings.general.manufacturer_hint' },
  { key: 'model', label: 'common.field.device_model', hint: 'camera_settings.general.model_hint' },
  { key: 'hardware', label: 'camera_settings.general.hardware_version', hint: 'camera_settings.general.hardware_version_hint' },
  { key: 'firmwareVersion', label: 'camera_settings.general.firmware_version', hint: 'camera_settings.general.firmware_version_hint' },
  { key: 'serialNumber', label: 'common.field.serial_number', hint: 'camera_settings.general.serial_number_hint' },
  { key: 'supportUrl', label: 'camera_settings.general.support_url', hint: 'camera_settings.general.support_url_hint' },
] as const satisfies { key: keyof CameraInformation; label: InterfaceKey; hint: InterfaceKey }[];

export interface CuiCameraDetailsFieldsProps {
  form: CameraDetailsForm;
  isLoading: boolean;
}
