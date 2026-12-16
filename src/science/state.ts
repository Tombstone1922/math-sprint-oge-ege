import { PHYSICS_COURSE } from './bank.ts';
import { correctAnswer, physicsCorrect, physicsReady, validPhysicsInput, physicsCourse, physicsTask, taskCourse, type ScienceCourseId } from './courses.ts';
import { createTrainingEngine, type TrainingStat, type TrainingWork, type TrainingSession, type TrainingState, type TrainingAction } from '../training/engine.ts';
export type ScienceStat = TrainingStat;
export type ScienceWork = TrainingWork;
export type ScienceSession = TrainingSession<ScienceCourseId>;
export type ScienceState = TrainingState<ScienceCourseId>;
export type ScienceAction = TrainingAction<ScienceCourseId>;
const engine = createTrainingEngine({ defaultCourse: PHYSICS_COURSE, sessionPrefix: 'science',
 gradingChange: t => t.exam === 'ege' && (
   (t.number === 4 && t.group % 5 === 0) || (t.number === 21 && t.group % 5 !== 1)
 ) ? 'question' : undefined,
 course: physicsCourse, task: physicsTask, taskCourse, answer: correctAnswer, correct: physicsCorrect, ready: physicsReady, valid: validPhysicsInput });
export const emptyScience = engine.empty, emptyScienceWork = engine.emptyWork, practiceOptions = engine.options, reduceScience = engine.reduce, parseScience = engine.parse, sciencePending = engine.pending, scienceTotals = engine.totals;
