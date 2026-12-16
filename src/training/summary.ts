import type { TrainingState } from './engine.ts';
import { informaticsTaskCourse } from '../informatics/courses.ts';
import { taskCourse } from '../science/courses.ts';
import { courseExam } from '../subject-bank.ts';
import type { PlannedSubjectId, ExamId } from '../subjects.ts';

function counters() {
  return { attempts:0, correct:0, independent:0, assisted:0, selfAttempts:0, selfPoints:0, selfMax:0, due:0, next:null as number | null };
}
type CourseSummary = ReturnType<typeof counters> & { id:string; number:number; title:string; exam:ExamId };

// Group in one pass so a long progress history is not rescanned once per course.
export function subjectSummary(subject: PlannedSubjectId, state: TrainingState<string>, now: number) {
  const getCourse = subject === 'physics' ? taskCourse : informaticsTaskCourse;
  const total = counters(), rows = new Map<string,CourseSummary>();
  for (const [id, stat] of Object.entries(state.stats)) {
    const course = getCourse(id);
    if (!course) continue;
    const {id:courseId, number, title} = course;
    const row = rows.get(courseId) ?? { ...counters(), id:courseId, number, title, exam:courseExam(courseId) };
    for (const target of [row, total]) {
      target.attempts += stat.attempts;
      target.correct += stat.correct;
      target.independent += stat.independent;
      target.assisted += stat.assisted;
      target.selfAttempts += stat.selfAttempts ?? 0;
      target.selfPoints += stat.selfPoints ?? 0;
      target.selfMax += stat.selfMax ?? 0;
      if (stat.dueAt !== null) {
        if (stat.dueAt <= now) target.due++;
        else target.next = Math.min(target.next ?? Infinity,stat.dueAt);
      }
    }
    rows.set(courseId,row);
  }
  const courses = [...rows.values()].sort((a,b) => b.due - a.due || (a.exam === b.exam ? a.number - b.number : a.exam === 'oge' ? -1 : 1));
  const archived = Object.values(state.previousStats ?? {}).reduce((sum,s) => sum + s.attempts + (s.selfAttempts ?? 0), 0);
  return { ...total, courses, archived };
}
