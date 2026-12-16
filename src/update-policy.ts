export const apkChannel = 'github-android';
export const releasesUrl = 'https://api.github.com/repos/Tombstone1922/math-sprint-oge-ege/releases?per_page=30';
const downloadRoot = 'https://github.com/Tombstone1922/math-sprint-oge-ege/releases/download';
export const checkInterval = 15 * 60 * 1000;

type Apk = { version: number; url: string };
export function newerApk(releases: unknown, installed: number): Apk | undefined {
  if (!Array.isArray(releases) || !Number.isSafeInteger(installed) || installed <= 0) {
    throw new Error('Invalid release list or installed version');
  }
  let best: Apk | undefined;
  for (const release of releases) {
    if (release?.draft !== false || !/^apk-[1-9]\d*$/.test(release.tag_name) || !Array.isArray(release.assets)) continue;
    for (const asset of release.assets) {
      const match = /^math-sprint-v([1-9]\d*)\.apk$/.exec(asset?.name);
      if (!match) continue;
      const version = Number(match[1]);
      // Never follow an arbitrary asset URL. Release tags are compatible with apk-41,
      // but newer clients compare the Android versionCode, never a JS build variable.
      const url = `${downloadRoot}/${release.tag_name}/${asset.name}`;
      if (asset.browser_download_url !== url || version > 2100000000 || version <= (best?.version ?? installed)) continue;
      best = { version, url };
    }
  }
  return best;
}

export type UpdateState =
  | { kind: 'disabled' | 'idle' | 'checking' | 'current' | 'error' | 'partial' | 'ready' | 'rollback' }
  | { kind: 'apk'; apk: Apk };
type UpdateSource = {
  enabled: boolean;
  apk?: () => Promise<Apk | undefined>;
  check: () => Promise<{ isAvailable: boolean; isRollBackToEmbedded: boolean }>;
  download: () => Promise<{ isNew: boolean; isRollBackToEmbedded: boolean }>;
};

// One request at a time, even when a manual check and an AppState event coincide.
// Neither network failures nor successful downloads may interrupt a training round.
export function createUpdateChecks(source: UpdateSource, notify: (state: UpdateState) => void) {
  let last = -Infinity, running = false, pending = false;
  return async function check(manual = false, now = Date.now()) {
    if (!source.enabled || running || pending || (!manual && now >= last && now - last < checkInterval)) return;
    running = true;
    last = now;
    notify({ kind: 'checking' });
    try {
      let partial = false;
      if (source.apk) {
        try {
          const apk = await source.apk();
          if (apk) { notify({ kind: 'apk', apk }); return; }
        } catch { partial = true; } // Expo can be reachable even if GitHub is down.
      }
      const result = await source.check();
      if (!result.isAvailable && !result.isRollBackToEmbedded) {
        notify({ kind: partial ? 'partial' : 'current' });
        return;
      }
      const saved = await source.download();
      if (!saved.isNew && !saved.isRollBackToEmbedded) throw new Error('Update was not downloaded');
      pending = true;
      notify({ kind: saved.isRollBackToEmbedded ? 'rollback' : 'ready' });
    } catch {
      notify({ kind: 'error' });
    } finally { running = false; }
  };
}
