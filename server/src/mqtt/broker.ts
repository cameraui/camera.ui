import { PromiseTimeout } from '@camera.ui/common/utils';
import { Aedes } from 'aedes';
import { timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:net';
import { createServer as createTlsServer } from 'node:tls';

import { customSecureContext } from '../api/utils/custom-cert.js';
import { inject } from '../container.js';

import type { AuthenticateError } from 'aedes';
import type { AddressInfo, Server, Socket } from 'node:net';
import type { Server as TlsServer } from 'node:tls';
import type { DBMqttPlaintext } from '../api/database/types.js';
import type { ConfigService } from '../services/config/index.js';
import type { LoggerService } from '../services/logger/index.js';

const MAX_PACKET_BYTES = 16 * 1024 * 1024;
const CONNECT_TIMEOUT_MS = 10_000;
const MAX_CONNECTIONS = 128;

export interface MqttBrokerOptions {
  port: number;
  username: string | null;
  password: string | null;
  plaintext: DBMqttPlaintext;
  tlsPort: number | null;
}

export class MqttBroker {
  public tlsError: string | null = null;

  private aedes?: Aedes;
  private server?: Server;
  private tlsServer?: TlsServer;
  private stopCertificateWatch?: () => void;
  private logger: LoggerService;
  private configService: ConfigService;

  private readonly connections = new Set<Socket>();

  constructor() {
    this.logger = inject('logger');
    this.configService = inject('configService');
  }

  public get running(): boolean {
    return this.server?.listening ?? false;
  }

  public get tlsPort(): number | null {
    return this.tlsServer?.listening ? (this.tlsServer.address() as AddressInfo).port : null;
  }

  public async start(options: MqttBrokerOptions): Promise<void> {
    if (this.server) return;

    this.tlsError = null;
    const aedes = await Aedes.createBroker({
      maximumPacketSize: MAX_PACKET_BYTES,
      connectTimeout: CONNECT_TIMEOUT_MS,
      authenticate: (_client, username, password, done) => {
        if (!options.username || !options.password) {
          done(null, true);
          return;
        }

        if (username === options.username && !!password && safeEqual(password.toString('utf8'), options.password)) {
          done(null, true);
          return;
        }

        const error = new Error('Bad username or password') as AuthenticateError;
        error.returnCode = 4;
        done(error, false);
      },
    });

    aedes.on('clientError', (client, error) => {
      this.logger.debug(`MQTT broker client error (${client?.id ?? 'unknown'}): ${error.message}`);
    });
    aedes.on('connectionError', (client, error) => {
      this.logger.debug(`MQTT broker connection error (${client?.id ?? 'unknown'}): ${error.message}`);
    });

    const server = createServer(aedes.handle);
    this.trackConnections(server);

    // the bridge connects over 127.0.0.1, so it keeps working when the network only gets TLS
    const host = options.plaintext === 'local' ? '127.0.0.1' : undefined;
    try {
      await listen(server, options.port, host);
    } catch (error) {
      await this.cleanup(aedes, [server]);
      throw error;
    }

    this.aedes = aedes;
    this.server = server;
    server.on('error', (error) => {
      this.logger.warn(`MQTT broker server error: ${error.message}`);
    });

    this.logger.log(`Built-in MQTT broker listening on ${host ? `${host}:${options.port}` : `port ${options.port}`}`);

    if (options.tlsPort !== null) {
      await this.startTls(aedes, options.tlsPort);
    }
  }

  public async stop(): Promise<void> {
    const { aedes, server, tlsServer } = this;
    this.aedes = undefined;
    this.server = undefined;
    this.tlsServer = undefined;
    this.tlsError = null;
    this.stopCertificateWatch?.();
    this.stopCertificateWatch = undefined;

    if (aedes ?? server) {
      await this.cleanup(aedes, [server, tlsServer]);
      this.logger.log('Built-in MQTT broker stopped');
    }
  }

  private async startTls(aedes: Aedes, port: number): Promise<void> {
    const { cert, key, ca } = this.configService.ssl;
    const server = createTlsServer(
      {
        cert,
        key,
        ca,
        minVersion: 'TLSv1.2',
        handshakeTimeout: CONNECT_TIMEOUT_MS,
        SNICallback: (servername, callback) => callback(null, customSecureContext(servername)),
      },
      aedes.handle,
    );
    this.trackConnections(server);

    try {
      await listen(server, port);
    } catch (error) {
      this.tlsError = (error as Error).message;
      this.logger.warn(`Built-in MQTT broker could not listen for TLS on port ${port}: ${this.tlsError}`);
      await closeServer(server);
      return;
    }

    this.tlsServer = server;
    server.on('error', (error) => {
      this.logger.warn(`MQTT broker TLS server error: ${error.message}`);
    });
    this.stopCertificateWatch = this.configService.onSslChange((ssl) => {
      try {
        server.setSecureContext({ cert: ssl.cert, key: ssl.key, ca: ssl.ca });
      } catch (error) {
        this.logger.warn(`Built-in MQTT broker could not load the renewed host certificate: ${(error as Error).message}`);
      }
    });

    this.logger.log(`Built-in MQTT broker listening for TLS on port ${port}`);
  }

  private trackConnections(server: Server): void {
    server.on('connection', (socket) => {
      if (this.connections.size >= MAX_CONNECTIONS) {
        socket.destroy();
        return;
      }
      this.connections.add(socket);
      socket.once('close', () => this.connections.delete(socket));
    });
  }

  private async cleanup(aedes: Aedes | undefined, servers: (Server | undefined)[]): Promise<void> {
    for (const socket of this.connections) {
      socket.destroy();
    }
    this.connections.clear();
    await Promise.all(servers.filter((server) => server !== undefined).map(closeServer));
    if (aedes) {
      await PromiseTimeout(new Promise<void>((resolve) => aedes.close(() => resolve())), 2000).catch(() => {});
    }
  }
}

function closeServer(server: Server): Promise<void> {
  return PromiseTimeout(new Promise<void>((resolve) => server.close(() => resolve())), 2000).catch(() => {});
}

function listen(server: Server, port: number, host?: string): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen({ port, host }, () => {
      server.off('error', reject);
      resolve();
    });
  });
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}
