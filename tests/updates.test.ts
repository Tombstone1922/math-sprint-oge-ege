import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import configure from '../app.config.js';
import { requireUpdates } from '../scripts/check-eas-config.mjs';
import { canPublish, channel, latestTag, selectMode, targetFor } from '../scripts/android-release.mjs';
import { apkChannel, checkInterval, createUpdateChecks, newerApk, type UpdateState } from '../src/update-policy.ts';

const config = JSON.parse(readFileSync(new URL('../app.json', import.meta.url), 'utf8')).expo;
const project = '12345678-2222-4444-8444-888888888888';
const env = { EAS_PROJECT_ID: project, MATH_SPRINT_CHANNEL: apkChannel };
const app = configure({ config }, env);
const candidate = targetFor(app, 'a'.repeat(40));

test('no account yields an offline test build, never a migration release', () => {
  const local = configure({ config }, {});
  assert.deepEqual(local.updates, { enabled: false });
  assert.throws(() => requireUpdates(local), /EAS_PROJECT_ID/);
  assert.throws(() => selectMode(targetFor(local, candidate.runtimeVersion), 'apk-41'), /No Expo link/);
});

test('PRs, manual runs, missing credentials and non-main pushes cannot publish', () => {
  const valid = { ...env, GITHUB_EVENT_NAME: 'push', GITHUB_REF: 'refs/heads/main', EXPO_READY: 'true' };
  assert.equal(canPublish(valid), true);
  for (const change of [{ GITHUB_EVENT_NAME: 'pull_request' }, { GITHUB_EVENT_NAME: 'workflow_dispatch' },
    { GITHUB_REF: 'refs/heads/fix' }, { EXPO_READY: '' }, { EAS_PROJECT_ID: ' ' }]) {
    assert.equal(canPublish({ ...valid, ...change }), false);
  }
});

test('GitHub Gradle and EAS profiles use isolated native channels and embed no token', () => {
  assert.equal(channel, apkChannel);
  assert.deepEqual(requireUpdates(app, apkChannel), { projectId: project, channel: apkChannel });
  assert.equal(app.updates.checkAutomatically, 'ON_ERROR_RECOVERY');
  assert.equal(app.updates.fallbackToCacheTimeout, 0);
  for (const profile of ['preview', 'production']) {
    const build = configure({ config }, { EAS_PROJECT_ID: project, EAS_BUILD_PROFILE: profile, EXPO_TOKEN: 'ignored' });
    assert.equal(requireUpdates(build, profile).channel, profile);
    assert.ok(!JSON.stringify(build).includes('ignored'));
    assert.throws(() => targetFor(build, candidate.runtimeVersion), /channel/);
  }
});

test('reject invalid links, wrong runtime policy and forced per-platform overrides', () => {
  assert.throws(() => configure({ config }, { EAS_PROJECT_ID: 'not-an-id' }), /UUID/);
  assert.throws(() => configure({ config }, { ...env, MATH_SPRINT_CHANNEL: 'unknown' }), /channel/);
  assert.throws(() => configure({ config: { ...config, updates: { url: 'https://example.org' } } }, env), /Conflicting/);
  assert.throws(() => requireUpdates({ ...app, runtimeVersion: '1' }), /fingerprint/);
  assert.throws(() => requireUpdates({ ...app, android: { runtimeVersion: '1' } }), /fingerprint/);
});

test('only the inspected apk-41 can migrate without published runtime metadata', () => {
  assert.equal(latestTag([{ tagName: 'apk-100', isDraft: true }, { tagName: 'apk-41', isDraft: false },
    { tagName: 'v3' }, { tagName: 'apk-9' }]), 'apk-41');
  assert.throws(() => latestTag([]));
  assert.equal(selectMode(candidate, 'apk-41', null), 'apk');
  assert.throws(() => selectMode(candidate, 'apk-42', null), /incompatible/);
});

