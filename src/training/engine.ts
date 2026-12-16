function shuffle<T>(items: readonly T[], random: () => number): T[] { const a = [...items]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
export type TrainingStat = { attempts: number; correct: number; independent: number; assisted: number; dueAt: number | null; streak: number; selfAttempts?: number; selfPoints?: number; selfMax?: number; selfFull?: number };
export type TrainingWork = { input: string; hint: number; submitted: boolean; correct: boolean; matched: number; draft?: string; opened?: boolean; criteria?: boolean[]; score?: number };
export type TrainingSession<CourseId extends string> = { id: string; course: CourseId; group: number; mode: 'practice' | 'review'; phase: 'view' | 'practice' | 'result'; ids: string[]; order: string[]; options: Record<string, string[]>; position: number; work: Record<string, TrainingWork> };
export type TrainingState<CourseId extends string> = { version: 1; active: TrainingSession<CourseId> | null; stats: Record<string, TrainingStat>;
  gradingRevision?: 1;
  previousStats?: Record<string, TrainingStat>;
};
export type TrainingAction<CourseId extends string> = { type: 'start'; course?: CourseId; group: number; review?: boolean; random?: () => number } | { type: 'finish'; session: string } | { type: 'view-next' | 'next' | 'submit' | 'open-sample' | 'self-grade'; session: string; task: string } | { type: 'input'; session: string; task: string; value: string } | { type: 'hint'; session: string; task: string; level: number } | { type: 'draft'; session: string; task: string; value: string } | { type: 'criterion'; session: string; task: string; index: number; checked: boolean };

export type TrainingTask = { id: string; group: number; kind: string; options: readonly { id: string }[]; keys: readonly string[]; fixedOptions?: boolean; written?: { criteria: readonly unknown[] } };
export const emptyTrainingWork = (): TrainingWork => ({ input: '', hint: 0, submitted: false, correct: false, matched: 0 });
export function createTrainingEngine<CourseId extends string, Task extends TrainingTask>(registry: {
 defaultCourse: CourseId; sessionPrefix: string;
 gradingChange?: (task: Task) => 'key' | 'question' | undefined;
 course: (id: unknown) => { id: CourseId; tasks: readonly Task[] } | undefined;
 task: (id: string) => Task | undefined;
 taskCourse: (id: string) => { id: CourseId } | undefined;
 answer: (task: Task, options?: readonly string[]) => string;
 correct: (task: Task, input: string, options: readonly string[]) => boolean;
 ready: (task: Task, input: string) => boolean;
 valid: (task: Task, input: unknown) => input is string;
}) {
 type Stat = TrainingStat;
 type Session = TrainingSession<CourseId>; type State = TrainingState<CourseId>; type Action = TrainingAction<CourseId>;
 const { course: findCourse, task: findTask, taskCourse: findTaskCourse, answer: answer, correct: isCorrect, ready: isReady, valid: validInput } = registry;
const empty = (): State => ({ version: 1, active: null, stats: {} });
const emptyWork = emptyTrainingWork;
const emptyStat = (): Stat => ({ attempts: 0, correct: 0, independent: 0, assisted: 0, dueAt: null, streak: 0 });
const pending = (state: State, now?: number, course?: CourseId) => Object.entries(state.stats).filter(([id, s]) => findTask(id) && (!course || findTaskCourse(id)?.id === course) && s.dueAt !== null && (now === undefined || s.dueAt <= now)).sort((a, b) => a[1].dueAt! - b[1].dueAt!);
function optionsFor(id: string, random: () => number): string[] {
  const task = findTask(id)!, original = task.options.map(o => o.id);
  if (task.fixedOptions || original.length < 2) return original;
  const options = shuffle(original, random);
  return answer(task, options) !== answer(task) ? options : [...original.slice(1), original[0]];
}
function reduce(state: State, action: Action, now = Date.now()): State {
  if (action.type === 'start') {
    if (state.active || !Number.isInteger(action.group) || action.group < 1 || action.group > 10) return state;
    const course = findCourse(action.course ?? registry.defaultCourse); if (!course) return state;
    const random = action.random ?? Math.random;
    const candidates = action.review ? pending(state, now, course.id).map(([id]) => id) : course.tasks.filter(t => t.group === action.group).map(t => t.id);
    const ids = shuffle(candidates, random).slice(0, 10); if (!ids.length) return state;
    const order = shuffle(ids, random);
    if (ids.length > 1 && order.every((id, i) => id === ids[i])) order.push(order.shift()!);
    const revised = ids.some(id => registry.gradingChange?.(findTask(id)!));
    return { ...state, ...(revised ? { gradingRevision: 1 as const } : {}), active: { id: `${registry.sessionPrefix}-${now}-${Math.floor(random() * 1e9)}`, course: course.id, group: action.review ? 0 : action.group, mode: action.review ? 'review' : 'practice', phase: action.review ? 'practice' : 'view', ids, order, options: Object.fromEntries(ids.map(id => [id, optionsFor(id, random)])), position: 0, work: {} } };
  }
  const active = state.active;
  if (!active || active.id !== action.session) return state;
  if (action.type === 'finish') return { ...state, active: null };
  const id = (active.phase === 'view' ? active.ids : active.order)[active.position];
  if (active.phase === 'result' || action.task !== id) return state;
  if (action.type === 'view-next') {
    if (active.phase !== 'view') return state;
    return { ...state, active: { ...active, ...(active.position + 1 < active.ids.length ? { position: active.position + 1 } : { phase: 'practice', position: 0 }) } };
  }
  if (active.phase !== 'practice') return state;
  const task = findTask(id)!;
  const before = active.work[id] ?? (task.kind === 'written' ? { ...emptyWork(), draft: '', opened: false, criteria: task.written!.criteria.map(() => false) } : emptyWork());
  if (action.type === 'next') return !before.submitted ? state : { ...state, active: { ...active, position: active.position + 1, phase: active.position + 1 === active.order.length ? 'result' : 'practice' } };
  if (before.submitted) return state;
  let work = before, stats = state.stats;
  if (action.type === 'draft') {
    if (task.kind !== 'written' || typeof action.value !== 'string' || action.value.length > 6000 || action.value === before.draft) return state;
    work = { ...before, draft: action.value, hint: before.opened ? Math.max(1, before.hint) : before.hint };
    if (before.opened) stats = { ...stats, [id]: { ...(stats[id] ?? emptyStat()), dueAt: now, streak: 0 } };
  } else if (action.type === 'open-sample') {
    if (task.kind !== 'written' || !before.draft?.trim() || before.opened) return state;
    work = { ...before, opened: true };
  } else if (action.type === 'criterion') {
    if (task.kind !== 'written' || !before.opened || !Number.isInteger(action.index) || action.index < 0 || action.index >= task.written!.criteria.length || typeof action.checked !== 'boolean') return state;
    const criteria = [...before.criteria!]; criteria[action.index] = action.checked; work = { ...before, criteria };
  } else if (action.type === 'self-grade') {
    if (task.kind !== 'written' || !before.opened || !before.draft?.trim() || before.criteria?.length !== task.written!.criteria.length) return state;
    const score = before.criteria.filter(Boolean).length, max = task.written!.criteria.length, correct = score === max;
    work = { ...before, score, correct, matched: score, submitted: true };
    const old = stats[id] ?? emptyStat(); let dueAt = old.dueAt, streak = old.streak;
    if (!correct || before.hint) { dueAt = now; streak = 0; }
    else if (active.mode === 'review' && dueAt !== null && dueAt <= now) { streak = Math.min(3, streak + 1); dueAt = streak === 3 ? null : now + (streak === 1 ? 86400000 : 259200000); }
    stats = { ...stats, [id]: { ...old, dueAt, streak, selfAttempts: (old.selfAttempts ?? 0) + 1, selfPoints: (old.selfPoints ?? 0) + score, selfMax: (old.selfMax ?? 0) + max, selfFull: (old.selfFull ?? 0) + Number(correct) } };
  } else if (action.type === 'input') {
    if (!validInput(findTask(id)!, action.value) || action.value === before.input) return state;
    work = { ...before, input: action.value };
  } else if (action.type === 'hint') {
    if (!Number.isInteger(action.level) || action.level < 1 || action.level > 3 || action.level <= before.hint) return state;
    work = { ...before, hint: action.level }; stats = { ...stats, [id]: { ...(stats[id] ?? emptyStat()), dueAt: now, streak: 0 } };
  } else if (action.type === 'submit') {
    if (!isReady(findTask(id)!, before.input)) return state;
    const expected = answer(findTask(id)!, active.options[id]);
    const correct = isCorrect(findTask(id)!, before.input, active.options[id]), assisted = before.hint > 0;
    work = { ...before, submitted: true, correct, matched: ['number','pair','measurement','text'].includes(task.kind) ? Number(correct) : task.kind === 'multi' ? [...before.input].filter(n => expected.includes(n)).length : [...expected].filter((n, i) => n === before.input[i]).length };
    const old = stats[id] ?? emptyStat(); let dueAt = old.dueAt, streak = old.streak;
    if (!correct || assisted) { dueAt = now; streak = 0; }
    else if (active.mode === 'review' && dueAt !== null && dueAt <= now) { streak = Math.min(3, streak + 1); dueAt = streak === 3 ? null : now + (streak === 1 ? 86400000 : 259200000); }
    stats = { ...stats, [id]: { attempts: old.attempts + 1, correct: old.correct + Number(correct), independent: old.independent + Number(correct && !assisted), assisted: old.assisted + Number(assisted), dueAt, streak } };
  } else return state;
  return { ...state, stats, active: { ...active, work: { ...active.work, [id]: work } } };
}
const obj = (v: unknown): Record<string, unknown> => v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {};
const count = (v: unknown) => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : 0;
function parseSnapshot(value: unknown): State {
  const raw = obj(value); if (raw.version !== 1) throw new Error('Unsupported training progress version');
  const result = empty();
  for (const [id, value] of Object.entries(obj(raw.stats))) {
    if (!findTask(id)) continue;
    const s = obj(value), attempts = count(s.attempts), correct = Math.min(attempts, count(s.correct));
    result.stats[id] = { attempts, correct, independent: Math.min(correct, count(s.independent)), assisted: Math.min(attempts, count(s.assisted)), dueAt: s.dueAt === null ? null : count(s.dueAt), streak: Math.min(3, count(s.streak)) };
    if (findTask(id)!.kind === 'written') {
      const selfAttempts = count(s.selfAttempts), selfMax = selfAttempts * findTask(id)!.written!.criteria.length;
      result.stats[id] = { attempts: 0, correct: 0, independent: 0, assisted: 0, dueAt: result.stats[id].dueAt, streak: result.stats[id].streak, ...(selfAttempts ? { selfAttempts, selfMax, selfPoints: Math.min(selfMax, count(s.selfPoints)), selfFull: Math.min(selfAttempts, count(s.selfFull)) } : {}) };
    }
  }
  if (!raw.active) return result;
  const a = obj(raw.active), ids = Array.isArray(a.ids) ? a.ids : [], order = Array.isArray(a.order) ? a.order : [];
  const review = a.mode === 'review', group = count(a.group), course = findCourse(a.course);
  if (typeof a.id !== 'string' || !a.id || a.id.length > 100 || !course || !['practice', 'review'].includes(a.mode as string) || !['view', 'practice', 'result'].includes(a.phase as string) || !ids.length || ids.length > 10 || (!review && ids.length !== 10) || new Set(ids).size !== ids.length || ids.some(id => typeof id !== 'string' || !findTask(id) || findTaskCourse(id)?.id !== course?.id || !review && findTask(id)?.group !== group) || !review && (group < 1 || group > 10) || review && (group !== 0 || a.phase === 'view') || order.length !== ids.length || new Set(order).size !== ids.length || order.some(id => !ids.includes(id))) return result;
  const options: Record<string, string[]> = {};
  for (const id of ids as string[]) {
    const supplied = obj(a.options)[id], expected = findTask(id)!.options.map(o => o.id);
    if (!Array.isArray(supplied) || supplied.length !== expected.length || new Set(supplied).size !== expected.length || supplied.some(v => typeof v !== 'string' || !expected.includes(v))) return result;
    if (findTask(id)!.fixedOptions && supplied.some((v, i) => v !== expected[i])) return result;
    options[id] = supplied as string[];
  }
  const active: Session = { id: a.id, course: course!.id, group, mode: review ? 'review' : 'practice', phase: a.phase as Session['phase'], ids: ids as string[], order: order as string[], options, position: Math.min(ids.length, count(a.position)), work: {} };
  if (active.phase !== 'view') for (const id of active.ids) {
    const w = obj(obj(a.work)[id]); if (!Object.keys(w).length) continue;
    const task = findTask(id)!;
    if (task.kind === 'written') {
      const draft = typeof w.draft === 'string' ? w.draft.slice(0, 6000) : '', opened = w.opened === true && Boolean(draft.trim());
      const criteria = task.written!.criteria.map((_, i) => Array.isArray(w.criteria) && w.criteria[i] === true), score = criteria.filter(Boolean).length, submitted = w.submitted === true && opened;
      active.work[id] = { input: '', hint: Math.min(3, count(w.hint)), draft, opened, criteria, submitted, correct: submitted && score === criteria.length, matched: submitted ? score : 0, ...(submitted ? { score } : {}) };
      continue;
    }
    const input = validInput(findTask(id)!, w.input) ? w.input : '', hint = Math.min(3, count(w.hint)), submitted = w.submitted === true && isReady(findTask(id)!, input);
    const expected = answer(findTask(id)!, options[id]), correct = submitted && isCorrect(findTask(id)!, input, options[id]);
    active.work[id] = { input, hint, submitted, correct, matched: submitted ? ['number','pair','measurement','text'].includes(task.kind) ? Number(correct) : task.kind === 'multi' ? [...input].filter(c => expected.includes(c)).length : [...expected].filter((c, i) => c === input[i]).length : 0 };
  }
  if (active.phase === 'view') active.position = Math.min(ids.length - 1, active.position);
  else {
    const missed = active.order.findIndex((id, i) => (i < active.position || active.phase === 'result') && !active.work[id]?.submitted);
    if (missed >= 0) { active.position = missed; active.phase = 'practice'; }
    else if (active.position === ids.length) active.phase = 'result';
  }
  result.active = active; return result;
}
// v1 stores aggregate counters, not a log of answers. Only active work can be regraded.
// Keep the original counters separately, outside totals and the review scheduler.
function parse(value: unknown): State {
  const snapshot = parseSnapshot(value), raw = obj(value);
  const policy = registry.gradingChange;
  if (!policy) return snapshot;
  const changed = (id: string) => policy(findTask(id)!);
  const archive: State['stats'] = {};
  if (raw.gradingRevision !== undefined) {
    if (raw.gradingRevision !== 1) throw new Error('Unsupported grading revision');
    snapshot.gradingRevision = 1;
    if (raw.previousStats) {
      const previous = parseSnapshot({ version: 1, stats: raw.previousStats });
      for (const [id, stat] of Object.entries(previous.stats)) if (changed(id)) archive[id] = stat;
    }
  } else {
    for (const [id, stat] of Object.entries(snapshot.stats)) {
      if (!changed(id)) continue;
      archive[id] = stat;
      delete snapshot.stats[id];
      snapshot.gradingRevision = 1;
    }
    const active = snapshot.active;
    if (active && active.ids.some(changed)) {
      snapshot.gradingRevision = 1;
      for (const [id, work] of Object.entries(active.work)) {
        const change = changed(id);
        if (!change) continue;
        // parseSnapshot already checked the saved input against the current key.
        if (change === 'key' && work.submitted && work.correct) {
          const assisted = Number(work.hint > 0);
          snapshot.stats[id] = { attempts: 1, correct: 1, independent: 1-assisted, assisted, dueAt: assisted ? 0 : null, streak: 0 };
          continue;
        }
        // Keep typed answers and written drafts editable. Obsolete checkboxes must
        // never be interpreted as answers to the new rubric.
        work.submitted = false;
        work.correct = false;
        work.matched = 0;
        delete work.score;
        if (work.criteria) work.criteria = work.criteria.map(() => false);
      }
      if (active.phase !== 'view') {
        const retry = active.order.findIndex(id => !active.work[id]?.submitted);
        if (retry >= 0 && (retry < active.position || active.phase === 'result')) {
          active.phase = 'practice';
          active.position = retry;
        }
      }
    }
  }
  if (Object.keys(archive).length) snapshot.previousStats = archive;
  return snapshot;
}
const totals = (state: State, group?: number, course?: CourseId) => Object.entries(state.stats).filter(([id]) => (group === undefined || findTask(id)?.group === group) && (!course || findTaskCourse(id)?.id === course)).reduce((out, [, s]) => ({ attempts: out.attempts + s.attempts, correct: out.correct + s.correct, independent: out.independent + s.independent, assisted: out.assisted + s.assisted, selfAttempts: out.selfAttempts + (s.selfAttempts ?? 0), selfPoints: out.selfPoints + (s.selfPoints ?? 0), selfMax: out.selfMax + (s.selfMax ?? 0), selfFull: out.selfFull + (s.selfFull ?? 0) }), { attempts: 0, correct: 0, independent: 0, assisted: 0, selfAttempts: 0, selfPoints: 0, selfMax: 0, selfFull: 0 });

 return { empty: empty, emptyWork: emptyWork, options: optionsFor, reduce: reduce, parse: parse, pending: pending, totals: totals };
}
