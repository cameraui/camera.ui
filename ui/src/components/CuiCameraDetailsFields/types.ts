import type { CameraInformation, CameraType } from '@camera.ui/sdk';

export interface CameraDetailsForm {
  name: string;
  type: CameraType;
  room: string;
  roomId: string | null;
  info: CameraInformation;
}

export const BRANDING_FIELDS = [
  { key: 'manufacturer', label: 'components.form.label.manufacturer', hint: 'components.form.hint.manufacturer' },
  { key: 'model', label: 'components.form.label.model', hint: 'components.form.hint.model' },
  { key: 'hardware', label: 'components.form.label.hardware_version', hint: 'components.form.hint.hardware_version' },
  { key: 'firmwareVersion', label: 'components.form.label.firmware_version', hint: 'components.form.hint.firmware_version' },
  { key: 'serialNumber', label: 'components.form.label.serial_number', hint: 'components.form.hint.serial_number' },
  { key: 'supportUrl', label: 'components.form.label.support_url', hint: 'components.form.hint.support_url' },
] as const satisfies { key: keyof CameraInformation; label: string; hint: string }[];

export interface CuiCameraDetailsFieldsProps {
  form: CameraDetailsForm;
  isLoading: boolean;
}