test('matching runtime uses OTA, new native version uses APK and downgrades stop', () => {
  assert.equal(selectMode(candidate, 'apk-50', candidate), 'ota');
  const native = { ...candidate, runtimeVersion: 'b'.repeat(40) };
  assert.throws(() => selectMode(native, 'apk-50', candidate), /versionCode/);
  const bumped = { ...native, versionCode: candidate.versionCode + 1 };
  assert.equal(selectMode(bumped, 'apk-50', candidate), 'apk');
  assert.throws(() => selectMode(candidate, 'apk-51', bumped), /downgrade/);
  for (const bad of [{ schema: 2 }, { projectId: 'other' }, { channel: 'preview' }, { runtimeVersion: '' }]) {
    assert.throws(() => selectMode(bumped, 'apk-50', { ...candidate, ...bad }), /incompatible/);
  }
});

function release(run: number, version: number) {
  const name = `math-sprint-v${version}.apk`;
  const url = `https://github.com/Tombstone1922/math-sprint-oge-ege/releases/download/apk-${run}/${name}`;
  return { tag_name: 'apk-' + run, draft: false, prerelease: true, assets: [{ name, browser_download_url: url }] };
}

test('old checker still finds the APK, new checker compares native versionCode only', () => {
  const installed = release(78, 2), latest = release(80, 4);
  assert.ok(Number(/^apk-(\d+)$/.exec(installed.tag_name)?.[1]) > 41);
  assert.ok(installed.assets[0].name.endsWith('.apk'));
  assert.equal(newerApk([installed], 2), undefined);
  assert.deepEqual(newerApk([installed, latest, release(99, 3)], 2),
    { version: 4, url: latest.assets[0].browser_download_url });
});

test('ignore malformed, draft, old or foreign APK links, including wrong tag paths', () => {
  const valid = release(50, 3);
  assert.equal(newerApk([null, release(44, 1), { ...valid, draft: true }, { ...valid, tag_name: 'apk-51' },
    { ...valid, assets: [null, { name: 'app-release.apk' }, { ...valid.assets[0], browser_download_url: 'https://example.org' }] }], 2), undefined);
  assert.throws(() => newerApk([], NaN));
  assert.throws(() => newerApk({}, 2));
});

const current = async () => ({ isAvailable: false, isRollBackToEmbedded: false });
const available = async () => ({ isAvailable: true, isRollBackToEmbedded: false });
const download = async () => ({ isNew: true, isRollBackToEmbedded: false });
const fail = async () => { throw new Error('offline'); };
function setup(overrides: Partial<Parameters<typeof createUpdateChecks>[0]>) {
  const states: string[] = [];
  const check = createUpdateChecks({ enabled: true, check: current, download, ...overrides },
    (state: UpdateState) => states.push(state.kind));
  return { states, check };
}

test('disabled builds never check even manually', async () => {
  const { states, check } = setup({ enabled: false });
  await check(true);
  assert.deepEqual(states, []);
});

test('coalesce simultaneous checks, throttle resume, allow manual retry', async () => {
  const { states, check } = setup({});
  await Promise.all([check(false, 0), check(true, 0)]);
  await check(false, checkInterval - 1);
  assert.deepEqual(states, ['checking', 'current']);
  await check(false, checkInterval);
  await check(true, checkInterval + 1);
  assert.equal(states.filter(s => s === 'current').length, 3);
});

test('new APK takes priority before downloading any OTA', async () => {
  const { states, check } = setup({ apk: async () => newerApk([release(56, 3)], 2), check: fail });
  await check();
  assert.deepEqual(states, ['checking', 'apk']);
});

test('GitHub unavailable still allows OTA, pending downloads are not repeated', async () => {
  const { states, check } = setup({ apk: fail, check: available });
  await check();
  await check(true);
  assert.deepEqual(states, ['checking', 'ready']);
  const partial = setup({ apk: fail });
  await partial.check();
  assert.equal(partial.states.at(-1), 'partial');
});

test('network errors and incomplete downloads stay retryable', async () => {
  for (const overrides of [{ check: fail }, { check: available, download: fail },
    { check: available, download: async () => ({ isNew: false, isRollBackToEmbedded: false }) }]) {
    const { states, check } = setup(overrides);
    await check();
    await check(true);
    assert.deepEqual(states, ['checking', 'error', 'checking', 'error']);
  }
});

test('a rollback directive fetches the embedded version without forcing a restart', async () => {
  const { states, check } = setup({
    check: async () => ({ isAvailable: false, isRollBackToEmbedded: true }),
    download: async () => ({ isNew: false, isRollBackToEmbedded: true }),
  });
  await check();
  assert.deepEqual(states, ['checking', 'rollback']);
});
