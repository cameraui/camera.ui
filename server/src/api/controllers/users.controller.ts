import { orderBy } from '@camera.ui/common/utils';
import { writeFile } from 'node:fs/promises';

import { managesUser, unknownInGrants } from '../../access/authority.js';
import { defaultGrants } from '../../access/grants.js';
import { inject } from '../../container.js';
import { INGRESS_USERNAME } from '../../services/config/constants.js';
import { currentPasswordRefusal, storedPassword } from '../middlewares/authValidation.middleware.js';
import { CamerasService } from '../services/cameras.service.js';
import { PluginInstallService } from '../services/plugin-install.service.js';
import { UsersService } from '../services/users.service.js';
import { generateStartPassword, isPanelViewer } from '../utils/utils.js';

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { ConfigService } from '../../services/config/index.js';
import type { DBCamviewLayout, DBUser, EventTypesField } from '../database/types.js';
import type { UserLanguage } from '../schemas/users.schema.js';
import type {
  AuthLoginRequest,
  AuthParamsRequest,
  CamerasParamsRequest,
  EventTypesPutRequest,
  PaginationRequest,
  ShortcutInsertRequest,
  ShortcutParamsRequest,
  ShortcutPatchRequest,
  StartPasswordResponse,
  UsersInsertRequest,
  UsersParamsRequest,
  UsersPatchRequest,
  ViewsInsertRequest,
  ViewsParamsRequest,
  ViewsPatchRequest,
} from '../types/index.js';
import type { SocketService } from '../websocket/index.js';

export class UsersController {
  private configService: ConfigService;
  private service: UsersService;
  private camerasService: CamerasService;
  private socketService: SocketService;

  constructor(private app: FastifyInstance) {
    this.configService = inject('configService');
    this.service = new UsersService();
    this.camerasService = new CamerasService();
    this.socketService = inject('socketService');
  }

  public async insert(req: FastifyRequest<AuthLoginRequest & UsersInsertRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const user = this.service.findByName(req.body.username);

      if (user) {
        return reply.code(409).send({
          statusCode: 409,
          message: 'User already exists',
        });
      }

      const { passwordConfirm, access = defaultGrants(), ...record } = req.body;
      const refusal = grantRefusal(req, { role: record.role, access }) ?? sharedRefusal(record);
      if (refusal) return reply.code(refusal.statusCode).send(refusal);

      const startPassword = req.body.password === undefined ? generateStartPassword() : undefined;
      if (startPassword) record.firstLogin = !record.shared;

      const newUser = await this.service.createUser({ ...record, access, password: storedPassword(startPassword ?? req.body.password!) });

      return reply.code(201).send(startPassword ? { ...userView(newUser), startPassword } : userView(newUser));
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public getByName(req: FastifyRequest<AuthLoginRequest & AuthParamsRequest & UsersParamsRequest>, reply: FastifyReply): FastifyReply {
    try {
      const user = this.service.findByName(req.params.username);

      if (!user) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'User not exists',
        });
      }

