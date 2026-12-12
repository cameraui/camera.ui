export const OBJECT_KINDS = ['person', 'vehicle', 'animal'];

const KINDS = ['motion', 'person', 'vehicle', 'animal', 'face', 'license_plate', 'audio', 'classifier'];

export function detectionKindOptions(t: (key: string) => string): { label: string; value: string }[] {
  return KINDS.map((value) => ({ label: t(`components.automation_nodes.label_${value}`), value }));
}
