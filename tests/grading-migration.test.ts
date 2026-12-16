import test from 'node:test';
import assert from 'node:assert/strict';
import { informaticsTask } from '../src/informatics/courses.ts';
import { emptyInformatics, reduceInformatics, parseInformatics, informaticsTotals, informaticsPending } from '../src/informatics/state.ts';
import { emptyScience, reduceScience, parseScience, scienceTotals, sciencePending } from '../src/science/state.ts';
import { createInformaticsWriter, loadInformatics } from '../src/informatics/storage.ts';

const stat = { attempts: 4, correct: 2, independent: 1, assisted: 1, dueAt: 321, streak: 1 };
const submitted = (input:string) => ({input, submitted:true, correct:false, matched:0, hint:0});
function oldRound(n:2|15) {
  const state = reduceInformatics(emptyInformatics(), {type:'start', course:`informatics-ege-${n}`, group:1, random:()=>0.4});
  delete state.gradingRevision;
  state.active!.phase = 'practice';
  return state;
}
test('Only obsolete EGE counters leave the queue, not OGE or adjacent numbers', () => {
  const old = ['informatics-ege-2-v1-g1-1','informatics-ege-15-v1-g10-20'];
  const keep = ['informatics2-v1-g1-1','informatics-ege-16-v1-g1-1'];
  const state = parseInformatics({ version:1, stats:Object.fromEntries([...old,...keep].map(id=>[id,stat])) });
  assert.deepEqual(Object.keys(state.previousStats!),old);
  assert.deepEqual(informaticsPending(state).map(([id])=>id),keep);
  assert.equal(informaticsTotals(state).attempts,8);
  assert.deepEqual(parseInformatics(JSON.parse(JSON.stringify(state))),state);
  assert.throws(()=>parseInformatics({...state,gradingRevision:77}));
});
test('Correct EGE 15 answers are regraded once. False positives can be retried without penalty', async () => {
  const state=oldRound(15), a=state.active!, [one,two,three]=a.order;
  a.position=2;
  for (const id of [one,two,three]) state.stats[id]=stat;
  a.work[one]=submitted(informaticsTask(one)!.answer);
  a.work[two]={...submitted('0'),correct:true,matched:1};
  a.work[three]={...submitted(informaticsTask(three)!.answer),hint:1};
  const fixed=parseInformatics(state);
  assert.equal(fixed.active!.position,1);
  assert.ok(fixed.active!.work[one].correct);
  assert.equal(fixed.active!.work[two].input,'0');
  assert.equal(fixed.active!.work[two].submitted,false);
  assert.deepEqual(informaticsPending(fixed).map(([id])=>id),[three]);
  assert.equal(informaticsTotals(fixed).independent,1);
  assert.equal(informaticsTotals(fixed).correct,2);
  assert.equal(fixed.previousStats![one].attempts,4);
  const action={session:a.id,task:two};
  const next=reduceInformatics(reduceInformatics(fixed,{type:'input',...action,value:informaticsTask(two)!.answer}),{type:'submit',...action});
  assert.equal(informaticsTotals(next).correct,3);
  let row='';
  const adapter={getItem:async()=>row,setItem:async(_k:string,v:string)=>{row=v;}};
  await createInformaticsWriter(adapter)(next);
  assert.deepEqual(await loadInformatics(adapter),next);
});
test('Old EGE 2 final round reopens with the same IDs and input, new attempts survive reload', () => {
  const previous=oldRound(2), a=previous.active!;
  a.phase='result'; a.position=10;
  for (const id of a.order) {a.work[id]=submitted(informaticsTask(id)!.answer); previous.stats[id]=stat;}
  const state=parseInformatics(previous), id=a.order[0];
  assert.equal(state.active!.phase,'practice');
  assert.equal(state.active!.position,0);
  assert.equal(state.active!.work[id].input,a.work[id].input);
  assert.equal(informaticsTotals(state).attempts,0);
  const next=reduceInformatics(state,{type:'submit',session:a.id,task:id});
  assert.equal(informaticsTotals(next).correct,1);
  assert.deepEqual(parseInformatics(next),next);
  const fresh=reduceInformatics(emptyInformatics(),{type:'start',course:'informatics-ege-2',group:3});
  assert.deepEqual(parseInformatics(fresh),fresh);
});
test('Physics migration preserves drafts and unaffected rubrics. Only stale criteria are cleared', () => {
  const state=reduceScience(emptyScience(),{type:'start',course:'physics-ege-21',group:2});
  delete state.gradingRevision;
  const a=state.active!, id=a.order[0];
  a.phase='practice'; a.position=1;
  a.work[id]={ ...submitted(''), draft:'q = CU', opened:true, criteria:[true,false,true], score:2 };
  const rubric={attempts:0,correct:0,independent:0,assisted:0,dueAt:32,streak:0,selfAttempts:1,selfPoints:2,selfMax:3,selfFull:0};
  state.stats[id]=rubric;
  state.stats['physics-ege-21-v1-g1-1']=rubric;
  state.stats['physics-ege-4-v1-g10-1']=stat;
  state.stats['physics-ege-4-v1-g2-1']=stat;
  const next=parseScience(state);
  assert.deepEqual(next.previousStats,{[id]:rubric,'physics-ege-4-v1-g10-1':stat});
  assert.equal(next.active!.position,0);
  assert.equal(next.active!.work[id].draft,'q = CU');
  assert.deepEqual(next.active!.work[id].criteria,[false,false,false]);
  assert.equal(next.active!.work[id].submitted,false);
  assert.equal(scienceTotals(next).selfAttempts,1);
  assert.equal(sciencePending(next).length,2);
  assert.deepEqual(parseScience(next),next);
});

test('The summary separates self assessment, future reviews, archived results and current attempts', async () => {
  const {subjectSummary} = await import('../src/training/summary.ts');
  const current = parseScience({version:1, stats:{
    'physics-ege-4-v1-g5-1':stat,
    'physics-ege-4-v1-g1-1':stat,
    'physics-ege-4-v1-g1-2':{...stat,dueAt:1001},
    'physics-ege-21-v1-g1-1':{...stat,selfAttempts:2,selfPoints:5,selfFull:1},
  }});
  const summary=subjectSummary('physics',current,1000);
  assert.equal(summary.archived,4);
  assert.equal(summary.attempts,8);
  assert.equal(summary.independent,2);
  assert.equal(summary.selfAttempts,2);
  assert.equal(summary.selfPoints,5);
  assert.equal(summary.selfMax,6);
  assert.equal(summary.due,2);
  assert.equal(summary.next,1001);
  assert.equal(summary.courses.length,2);
  assert.equal(subjectSummary('physics',current,1001).due,3);
  assert.equal(subjectSummary('informatics',current,1001).courses.length,0);
});