      return reply.code(200).send(userView(user));
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public list(req: FastifyRequest<AuthLoginRequest & PaginationRequest>, reply: FastifyReply): FastifyReply | UserView[] {
    try {
      const { access, user: own } = req.locals;
      const users = this.service.list().filter((user) => user._id === own!._id || managesUser(access, user));
      return orderBy(users.map(userView), ['username'], ['asc']);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async patchByName(
    req: FastifyRequest<AuthLoginRequest & AuthParamsRequest & UsersParamsRequest & UsersPatchRequest>,
    reply: FastifyReply,
  ): Promise<FastifyReply | void> {
    try {
      const user = this.service.findByName(req.params.username);

      if (!user) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'User not exists',
        });
      }

      if (user.role === 'master' && req.locals.user!._id !== user._id) {
        return reply.code(403).send({
          statusCode: 403,
          message: 'Forbidden: the master account can only be modified by itself',
        });
      }

      const newRole = req.body.role !== undefined && req.body.role !== user.role;
      if (newRole && !req.locals.access.full) {
        return reply.code(403).send({
          statusCode: 403,
          message: 'Forbidden: only admins can change roles',
        });
      }

      if (req.body.shared !== undefined || req.body.assistantLimit !== undefined) {
        const own = req.locals.user!._id === user._id;
        const refusal = own && !req.locals.access.full ? { statusCode: 403, message: 'Forbidden' } : sharedRefusal({ role: user.role, ...req.body });
        if (refusal) return reply.code(refusal.statusCode).send(refusal);
      }

      const credentials = req.body.password !== undefined || req.body.username !== undefined;
      if (req.locals.authKind !== 'session' && (credentials || req.body.role !== undefined || req.body.access !== undefined)) {
        return reply.code(403).send({
          statusCode: 403,
          message: 'Changing credentials or roles requires a logged-in session',
        });
      }

      if (req.body.access) {
        const refusal = grantRefusal(req, { role: user.role, access: req.body.access }, user._id);
        if (refusal) return reply.code(refusal.statusCode).send(refusal);
      }

      // a password of its own would keep a panel viewer in after Home Assistant removed the user
      if (req.body.password !== undefined && req.locals.user!._id === user._id && isPanelViewer(user.role, req.locals.jwt?.device_id)) {
        return reply.code(403).send({
          statusCode: 403,
          message: 'Forbidden: the Home Assistant panel can not set a password for this account',
        });
      }

      const renamed = req.body.username !== undefined && req.body.username !== user.username;
      if (req.locals.user!._id === user._id && (req.body.password !== undefined || renamed) && !user.firstLogin) {
        const refusal = currentPasswordRefusal(req, req.body.currentPassword);
        if (refusal) return reply.code(refusal.statusCode).send(refusal);
      }

      if (user.role === 'master' && req.body.role && req.body.role !== (user.role as any)) {
        return reply.code(409).send({
          statusCode: 409,
          message: 'Role of master can not be changed',
        });
      }

      // ingress finds this user by name at boot, a rename would provision a second master
      if (this.configService.INGRESS_TRUST_IP && user.username === INGRESS_USERNAME && req.body.username !== undefined && req.body.username !== user.username) {
        return reply.code(409).send({
          statusCode: 409,
          message: 'The Home Assistant user can not be renamed',
        });
      }

      if (req.body.username && req.body.username !== req.params.username) {
        const user = this.service.findByName(req.body.username);
        if (user) {
          return reply.code(409).send({
            statusCode: 409,
            message: 'Can not change username to existing user',
          });
        }
      }

      if (req.isMultipart()) {
        if (req.body.upload) {
          const file = req.body.upload;

          if (file) {
            const fileBuffer = await file.toBuffer();
            req.body.avatar = `${user._id}_avatar.${file.mimetype.split('/')[1]}`;
            await writeFile(`${this.configService.USERS_STORAGE_PATH}/${req.body.avatar}`, fileBuffer);
            delete req.body.upload;
          }
        }
      }

      const setupPlugins = user.role === 'master' && user.firstLogin && req.body.password ? req.body.setupPlugins : undefined;

      delete req.body.firstLogin;
      delete req.body.setupPlugins;
      delete req.body.passwordConfirm;
      delete req.body.currentPassword;

      if (req.body.password) {
        req.body.password = storedPassword(req.body.password);
        req.body.firstLogin = false;
      }

      if (req.body.shared) req.body.firstLogin = false;
      if (newRole && req.body.role !== 'user') req.body.shared = false;

      const newUser = (await this.service.patchUser(req.params.username, req.body as DBUser))!;

      const patchedLanguage = req.body.preferences?.language;
      if (patchedLanguage && patchedLanguage !== (user.preferences.language ?? 'auto')) {
        this.emitUserLanguage(user._id, patchedLanguage);
      }

      if (setupPlugins) new PluginInstallService().installInBackground(setupPlugins);

      return reply.code(200).send(userView(newUser));
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async resetPassword(req: FastifyRequest<AuthLoginRequest & UsersParamsRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const user = this.service.findByName(req.params.username);

      if (!user) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'User not exists',
        });
      }

      if (user.role === 'master' || req.locals.user!._id === user._id) {
        return reply.code(403).send({
          statusCode: 403,
          message: 'Forbidden: this account changes its password itself',
        });
      }

      const startPassword = generateStartPassword();
      await this.service.patchUser(user.username, { password: storedPassword(startPassword), firstLogin: !user.shared });

      const response: StartPasswordResponse = { startPassword };
      return reply.code(200).send(response);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async removeByName(req: FastifyRequest<AuthLoginRequest & UsersParamsRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      const user = this.service.findByName(req.params.username);

      if (!user) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'User not exists',
        });
      }

      if (user.role === 'master') {
        return reply.code(409).send({
          statusCode: 409,
          message: 'Master can not be removed',
        });
      }

      await this.service.removeByName(req.params.username);

      return reply.code(204).send();
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async removeAll(req: FastifyRequest<AuthLoginRequest>, reply: FastifyReply): Promise<FastifyReply> {
    try {
      if (!req.locals.access.full) {
        return reply.code(403).send({ statusCode: 403, message: 'Forbidden' });
      }

      await this.service.removeAll();

      return reply.code(204).send();
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async insertShortcut(
    req: FastifyRequest<AuthLoginRequest & AuthParamsRequest & UsersParamsRequest & CamerasParamsRequest & ShortcutInsertRequest>,
    reply: FastifyReply,
  ): Promise<FastifyReply> {
    try {
      const user = this.service.findByName(req.params.username);

      if (!user) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'User not exists',
        });
      }

      const camera = this.camerasService.findByName(req.params.cameraname);

      if (!camera || !req.locals.access.sees(camera._id)) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Camera not exists',
        });
      }

      const shortcuts = (await this.service.createShortcut(req.params.username, camera._id, req.body)) ?? [];

      return reply.code(201).send(shortcuts);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public getShortcutByCameraName(
    req: FastifyRequest<AuthLoginRequest & AuthParamsRequest & UsersParamsRequest & CamerasParamsRequest & ShortcutParamsRequest>,
    reply: FastifyReply,
  ): FastifyReply {
    try {
      const user = this.service.findByName(req.params.username);

      if (!user) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'User not exists',
        });
      }

      const camera = this.camerasService.findByName(req.params.cameraname);

      if (!camera || !req.locals.access.sees(camera._id)) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Camera not exists',
        });
      }

      const cameraPreferences = user.preferences.cameras[camera._id];
      const shortcut = cameraPreferences?.shortcuts?.find((v) => v._id === req.params.shortcutid);

      if (!shortcut) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Shortcut not exists',
        });
      }

      return reply.code(200).send(shortcut);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public getHiddenEventTypes(req: FastifyRequest<AuthLoginRequest & AuthParamsRequest & UsersParamsRequest>, reply: FastifyReply): FastifyReply {
    return this.sendEventTypes(req, reply, 'hiddenEventTypes');
  }

  public putHiddenEventTypes(
    req: FastifyRequest<AuthLoginRequest & AuthParamsRequest & UsersParamsRequest & EventTypesPutRequest>,
    reply: FastifyReply,
  ): Promise<FastifyReply> {
    return this.saveEventTypes(req, reply, 'hiddenEventTypes');
  }

  public getShownEventTypes(req: FastifyRequest<AuthLoginRequest & AuthParamsRequest & UsersParamsRequest>, reply: FastifyReply): FastifyReply {
    return this.sendEventTypes(req, reply, 'shownEventTypes');
  }

  public putShownEventTypes(
    req: FastifyRequest<AuthLoginRequest & AuthParamsRequest & UsersParamsRequest & EventTypesPutRequest>,
    reply: FastifyReply,
  ): Promise<FastifyReply> {
    return this.saveEventTypes(req, reply, 'shownEventTypes');
  }

  public getShortcutsByCameraName(
    req: FastifyRequest<AuthLoginRequest & AuthParamsRequest & UsersParamsRequest & CamerasParamsRequest & ShortcutParamsRequest>,
    reply: FastifyReply,
  ): FastifyReply {
    try {
      const user = this.service.findByName(req.params.username);

      if (!user) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'User not exists',
        });
      }

      const camera = this.camerasService.findByName(req.params.cameraname);

      if (!camera || !req.locals.access.sees(camera._id)) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Camera not exists',
        });
      }

      const cameraPreferences = user.preferences.cameras[camera._id];
      const shortcuts = cameraPreferences?.shortcuts ?? [];

      return reply.code(200).send(shortcuts);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async patchShortcutByCameraName(
    req: FastifyRequest<AuthLoginRequest & AuthParamsRequest & UsersParamsRequest & CamerasParamsRequest & ShortcutParamsRequest & ShortcutPatchRequest>,
    reply: FastifyReply,
  ): Promise<FastifyReply | void> {
    try {
      const user = this.service.findByName(req.params.username);

      if (!user) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'User not exists',
        });
      }

      const camera = this.camerasService.findByName(req.params.cameraname);

      if (!camera || !req.locals.access.sees(camera._id)) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Camera not exists',
        });
      }

      const shortcuts = (await this.service.patchShortcutById(req.params.username, camera._id, req.params.shortcutid, req.body)) ?? [];

      return reply.code(201).send(shortcuts);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async removeShortcutByCameraName(
    req: FastifyRequest<AuthLoginRequest & AuthParamsRequest & PaginationRequest & UsersParamsRequest & CamerasParamsRequest & ShortcutParamsRequest>,
    reply: FastifyReply,
  ): Promise<FastifyReply> {
    try {
      const user = this.service.findByName(req.params.username);

      if (!user) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'User not exists',
        });
      }

      const camera = this.camerasService.findByName(req.params.cameraname);

      if (!camera || !req.locals.access.sees(camera._id)) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Camera not exists',
        });
      }

      const shortcurts = await this.service.removeShortcutById(req.params.username, camera._id, req.params.shortcutid);

      return reply.code(200).send(shortcurts ?? []);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async removeAllShortcutsByCameraName(
    req: FastifyRequest<AuthLoginRequest & AuthParamsRequest & UsersParamsRequest & CamerasParamsRequest & ShortcutParamsRequest>,
    reply: FastifyReply,
  ): Promise<FastifyReply> {
    try {
      const user = this.service.findByName(req.params.username);

      if (!user) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'User not exists',
        });
      }

      const camera = this.camerasService.findByName(req.params.cameraname);

      if (!camera || !req.locals.access.sees(camera._id)) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'Camera not exists',
        });
      }

      await this.service.removeAllShortcuts(req.params.username, camera._id);

      return reply.code(200).send([]);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async insertView(
    req: FastifyRequest<AuthLoginRequest & AuthParamsRequest & UsersParamsRequest & ViewsInsertRequest>,
    reply: FastifyReply,
  ): Promise<FastifyReply> {
    try {
      const user = this.service.findByName(req.params.username);

      if (!user) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'User not exists',
        });
      }

      const view = user.preferences.camview.views.find((v) => v.name === req.body.name);

      if (view) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'View already exists',
        });
      }

      const newView = await this.service.createView(req.params.username, req.body);

      return reply.code(201).send(newView);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public getViewById(req: FastifyRequest<AuthLoginRequest & AuthParamsRequest & UsersParamsRequest & ViewsParamsRequest>, reply: FastifyReply): FastifyReply {
    try {
      const user = this.service.findByName(req.params.username);

      if (!user) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'User not exists',
        });
      }

      const view = user.preferences.camview.views.find((v) => v._id === req.params.viewid);

      if (!view) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'View not exists',
        });
      }

      return reply.code(200).send(view);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public listViews(
    req: FastifyRequest<AuthLoginRequest & PaginationRequest & AuthParamsRequest & UsersParamsRequest & ViewsParamsRequest>,
    reply: FastifyReply,
  ): FastifyReply | Partial<DBUser>[] {
    try {
      const user = this.service.findByName(req.params.username);

      if (!user) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'User not exists',
        });
      }

      const views = user.preferences.camview.views;
      const ordered = orderBy(views, ['name'], ['asc']);

      return ordered;
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async patchViewById(
    req: FastifyRequest<AuthLoginRequest & AuthParamsRequest & UsersParamsRequest & ViewsParamsRequest & ViewsPatchRequest>,
    reply: FastifyReply,
  ): Promise<FastifyReply | void> {
    try {
      const user = this.service.findByName(req.params.username);

      if (!user) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'User not exists',
        });
      }

      const view = user.preferences.camview.views.find((v) => v._id === req.params.viewid);

      if (!view) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'View not exists',
        });
      }

      const newView = await this.service.patchViewById(req.params.username, req.params.viewid, req.body);

      return reply.code(200).send(newView);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async removeViewById(
    req: FastifyRequest<AuthLoginRequest & AuthParamsRequest & PaginationRequest & UsersParamsRequest & ViewsParamsRequest>,
    reply: FastifyReply,
  ): Promise<FastifyReply | DBCamviewLayout[]> {
    try {
      const user = this.service.findByName(req.params.username);

      if (!user) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'User not exists',
        });
      }

      const view = user.preferences.camview.views.find((v) => v._id === req.params.viewid);

      if (!view) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'View not exists',
        });
      }

      const views = (await this.service.removeViewById(req.params.username, req.params.viewid)) ?? [];
      const ordered = orderBy(views, ['name'], ['asc']);

      return ordered;
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  public async removeAllViews(
    req: FastifyRequest<AuthLoginRequest & PaginationRequest & AuthParamsRequest & UsersParamsRequest>,
    reply: FastifyReply,
  ): Promise<FastifyReply | DBCamviewLayout[]> {
    try {
      const user = this.service.findByName(req.params.username);

      if (!user) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'User not exists',
        });
      }

      const views = (await this.service.removeAllViews(req.params.username)) ?? [];
      const ordered = orderBy(views, ['name'], ['asc']);

      return ordered;
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  private sendEventTypes(req: FastifyRequest<AuthLoginRequest & AuthParamsRequest & UsersParamsRequest>, reply: FastifyReply, field: EventTypesField): FastifyReply {
    try {
      const types = this.service.getEventTypes(req.params.username, field);

      if (!types) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'User not exists',
        });
      }

      return reply.code(200).send(types);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  private async saveEventTypes(
    req: FastifyRequest<AuthLoginRequest & AuthParamsRequest & UsersParamsRequest & EventTypesPutRequest>,
    reply: FastifyReply,
    field: EventTypesField,
  ): Promise<FastifyReply> {
    try {
      const types = Object.fromEntries(Object.entries(req.body).filter(([cameraId]) => this.camerasService.findById(cameraId)));
      const saved = await this.service.setEventTypes(req.params.username, field, types);

      if (!saved) {
        return reply.code(404).send({
          statusCode: 404,
          message: 'User not exists',
        });
      }

      return reply.code(200).send(saved);
    } catch (error: any) {
      return reply.code(500).send({
        statusCode: 500,
        message: error.message,
      });
    }
  }

  private emitUserLanguage(userId: string, language: UserLanguage): void {
    const main = this.socketService.namespaces.get('/camera.ui');
    if (!main) return;

    for (const socket of main.nsp.sockets.values()) {
      if (socket.data.userId === userId) {
        socket.emit('user-language', { language });
      }
    }
  }
}

