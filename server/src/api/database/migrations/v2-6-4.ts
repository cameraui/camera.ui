import { randomRtspPassword } from '../../../services/config/defaults.js';

import type { Migration } from './types.js';

const migration: Migration = {
  version: '2.6.4',
  description: 'the RTSP login admin/admin gets a random password',
  async up(ctx) {
    const { username, password } = ctx.configService.go2rtcConfig.rtsp;
    if (username !== 'admin' || password !== 'admin') return;
    await ctx.configService.writeGo2RtcConfigFile({ rtsp: { password: randomRtspPassword() } });
    ctx.logger.warn('RTSP: the login admin/admin got a random password, apps that use it need the new one from Settings, Streaming');
  },
};

export default migration;
