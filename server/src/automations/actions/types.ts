import type { CameraUiAPI } from '../../api.js';
import type { CameraController } from '../../camera/controller.js';
import type { LoggerService } from '../../services/logger/index.js';

export interface ActionContext {
  variables: Map<string, string>;
  api: CameraUiAPI;
  logger: LoggerService;
  suppressVariableWrites: boolean;
  flowId: string;
  flowName: string;
  nodeId: string;
  chain: string[];
  signal?: AbortSignal;
  resolve: (template: string) => string;
  getCamera: (cameraId: string) => CameraController;
}

export type ActionHandler = (ctx: ActionContext, data: Record<string, unknown>) => Promise<void> | void;
