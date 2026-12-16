import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const { getConfig } = createRequire(import.meta.url)('expo/config');
export const root = fileURLToPath(new URL('../', import.meta.url));

export function readConfig() {
  return getConfig(root, { isPublicConfig: true }).exp;
}

export function requireUpdates(app, expected) {
  const id = app.extra?.eas?.projectId;
  if (!id || !app.updates?.enabled || app.updates.url !== `https://u.expo.dev/${id}`) {
    throw new Error('Set EAS_PROJECT_ID in GitHub Actions variables before building or publishing OTA.');
  }
  const channel = app.updates.requestHeaders?.['expo-channel-name'];
  if (!['preview', 'production', 'github-android'].includes(channel) || (expected && channel !== expected)) {
    throw new Error('Update channel does not match the requested build');
  }
  if (app.runtimeVersion?.policy !== 'fingerprint' || app.android?.runtimeVersion || app.ios?.runtimeVersion) {
    throw new Error('The native runtime must use the shared fingerprint policy');
  }
  return { projectId: id, channel };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { channel } = requireUpdates(readConfig(), process.argv[2]);
  console.log(`Expo Update configured for ${channel}`);
}
