import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readConfig, requireUpdates, root } from './check-eas-config.mjs';

export const packageName = 'com.tombstone1922.mathsprint';
export const channel = 'github-android';

export function latestTag(releases) {
  const numbers = releases.filter(r => !r.isDraft && /^apk-[1-9]\d*$/.test(r.tagName))
    .map(r => Number(r.tagName.slice(4)));
  const last = Math.max(...numbers);
  if (!Number.isSafeInteger(last) || last < 41) throw new Error('Cannot identify the last Android release');
  return 'apk-' + last;
}

export function targetFor(app, runtimeVersion) {
  const versionCode = app.android?.versionCode;
  if (app.android?.package !== packageName || !Number.isInteger(versionCode) || versionCode < 2 || versionCode > 2100000000) {
    throw new Error('Invalid Android application ID or versionCode');
  }
  if (!/^[0-9a-f]{40}$/.test(runtimeVersion)) throw new Error('Invalid Android fingerprint');
  const link = app.updates?.enabled ? requireUpdates(app, channel) : null;
  return { schema: 1, versionCode, runtimeVersion, ...link };
}

export function selectMode(next, tag, previous) {
  if (!next.projectId || next.channel !== channel) throw new Error('No Expo link for Android');
  // apk-41 was inspected directly. Later releases must supply their own metadata.
  if (tag === 'apk-41') return 'apk';
  if (previous?.schema !== 1 || previous.projectId !== next.projectId || previous.channel !== channel ||
      !Number.isInteger(previous.versionCode) || previous.versionCode < 2 || !/^[0-9a-f]{40}$/.test(previous.runtimeVersion)) {
    throw new Error('Invalid or incompatible ota-runtime.json for ' + tag);
  }
  if (next.versionCode > previous.versionCode) return 'apk';
  if (next.versionCode < previous.versionCode) throw new Error('Refusing an Android downgrade');
  if (next.runtimeVersion !== previous.runtimeVersion) {
    throw new Error('Native runtime changed. Increase expo.android.versionCode in app.json and rebuild.');
  }
  return 'ota';
}

function run(binary, args) {
  return execFileSync(binary, args, { cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
}

export function canPublish(env) {
  return env.GITHUB_EVENT_NAME === 'push' && env.GITHUB_REF === 'refs/heads/main' &&
    env.EXPO_READY === 'true' && Boolean(env.EAS_PROJECT_ID?.trim());
}

function plan() {
  const env = process.env;
  const { runtimeVersion } = JSON.parse(run('node_modules/.bin/expo-updates',
    ['runtimeversion:resolve', '--platform', 'android', '--workflow', 'managed']));
  const next = targetFor(readConfig(), runtimeVersion);
  const metadata = resolve(env.RUNNER_TEMP, 'ota-runtime.json');
  if (process.argv[2] === '--verify-prebuild') {
    // Use the clean managed fingerprint for both EAS Update and Gradle. Compiling
    // plugins creates extra files in node_modules that otherwise change the hash.
    const expected = JSON.parse(readFileSync(metadata, 'utf8'));
    if (JSON.stringify(next) !== JSON.stringify(expected)) throw new Error('Prebuild changed the Android target');
    appendFileSync(env.GITHUB_ENV, 'EXPO_UPDATES_FINGERPRINT_OVERRIDE=' + runtimeVersion + '\n');
    console.log('Verified clean Android fingerprint after prebuild:', runtimeVersion);
    return;
  }
  let mode = 'test';
  if (canPublish(env)) {
    const tag = latestTag(JSON.parse(run('gh', ['release', 'list', '--json', 'tagName,isDraft', '--limit', '100'])));
    const previous = tag === 'apk-41' ? null :
      JSON.parse(run('gh', ['release', 'download', tag, '-p', 'ota-runtime.json', '-O', '-']));
    mode = selectMode(next, tag, previous);
    if (mode === 'apk' && !(Number(env.GITHUB_RUN_NUMBER) > Number(tag.slice(4)))) {
      throw new Error('APK release tag must be newer than ' + tag);
    }
  }
  const file = 'math-sprint-v' + next.versionCode + '.apk';
  writeFileSync(metadata, JSON.stringify(next, null, 2) + '\n');
  appendFileSync(env.GITHUB_OUTPUT, 'mode=' + mode + '\nfile=' + file + '\n');
  const summary = 'Android ' + mode + ' · versionCode ' + next.versionCode + ' · ' + (next.channel ?? 'OTA disabled');
  console.log(summary);
  appendFileSync(env.GITHUB_STEP_SUMMARY, summary + '\n');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) plan();
