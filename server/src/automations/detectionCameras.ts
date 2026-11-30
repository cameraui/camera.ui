import type { DBAutomationNode } from '../api/database/types.js';

export function withCameraList(data: Record<string, unknown>): Record<string, unknown> {
  const { cameraId, ...rest } = data;
  const listed = Array.isArray(rest.cameraIds) ? rest.cameraIds : typeof cameraId === 'string' && cameraId ? [cameraId] : [];
  const cameraIds = [...new Set(listed.filter((id): id is string => typeof id === 'string' && id !== ''))];
  return { ...rest, cameraIds };
}

export function referencesCamera(node: DBAutomationNode, cameraId: string): boolean {
  const { data } = node;
  return data.cameraId === cameraId || data.targetId === cameraId || (Array.isArray(data.cameraIds) && data.cameraIds.includes(cameraId));
}

export function dropFromCameraList(node: DBAutomationNode, cameraId: string): void {
  const { cameraIds } = node.data;
  // the last camera stays, an empty list would widen the trigger to every camera
  if (!Array.isArray(cameraIds) || cameraIds.length < 2 || !cameraIds.includes(cameraId)) return;
  node.data.cameraIds = cameraIds.filter((id) => id !== cameraId);
}