type UserView = Pick<DBUser, '_id' | 'avatar' | 'username' | 'role' | 'access' | 'firstLogin' | 'shared' | 'assistantLimit' | 'preferences'>;

function userView({ _id, avatar, username, role, access, firstLogin, shared, assistantLimit, preferences }: DBUser): UserView {
  return { _id, avatar, username, role, access, firstLogin, shared: !!shared, assistantLimit: assistantLimit ?? null, preferences };
}

function sharedRefusal({ shared, role }: Partial<Pick<DBUser, 'shared' | 'role'>>): { statusCode: number; message: string } | undefined {
  return shared && role !== 'user' ? { statusCode: 409, message: 'An admin account can not be shared' } : undefined;
}

function grantRefusal(
  req: FastifyRequest<AuthLoginRequest>,
  granted: Pick<DBUser, 'role' | 'access'>,
  userId?: string,
): { statusCode: number; message: string } | undefined {
  const { access, user } = req.locals;
  const own = userId === user!._id;
  if (!access.can('users:write') || (own && !access.full)) return { statusCode: 403, message: 'Forbidden' };
  if (!managesUser(access, granted)) return { statusCode: 403, message: 'Forbidden: nobody can grant more than their own access' };

  const unknown = unknownInGrants(granted.access);
  return unknown ? { statusCode: 400, message: unknown } : undefined;
}
