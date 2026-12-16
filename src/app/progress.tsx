import React, { useMemo, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Back, Button, PageHeader, Screen, type } from '../components';
import { modules } from '../content';
import { getGroupCount, getGroupProblems } from '../engine';
import { accuracy, emptyGroup, pendingMistakes } from '../learning-progress';
import { groupTitle, LearningBar, percentText, reviewTime, useLearningClock } from '../learning-ui';
import { useProgress } from '../progress';
import { colors, surface } from '../theme';
import { useScience } from '../science/provider';
import { useInformatics } from '../informatics/provider';
import { examTitles, plannedSubject, subjects, type PlannedSubjectId } from '../subjects';
import { subjectSummary } from '../training/summary';

function OtherProgress({ subject, summary, now }: { subject: PlannedSubjectId; now:number; summary: ReturnType<typeof subjectSummary> }) {
  const name = subject === 'physics' ? 'Физика' : 'Информатика';
  return <>
    {summary.attempts > 0 && <View style={styles.hero}>
      <Text style={styles.heroCaption}>{name.toLocaleUpperCase('ru-RU')} · БЕЗ ПОДСКАЗОК</Text>
      <Text style={styles.heroNumber}>{percentText(accuracy(summary.independent,summary.attempts))}</Text>
      <Text style={styles.heroText}>Самостоятельно верно: {summary.independent} из {summary.attempts}</Text>
      <Text style={styles.heroText}>Всего верно: {summary.correct}. С помощью: {summary.assisted}.</Text>
    </View>}
    {summary.selfAttempts > 0 && <View style={styles.card}>
      <Text style={styles.moduleTitle}>Самопроверка</Text>
      <Text style={styles.note}>Работ проверено: {summary.selfAttempts}. Выполнено критериев: {summary.selfPoints} из {summary.selfMax}. Эти отметки считаются отдельно от точности ответов.</Text>
    </View>}
    {summary.archived > 0 && <Text style={styles.note}>
      Исправили {subject === 'physics' ? 'условия и критерии ЕГЭ №4 и №21' : 'задания ЕГЭ №2 и №15'}. Прежние результаты сохранены отдельно. Попыток в архиве: {summary.archived}. Они не влияют на точность и повторение.
    </Text>}
    {summary.courses.length ? <>
      <Text style={[type.section,{marginTop:24}]}>По номерам экзамена</Text>
      <Text style={styles.note}>Можно повторить сейчас: {summary.due}.{summary.next !== null ? ' Ближайшее повторение — '+reviewTime(summary.next,now)+'.' : ''}</Text>
      {summary.courses.map(row => <Pressable key={row.id} accessibilityRole="button"
        onPress={() => router.push({ pathname:'/subject-module', params:{subject,exam:row.exam,number:String(row.number)} })}
        style={({pressed})=>[styles.card,pressed && surface.pressed]}>
        <View style={styles.row}><Text style={[styles.moduleTitle,{flex:1}]}>{examTitles[row.exam]} №{row.number} · {row.title}</Text><Text style={styles.arrow}>›</Text></View>
        {row.attempts > 0 && <Text style={styles.note}>Без подсказок верно: {row.independent} из {row.attempts}</Text>}
        {row.selfAttempts > 0 && <Text style={styles.note}>Самопроверок: {row.selfAttempts} · критериев: {row.selfPoints} из {row.selfMax}</Text>}
        {row.due > 0 ? <Text style={styles.done}>К повторению: {row.due}</Text> : row.next !== null && <Text style={styles.note}>Повторить {reviewTime(row.next,now)}</Text>}
      </Pressable>)}
    </> : <Text style={styles.note}>Здесь появятся проверенные ответы и результаты самопроверки по каждому номеру.</Text>}
    <Button secondary title={name + ' · выбрать задание'} onPress={() => router.push({ pathname:'/subject',params:{subject,exam:summary.courses[0]?.exam ?? 'oge'} })} />
  </>;
}


