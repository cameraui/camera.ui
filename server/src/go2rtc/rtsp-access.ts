import { createHmac, timingSafeEqual } from 'node:crypto';

import { accessOf } from '../access/grants.js';
import { AuthService } from '../api/services/auth.service.js';
import { UsersService } from '../api/services/users.service.js';
import { SHARE_USER_PREFIX } from '../api/types/index.js';
import { streamCamera, streamDenial } from '../api/utils/live-access.js';
import { mustSetPassword } from '../api/utils/utils.js';
import { inject, provide } from '../container.js';

import type { DBToken } from '../api/types/index.js';
import type { ConfigService } from '../services/config/index.js';
import type { Go2RtcApi } from './api/index.js';
import type { Go2RtcState, Go2RtcStreamState } from './state.js';

const TALK_TAG = 'rtsp:';
const LISTEN_TAG = 'rtsp-listen:';
const READER_TAG = /^(rtsp|rtsp-listen):(.+)$/;

export interface RtspLogin {
  username: string;
  password: string;
}

export interface RtspReader {
  tag: string;
  listenOnly: boolean;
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
    if (!this.reader(token.id, '')) return undefined;
    return { username: token.id, password: this.password(token.id) };
  }

  public authorize(username: string, password: string, stream: string): RtspReader | undefined {
    const expected = Buffer.from(this.password(username));
    const given = Buffer.from(password);
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return undefined;
    return this.reader(username, stream);
  }

  public recheck(): void {
    for (const [name, stream] of this.go2rtcState.entries()) {
      this.endRefused(name, stream);
    }
  }

  private endRefused(name: string, stream: Go2RtcStreamState): void {
    for (const consumer of stream.consumers) {
      const tokenId = consumer.tag && READER_TAG.exec(consumer.tag)?.[2];
      if (!consumer.id || !tokenId) continue;

      // a reader that may no longer talk comes back without the back channel
      const reader = this.reader(tokenId, name);
      if (reader && !(reader.listenOnly && consumer.tag !== reader.tag)) continue;
      this.go2rtcApi.streamsRoute.killConsumer(consumer.id).catch(() => {});
    }
  }

  private reader(tokenId: string, stream: string): RtspReader | undefined {
    const token = this.authService.findById(tokenId);
    if (!token || token.scope || token.stream_scope || token.user_id.startsWith(SHARE_USER_PREFIX)) return undefined;
    if (token.type !== 'api' && token.refresh_token_expires_at < Date.now()) return undefined;

    const user = this.usersService.findById(token.user_id);
    if (!user || mustSetPassword(user, token)) return undefined;

    const access = accessOf(user, token);
    if (stream && streamDenial(stream, !access.full, access)) return undefined;

    const listenOnly = !access.can('talk:write', streamCamera(stream)?._id ?? '');
    return { tag: `${listenOnly ? LISTEN_TAG : TALK_TAG}${tokenId}`, listenOnly };
  }

  private password(tokenId: string): string {
    return createHmac('sha256', this.configService.SECRETS.jwtAccessKey).update(`rtsp:${tokenId}`).digest('base64url');
  }
}
