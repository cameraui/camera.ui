import semver from 'semver';

export const NVR_PLUGIN_NAMES = ['@camera.ui/camera-ui-nvr'];

const MIN_NVR_VERSION = '1.9.8';

export function isOutdatedNvr(version: string | undefined): boolean {
  const release = semver.coerce(version);
  return !!release && semver.lt(release, MIN_NVR_VERSION);
}