export default function ProgressPage() {
  const { module: requested, subject: filter } = useLocalSearchParams<{ module?: string; subject?:string }>();
  const physics = useScience(), info = useInformatics(), now = useLearningClock();
  const science = useMemo(() => subjectSummary('physics',physics.state,now), [physics.state,now]);
  const computing = useMemo(() => subjectSummary('informatics',info.state,now), [info.state,now]);
  const selected = modules.find(m => m.id === requested);
  const [expanded, setExpanded] = useState<Record<string, boolean>>(selected ? { [selected.id]: true } : {});
  const { progress } = useProgress();
  const firstActive = progress.attempts || progress.completed ? undefined :
    computing.courses.length || computing.archived ? 'informatics' : science.courses.length || science.archived ? 'physics' : undefined;
  const subject = selected ? undefined : filter ? plannedSubject(filter) : firstActive;
  const channel = subject === 'informatics' ? info : physics;
  const summary = subject === 'informatics' ? computing : science;
  const counters = { math:progress, physics:science, informatics:computing };
  const candidates = selected ? [selected] : modules.filter(m => progress.byModule[m.id]);
  const weak = candidates.flatMap(module => Object.entries(progress.byModule[module.id]?.byGroup ?? {}).flatMap(([group, data]) => data.attempts >= 3 && data.independent / data.attempts < .8 ? [{ module, group: Number(group), data }] : [])).sort((a, b) => a.data.independent / a.data.attempts - b.data.independent / b.data.attempts).slice(0, 3);
  const totals = selected ? progress.byModule[selected.id] : progress;
  return <Screen>
    {selected && <Back />}
    <PageHeader label="РЕЗУЛЬТАТЫ ЗАНЯТИЙ" title="Мой прогресс" description={selected?.title ?? 'Верные ответы без подсказок по каждому предмету'} />
    {!selected && <View accessibilityRole="tablist" style={styles.subjects}>
      {subjects.map(({id,title}) => {
        const data = counters[id], current = id === (subject ?? 'math');
        const status = id === 'physics' ? physics : id === 'informatics' ? info : undefined;
        const manual = id === 'physics' ? science.selfAttempts : id === 'informatics' ? computing.selfAttempts : 0;
        const label = status?.loadError ? 'Ошибка' : status && !status.ready ? '…' : data.attempts ? `${data.independent} из ${data.attempts}` : manual ? `Самопроверок: ${manual}` : '—';
        return <Pressable key={id} accessibilityRole="tab" accessibilityState={{selected:current}} aria-selected={current}
          accessibilityLabel={`${title}, ${label}`} onPress={() => router.setParams({subject:id})}
          style={({pressed})=>[styles.subject,current && styles.current,pressed && surface.pressed]}>
          <Text style={[styles.subjectName,current && styles.currentText]}>{title}</Text>
          <Text style={[styles.subjectValue,current && styles.currentText]}>{label}</Text>
        </Pressable>;
      })}
    </View>}
    {subject ? channel.ready ? <OtherProgress now={now} subject={subject} summary={summary} /> :
      channel.loadError ? <Button title="Повторить загрузку результатов" onPress={channel.retryLoad} /> :
      <Text style={styles.note}>Загружаем результаты…</Text> : <>
    {!selected && <Text style={[type.section,{marginTop:22}]}>Математика</Text>}
    <View style={styles.hero}><Text style={styles.heroCaption}>БЕЗ ПОДСКАЗОК В ТРЕНИРОВКЕ</Text><Text style={styles.heroNumber}>{percentText(accuracy(totals?.independent ?? 0, totals?.attempts ?? 0))}</Text><Text style={styles.heroText}>Самостоятельно верно: {totals?.independent ?? 0} из {totals?.attempts ?? 0}</Text></View>
    <View style={styles.stats}><View style={styles.stat}><Text style={styles.statValue}>{percentText(accuracy(totals?.correct ?? 0, totals?.attempts ?? 0))}</Text><Text style={styles.statLabel}>верных ответов</Text></View><View style={styles.stat}><Text style={styles.statValue}>{totals?.assisted ?? 0}</Text><Text style={styles.statLabel}>ответов с помощью</Text></View><View style={styles.stat}><Text style={styles.statValue}>{totals?.completed ?? 0}</Text><Text style={styles.statLabel}>тренировок</Text></View></View>
    {!selected && <Text style={styles.note}>Ежедневных тренировок в последних 60 записях: {progress.daily.history.length}. Повторений ошибок: {progress.reviewSessions} · успешных циклов закрепления: {progress.reviewed}. Короткие повторы считаются отдельно от обычных десяток.</Text>}
    {progress.completed > 0 && !progress.attempts && <Text style={styles.note}>Прежние рекорды сохранены. Подробные данные по ответам и группам начнут собираться с новой тренировки.</Text>}
    <Button title={`Повторить ошибки · ${pendingMistakes(progress, { moduleId: selected?.id }).length}`} secondary onPress={() => router.push({ pathname: '/review', params: selected ? { module: selected.id } : {} })} />
    {weak.length > 0 && <View style={{ marginTop: 28 }}><Text style={type.section}>Стоит повторить</Text><Text style={styles.note}>Группы, где пока меньше 80% самостоятельных ответов после трёх и более задач.</Text>{weak.map(({ module, group, data }) => <Pressable accessibilityRole="button" key={`${module.id}:${group}`} onPress={() => router.push({ pathname: '/guided', params: { module: module.id, group: String(group) } })} style={styles.recommendation}><View style={{ flex: 1 }}><Text style={styles.moduleLabel}>{module.title}</Text><Text style={styles.groupTitle}>{groupTitle(module.id, group)}</Text></View><Text style={styles.weakValue}>{percentText(accuracy(data.independent, data.attempts))} ›</Text></Pressable>)}</View>}
    {!selected && <View style={styles.card}><Text style={styles.moduleTitle}>Другие режимы</Text><Text style={styles.note}>Результаты второй части и поиска ошибок считаются отдельно от проверки числовых ответов.</Text><Button secondary title="Вторая часть ОГЭ" onPress={() => router.push('/extended')} /><Button secondary title="Найди ошибку" onPress={() => router.push('/detective')} /><Button secondary title="Результаты пробных работ" onPress={() => router.push('/exam-hub')} /></View>}
    <Text style={[type.section, { marginTop: 28, marginBottom: 8 }]}>{selected ? 'Группы модуля' : 'Темы'}</Text>
    <Text style={styles.note}>Группа отмечается пройденной, когда попробованы все её задачи. Точность и самостоятельность показаны отдельно.</Text>
    {!candidates.length && <View style={styles.card}><Text style={styles.moduleTitle}>Начнём с первой тренировки</Text><Text style={styles.note}>После каждого проверенного ответа здесь появятся результаты. Для подробной статистики не обязательно заканчивать все десять задач.</Text><Button title="Выбрать модуль" onPress={() => router.dismissTo('/topics')} /></View>}
    {candidates.map(module => {
      const data = progress.byModule[module.id], count = getGroupCount(module.id), groups = Array.from({ length: count }, (_, i) => ({ group: i + 1, data: data?.byGroup[i + 1] ?? emptyGroup(), size: getGroupProblems(module.id, i + 1).length }));
      const covered = groups.filter(g => g.data.seen.length >= g.size).length, open = Boolean(expanded[module.id]);
      return <View style={styles.card} key={module.id}>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setExpanded(before => ({ ...before, [module.id]: !before[module.id] }))}>
          <View style={styles.row}><Text style={[styles.moduleTitle, { flex: 1 }]}>{module.title}</Text><Text style={styles.arrow}>{open ? '⌃' : '⌄'}</Text></View>
          <Text style={styles.note}>{percentText(accuracy(data?.independent ?? 0, data?.attempts ?? 0))} самостоятельно · {data?.attempts ?? 0} ответов</Text>
          <LearningBar percent={covered / count * 100} />
          <Text style={styles.meta}>Пройдено групп: {covered}/{count} · рекорд: {data?.best ?? 0}/10</Text>
        </Pressable>
        {open && groups.map(({ group, data, size }) => <View style={styles.group} key={group}>
          <View style={styles.row}><Text style={[styles.groupTitle, { flex: 1 }]}>{group}. {groupTitle(module.id, group)}</Text>{data.seen.length >= size && <Text style={styles.done}>Пройдена</Text>}</View>
          <Text style={styles.meta}>Задач попробовано: {data.seen.length}/{size} · тренировок: {data.completed}</Text>
          <LearningBar percent={data.seen.length / size * 100} />
          <Text style={styles.note}>{data.attempts ? `Верно: ${percentText(accuracy(data.correct, data.attempts))} · без подсказок: ${percentText(accuracy(data.independent, data.attempts))}` : 'Ещё нет проверенных ответов'}</Text>
          <Button title="Тренировать эту группу  →" secondary onPress={() => router.push({ pathname: '/guided', params: { module: module.id, group: String(group) } })} />
        </View>)}
      </View>;
    })}
    {selected && <Button title="Посмотреть все темы" secondary onPress={() => router.replace('/progress')} />}
    </>}
  </Screen>;
}
const styles = StyleSheet.create({
  subjects: { gap: 7, marginTop: 16 },
  subject: { ...surface.panel, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', paddingHorizontal: 15, paddingVertical: 11, minHeight: 48, gap: 6 },
  current: { backgroundColor: colors.bluePale, borderColor: colors.blue },
  subjectName: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  subjectValue: { color: colors.muted, fontSize: 14, fontWeight: '700' },
  currentText: { color: colors.blue },
  hero: { ...surface.hero, padding: 23, marginTop: 23 }, heroCaption: { fontSize: 12, fontWeight: '800', letterSpacing: 1, color: colors.heroCaption }, heroNumber: { color: colors.white, fontSize: 60, fontWeight: '800', marginTop: 8 }, heroText: { color: colors.heroText, fontSize: 14, lineHeight: 21 }, stats: { flexDirection: 'row', gap: 6, marginTop: 12 }, stat: { ...surface.panel, flex: 1, paddingVertical: 15, paddingHorizontal: 6, alignItems: 'center' }, statValue: { fontSize: 22, color: colors.navy, fontWeight: '800' }, statLabel: { fontSize: 12, lineHeight: 15, color: colors.muted, textAlign: 'center', marginTop: 4 }, note: { fontSize: 13, lineHeight: 20, color: colors.muted, marginTop: 7 }, card: { ...surface.panel, padding: 18, marginTop: 12 }, row: { flexDirection: 'row', alignItems: 'center', gap: 10 }, moduleTitle: { fontSize: 18, lineHeight: 24, color: colors.ink, fontWeight: '800' }, arrow: { color: colors.blue, fontSize: 23 }, meta: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 7 }, group: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 16, marginTop: 17 }, groupTitle: { color: colors.ink, fontSize: 15, lineHeight: 21, fontWeight: '700' }, done: { color: colors.green, fontSize: 12, fontWeight: '800' }, recommendation: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FFF7E6', borderRadius: 17, padding: 15, marginTop: 10 }, moduleLabel: { fontSize: 12, fontWeight: '700', color: colors.muted, marginBottom: 4 }, weakValue: { color: '#815C25', fontWeight: '800', fontSize: 17 } });
