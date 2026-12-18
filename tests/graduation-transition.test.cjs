const { test } = require('node:test');
const assert = require('node:assert/strict');
const { calculateReviewInterval: review, adaptiveTransitionProgress: progress } = require('../src/lib/reviewAlgorithms.ts');
const { mockPassage, simulate } = require('../src/lib/reviewSimulator.ts');
const { definitions } = require('../scripts/evaluate-graduation-candidates.cjs');
const { production } = require('../scripts/verify-graduation-transition.cjs');
const baseline = require('../scripts/lib/load-scheduler-baseline.cjs').loadBaselineScheduler();
const settings={algorithm:'adaptive'}, zone='America/Los_Angeles';
const apply=(item,rating='easy',date=item.nextReview)=>review(item,rating,settings,zone,date);
function graduate(rating='easy') {let item=mockPassage('2026-01-01',true);for(let i=0;i<5;i++) item=apply(item,rating);return item;}
const yearlyBurden = {easy:18, medium:24, mixed:37, deepRecovery:25, earlyFailure:23,
 immediateLapse:26, laterLapse:25, overdue:17, sameDay:100};
for(const name of Object.keys(definitions)) test(`paced transition and yearly workload: ${name}`,()=>{
 const actual=production(name);
 assert.equal(actual.burden[365], yearlyBurden[name]);
 for (const [index, row] of actual.rows.entries()) {
  assert(row.interval >= 1 && row.interval <= 30);
  if(row.rating === 'hard') assert.equal(row.interval,1);
  if(index && !actual.rows[index-1].beginner) {
   const factor = row.rating === 'easy' ? 2 : 1.5;
   assert(row.interval <= Math.round(actual.rows[index-1].interval * factor));
  }
 }
});
test('transition keeps FSRS memory, differentiates ratings, and resets on failure',()=>{
 const item=graduate();assert.equal(progress(item),0);
 for(const rating of ['easy','medium','hard']) {
  const actual=apply(item,rating), model=baseline(item,rating,settings,zone,item.nextReview);
  assert.equal(actual.stability,model.stability);assert.equal(actual.difficulty,model.difficulty);
  assert.equal(actual.interval,{easy:10,medium:8,hard:1}[rating]);
 }
 assert.equal(apply(item,'hard').isBeginner,true);
});
test('same-day transition spam cannot change future growth, memory or phase',()=>{
 let control=graduate(), spam=control;
 for(let i=0;i<100;i++) spam=apply(spam,'easy',control.lastReviewed);
 assert.equal(progress(spam),progress(control));
 for(let i=0;i<10;i++) {
  for(const key of ['interval','nextReview','stability','difficulty','isBeginner']) assert.equal(spam[key],control[key],key);
  assert.equal(progress(spam),progress(control));
  control=apply(control);spam=apply(spam);
 }
});
test('early reviews do not advance transition or postpone existing due date',()=>{
 const item=graduate(); const early=apply(item,'easy','2026-01-08');
 assert.equal(progress(early),0); assert.equal(early.interval,item.interval);assert.equal(early.nextReview,item.nextReview);
});
test('mature legacy records use paced dates and retain FSRS state; transition persists through JSON',()=>{
 const item=graduate();assert.deepEqual(apply(JSON.parse(JSON.stringify(item))),apply(item));
 const mature={...item,beginnerStartedAtReview:undefined};
 for(const rating of ['easy','medium','hard']) {
  const updated = apply(mature,rating), model = baseline(mature,rating,settings,zone,mature.nextReview);
  assert.equal(updated.stability,model.stability);
  assert.equal(updated.difficulty,model.difficulty);
  assert.equal(updated.interval,{easy:10,medium:8,hard:1}[rating]);
 }
 for(const offset of [undefined,NaN,Infinity,-1,1000,1.5]) {
  const legacy={...mature,beginnerStartedAtReview:offset};assert.equal(progress(apply(legacy)),undefined);
 }
});
test('transition releases at the pace limit and mature lapses return tomorrow',()=>{
 for(const rating of ['easy','medium']) {
  let item=graduate(rating), n=0;
  while(progress(item)!==undefined && n++<20) item=apply(item,rating);
  assert(n<20);assert.equal(item.interval,rating==='easy'?30:20);
  assert.equal(apply(item,'hard').stability,baseline(item,'hard',settings,zone,item.nextReview).stability);
  assert.equal(apply(item,'hard').interval,1);
  assert.equal(apply(item,'hard').isBeginner,false);
 }
});
test('switching away clears bridge and simulator replays production exactly',()=>{
 const item=graduate();
 for(const algorithm of ['classic','hifz']) assert.equal(review(item,'easy',{algorithm},zone,item.nextReview).beginnerStartedAtReview,undefined);
 let current=mockPassage('2026-01-01',true); const events=[];
 for(let i=0;i<12;i++){events.push({date:current.nextReview,rating:i===7?'hard':'easy'});current=apply(current,events.at(-1).rating);}
 assert.deepEqual(simulate('adaptive','2026-01-01',true,events,zone).at(-1).after,current);
});
test('shared-date before/after comparison preserves FSRS memory for successful reviews',()=>{
 let old=mockPassage('2026-01-01',true), current=old;
 for(const [i,date] of ['2026-01-01','2026-01-02','2026-01-03','2026-01-05','2026-01-08','2026-01-13','2026-01-23','2026-02-17'].entries()) {
  const rating=i%3===0?'medium':'easy';
  old=baseline(old,rating,settings,zone,date);current=apply(current,rating,date);
  assert.equal(current.stability,old.stability);assert.equal(current.difficulty,old.difficulty);
  assert(current.interval<=old.interval);
 }
});
