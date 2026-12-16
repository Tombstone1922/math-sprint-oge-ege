import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { Alert, AppState, Linking, Platform, StyleSheet, Text, View } from 'react-native';
import { nativeApplicationVersion, nativeBuildVersion } from 'expo-application';
import * as Updates from 'expo-updates';
import { Button } from './components';
import { colors, surface } from './theme';
import { apkChannel, createUpdateChecks, newerApk, releasesUrl, type UpdateState } from './update-policy';

const enabled = !__DEV__ && Platform.OS !== 'web' && Updates.isEnabled;
const githubBuild = Platform.OS === 'android' && Updates.channel === apkChannel;
const initial: UpdateState = { kind: enabled ? 'idle' : 'disabled' };
const UpdateContext = createContext<{ state: UpdateState; manual: () => void }>({ state: initial, manual: () => {} });

async function checkAndroidPackage() {
  const request = new AbortController();
  const timeout = setTimeout(() => request.abort(), 8000);
  try {
    const response = await fetch(releasesUrl, {
      signal: request.signal, headers: { Accept: 'application/vnd.github+json' },
    });
    if (!response.ok) throw new Error('GitHub releases unavailable');
    return newerApk(await response.json(), Number(nativeBuildVersion));
  } finally { clearTimeout(timeout); }
}

export function UpdateProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState(initial);
  const check = useMemo(() => createUpdateChecks({
    enabled,
    apk: githubBuild ? checkAndroidPackage : undefined,
    check: Updates.checkForUpdateAsync,
    download: Updates.fetchUpdateAsync,
  }, setState), []);

  useEffect(() => {
    if (!enabled) return;
    void check();
    const sub = AppState.addEventListener('change', status => {
      if (status === 'active') void check();
    });
    return () => sub.remove();
  }, [check]);
  return <UpdateContext.Provider value={{ state, manual: () => { void check(true); } }}>
    {children}
  </UpdateContext.Provider>;
}

const descriptions = {
  disabled: 'В этой сборке обновления по сети отключены.',
  idle: 'Проверяем обновления при открытии приложения.',
  checking: 'Проверяем обновления…',
  current: 'Установлена актуальная версия.',
  partial: 'Обновлений уроков нет. Проверить новую версию APK пока не удалось.',
  error: 'Не удалось проверить или загрузить обновление. Можно заниматься без сети.',
  ready: 'Обновление загружено. Оно применится при следующем запуске. Можно продолжать занятие.',
  rollback: 'Загружена команда возврата к встроенной версии. Она применится при следующем запуске.',
  apk: 'Доступна новая версия приложения. Скачай APK и подтверди обновление в Android.',
};

function confirmRestart() {
  Alert.alert('Перезапустить приложение?', 'Заверши текущую работу и убедись, что результаты сохранены.', [
    { text: 'Позже', style: 'cancel' },
    { text: 'Перезапустить', onPress: () => {
      void Updates.reloadAsync().catch(() => Alert.alert('Закрой приложение и открой снова.'));
    } },
  ]);
}

// A single, non-modal notice on Today. No alert or reload over a solution or exam.
export function UpdatePanel({ prominent = false }: { prominent?: boolean }) {
  const { state, manual } = useContext(UpdateContext);
  const pending = state.kind === 'ready' || state.kind === 'rollback' || state.kind === 'apk';
  if (__DEV__ || Platform.OS === 'web' || prominent !== pending) return null;
  const installed = [nativeApplicationVersion, nativeBuildVersion && `сборка ${nativeBuildVersion}`].filter(Boolean).join(' · ');
  return <View style={[styles.panel, pending && { backgroundColor: colors.mint }]}>
    <Text style={styles.heading}>{pending ? 'Обновление приложения' : 'Версия ' + installed}</Text>
    <Text accessibilityLiveRegion="polite" style={styles.body}>{descriptions[state.kind]}</Text>
    {state.kind === 'apk' ? <Button title="Скачать APK с GitHub" onPress={() => {
      void Linking.openURL(state.apk.url).catch(() => Alert.alert('Не удалось открыть ссылку. Попробуй позже.'));
    }} /> : pending ? <Button title="Применить сейчас" onPress={confirmRestart} /> :
      state.kind !== 'disabled' && <Button secondary title="Проверить обновления" disabled={state.kind === 'checking'} onPress={manual} />}
  </View>;
}

const styles = StyleSheet.create({
  panel: { ...surface.panel, padding: 16, marginTop: 16 },
  heading: { color: colors.ink, fontSize: 16, lineHeight: 22, fontWeight: '700' },
  body: { color: colors.muted, fontSize: 14, lineHeight: 20, marginTop: 5 },
});
