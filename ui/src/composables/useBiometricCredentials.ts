import { i18n } from '@/i18n/index.js';

const KEY_USERNAME_PREFIX = 'cui.creds.username:';
const KEY_PASSWORD_PREFIX = 'cui.creds.password:';

export interface StoredCredentials {
  username: string;
  password: string;
}

export interface BiometryStatus {
  available: boolean;
  enrolled: boolean;
}

export async function checkBiometryAvailable(): Promise<BiometryStatus> {
  if (!__CAPACITOR__) return { available: false, enrolled: false };
  try {
    const { NativeBiometric } = await import('@capgo/capacitor-native-biometric');
    const result = await NativeBiometric.isAvailable();
    return {
      available: result.isAvailable,
      enrolled: result.isAvailable,
    };
  } catch {
    return { available: false, enrolled: false };
  }
}

export async function verifyBiometricIdentity(reason: string): Promise<void> {
  const { BiometryType, NativeBiometric } = await import('@capgo/capacitor-native-biometric');
  await NativeBiometric.verifyIdentity({
    reason,
    description: reason,
    useFallback: true,
    fallbackTitle: i18n.global.t('login.biometric.use_passcode'),
    maxAttempts: 5,
    allowedBiometryTypes: [BiometryType.MULTIPLE, BiometryType.DEVICE_CREDENTIAL],
  });
}

export async function hasStoredCredentials(serverId: string | null): Promise<boolean> {
  if (!__CAPACITOR__ || !serverId) return false;
  try {
    const { SecureStorage } = await import('@aparajita/capacitor-secure-storage');
    const username = await SecureStorage.get(KEY_USERNAME_PREFIX + serverId);
    return typeof username === 'string' && username.length > 0;
  } catch {
    return false;
  }
}

export async function saveCredentials(serverId: string, creds: StoredCredentials): Promise<void> {
  if (!__CAPACITOR__) return;
  const { SecureStorage } = await import('@aparajita/capacitor-secure-storage');
  await SecureStorage.set(KEY_USERNAME_PREFIX + serverId, creds.username);
  await SecureStorage.set(KEY_PASSWORD_PREFIX + serverId, creds.password);
}

export async function clearCredentials(serverId: string | null): Promise<void> {
  if (!__CAPACITOR__ || !serverId) return;
  try {
    const { SecureStorage } = await import('@aparajita/capacitor-secure-storage');
    await SecureStorage.remove(KEY_USERNAME_PREFIX + serverId);
    await SecureStorage.remove(KEY_PASSWORD_PREFIX + serverId);
  } catch {
    // ignore
  }
}

export async function unlockCredentials(serverId: string | null, reason: string): Promise<StoredCredentials | null> {
  if (!__CAPACITOR__ || !serverId) return null;

  try {
    await verifyBiometricIdentity(reason);
  } catch {
    return null;
  }

  try {
    const { SecureStorage } = await import('@aparajita/capacitor-secure-storage');
    const username = await SecureStorage.get(KEY_USERNAME_PREFIX + serverId);
    const password = await SecureStorage.get(KEY_PASSWORD_PREFIX + serverId);
    if (typeof username !== 'string' || typeof password !== 'string') return null;
    return { username, password };
  } catch {
    return null;
  }
}
