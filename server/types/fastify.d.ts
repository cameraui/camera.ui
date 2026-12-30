import type { AccessRight } from '@camera.ui/sdk';
import type { Access } from '../src/access/access.ts';
import type { DBUser } from '../src/api/database/types.ts';
import type { DBToken, JwtTokenDecoded } from '../src/api/types/index.ts';

export interface CustomLocals {
  user?: DBUser;
  items?: any[];
  jwt?: JwtTokenDecoded;
  authKind?: 'session' | 'api' | 'oauth' | 'push';
  token?: DBToken;
  access: Access;
  right?: AccessRight;
  cameraIds?: string[];
}

declare module 'fastify' {
  interface FastifyRequest {
    locals: CustomLocals;
  }
  interface FastifyContextConfig {
    uploadToDisk?: boolean;
    oauthResource?: boolean;
    pushToken?: boolean;
    formBody?: boolean;
  }
}
