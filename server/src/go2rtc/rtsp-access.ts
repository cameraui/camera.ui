import { createHmac, timingSafeEqual } from 'node:crypto';

import { AuthService } from '../api/services/auth.service.js';
import { UsersService } from '../api/services/users.service.js';
import { SHARE_USER_PREFIX } from '../api/types/index.js';
import { streamDenial } from '../api/utils/live-access.js';
import { mustSetPassword } from '../api/utils/utils.js';
import { inject, provide } from '../container.js';

import type { DBToken } from '../api/types/index.js';
import type { ConfigService } from '../services/config/index.js';
import type { Go2RtcApi } from './api/index.js';
import type { Go2RtcState, Go2RtcStreamState } from './state.js';

const TAG_PREFIX = 'rtsp:';

export interface RtspLogin {
  username: string;
  password: string;
}

export class RtspAccess {
  private configService: ConfigService;
  private go2rtcApi: Go2RtcApi;
  private go2rtcState: Go2RtcState;
  private authService = new AuthService();
  private usersService = new UsersService();

  constructor() {
    provide('rtspAccess', this);

    this.configService = inject('configService');
    this.go2rtcApi = inject('go2rtcApi');
    this.go2rtcState = inject('go2rtcState');

    this.go2rtcState.on('stream', (name, stream) => {
      if (stream) this.endRefused(name, stream);
    });
    this.go2rtcState.on('snapshot', () => this.recheck());
  }

  public login(token: DBToken): RtspLogin | undefined {
    if (!this.allows(token.id, '')) return undefined;
    return { username: token.id, password: this.password(token.id) };
  }

  public authorize(username: string, password: string, stream: string): string {
    const expected = Buffer.from(this.password(username));
    const given = Buffer.from(password);
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return '';
    return this.allows(username, stream) ? `${TAG_PREFIX}${username}` : '';
  }

  public recheck(): void {
    for (const [name, stream] of this.go2rtcState.entries()) {
      this.endRefused(name, stream);
    }
  }

  private endRefused(name: string, stream: Go2RtcStreamState): void {
    for (const consumer of stream.consumers) {
      if (!consumer.id || !consumer.tag?.startsWith(TAG_PREFIX)) continue;
      if (this.allows(consumer.tag.slice(TAG_PREFIX.length), name)) continue;
      this.go2rtcApi.streamsRoute.killConsumer(consumer.id).catch(() => {});
    }
  }

  private allows(tokenId: string, stream: string): boolean {
    const token = this.authService.findById(tokenId);
    if (!token || token.scope || token.stream_scope || token.user_id.startsWith(SHARE_USER_PREFIX)) return false;
    if (token.type !== 'api' && token.refresh_token_expires_at < Date.now()) return false;

    const user = this.usersService.findById(token.user_id);
    if (!user || mustSetPassword(user, token)) return false;

    const viewer = user.role !== 'admin' && user.role !== 'master';
    return !stream || !streamDenial(stream, viewer);
  }

  private password(tokenId: string): string {
    return createHmac('sha256', this.configService.SECRETS.jwtAccessKey).update(`rtsp:${tokenId}`).digest('base64url');
  }
}
