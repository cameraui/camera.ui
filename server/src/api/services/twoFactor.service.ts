import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from 'node:crypto';

import { inject } from '../../container.js';
import { generateTotpSecret, verifyTotp } from '../../utils/totp.js';

export class TwoFactorService {
  private static readonly MAX_ATTEMPTS = 5;
  private static readonly LOCKOUT_DURATION_MS = 15 * 60 * 1000;

  private readonly ENCRYPTION_KEY: Buffer;

  private verifyAttempts = new Map<string, { count: number; lastAttempt: Date }>();
  private acceptedTimeStep = new Map<string, number>();

  constructor() {
    const configService = inject('configService');
    this.ENCRYPTION_KEY = Buffer.from(configService.SECRETS.twoFactorKey, 'hex');
  }

  public generateSecret(): string {
    return generateTotpSecret();
  }

  public verifyToken(token: string, secret: string, userId: string): boolean {
    const result = verifyTotp(token, secret);
    if (!result.valid) {
      return false;
    }

    const accepted = this.acceptedTimeStep.get(userId);
    if (accepted !== undefined && result.timeStep! <= accepted) {
      return false;
    }

    this.acceptedTimeStep.set(userId, result.timeStep!);
    return true;
  }

  public generateBackupCodes(count = 10): string[] {
    return Array.from({ length: count }, () => randomBytes(4).toString('hex').toUpperCase());
  }

  public hashBackupCode(code: string): string {
    return createHmac('sha256', this.ENCRYPTION_KEY).update(code.toUpperCase()).digest('hex');
  }

  public verifyBackupCode(code: string, hashedCodes: string[]): number {
    const keyed = this.hashBackupCode(code);
    const unkeyed = createHash('sha256').update(code.toUpperCase()).digest('hex');
    return hashedCodes.findIndex((hashed) => hashed === keyed || hashed === unkeyed);
  }

  public encryptSecret(secret: string): string {
    const iv = randomBytes(16);
    const cipher = createCipheriv('aes-256-gcm', this.ENCRYPTION_KEY, iv);
    const encrypted = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();
    return Buffer.concat([iv, authTag, encrypted]).toString('base64');
  }

  public decryptSecret(encryptedSecret: string): string {
    const data = Buffer.from(encryptedSecret, 'base64');
    const iv = data.subarray(0, 16);
    const authTag = data.subarray(16, 32);
    const encrypted = data.subarray(32);
    const decipher = createDecipheriv('aes-256-gcm', this.ENCRYPTION_KEY, iv);
    decipher.setAuthTag(authTag);
    return decipher.update(encrypted, undefined, 'utf8') + decipher.final('utf8');
  }

  public checkRateLimit(userId: string): { allowed: boolean; remainingAttempts: number } {
    const attempts = this.verifyAttempts.get(userId);
    if (attempts) {
      const timeSinceLastAttempt = Date.now() - attempts.lastAttempt.getTime();
      if (timeSinceLastAttempt > TwoFactorService.LOCKOUT_DURATION_MS) {
        this.verifyAttempts.delete(userId);
        return { allowed: true, remainingAttempts: TwoFactorService.MAX_ATTEMPTS };
      }
      if (attempts.count >= TwoFactorService.MAX_ATTEMPTS) {
        return { allowed: false, remainingAttempts: 0 };
      }
      return { allowed: true, remainingAttempts: TwoFactorService.MAX_ATTEMPTS - attempts.count };
    }
    return { allowed: true, remainingAttempts: TwoFactorService.MAX_ATTEMPTS };
  }

  public recordVerifyAttempt(userId: string): void {
    const attempts = this.verifyAttempts.get(userId) ?? { count: 0, lastAttempt: new Date() };
    attempts.count++;
    attempts.lastAttempt = new Date();
    this.verifyAttempts.set(userId, attempts);
  }

  public resetVerifyAttempts(userId: string): void {
    this.verifyAttempts.delete(userId);
  }
}
