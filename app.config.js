// The Expo project ID and channel are public native configuration. No token belongs here.
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

module.exports = ({ config }, env = process.env) => {
  const projectId = env.EAS_PROJECT_ID?.trim() || config.extra?.eas?.projectId;
  const channel = env.MATH_SPRINT_CHANNEL || env.EAS_BUILD_PROFILE || 'preview';
  if (!['preview', 'production', 'github-android'].includes(channel)) {
    throw new Error('Unsupported Math Sprint update channel');
  }
  if (!projectId) {
    // PRs and local builds can run entirely offline. Never ship this as the migration APK.
    return { ...config, updates: { enabled: false } };
  }
  if (!uuid.test(projectId) || /^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(projectId)) {
    throw new Error('EAS_PROJECT_ID must be the UUID of the Expo project');
  }
  if (config.extra?.eas?.projectId && config.extra.eas.projectId !== projectId) {
    throw new Error('Conflicting Expo project IDs');
  }
  const url = `https://u.expo.dev/${projectId}`;
  if (config.updates?.url && config.updates.url !== url) throw new Error('Conflicting Expo update URL');
  return {
    ...config,
    extra: { ...config.extra, eas: { ...config.extra?.eas, projectId } },
    updates: {
      ...config.updates,
      enabled: true,
      url,
      requestHeaders: { 'expo-channel-name': channel },
      // JS checks at startup and on resume. Native error recovery remains available.
      checkAutomatically: 'ON_ERROR_RECOVERY',
      fallbackToCacheTimeout: 0,
    },
  };
};
