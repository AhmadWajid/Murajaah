const {test} = require('node:test');
const assert = require('node:assert/strict');
const {Settings} = require('luxon');
const {
 calculateReviewInterval: review, earlierReview, previewIntervals, getReviewSettings,
 DEFAULT_SETTINGS, REVIEW_PACES,
} = require('../src/lib/reviewAlgorithms.ts');
const {createMemorizationItem, getDueItems, getUpcomingReviews, updateIndividualAyahRating} = require('../src/lib/spacedRepetition.ts');
const {mockPassage, ALGORITHMS, reviewBurden} = require('../src/lib/reviewSimulator.ts');
const zone = 'America/Los_Angeles';
const today = '2026-03-07';
const adaptive = {algorithm:'adaptive'};
const fresh = mockPassage(today,false);
const mature = {...fresh, reviewCount:10, lastReviewed:'2026-02-05', interval:30, stability:75, difficulty:3};
const step = (item, rating, settings=adaptive, date=item.nextReview, items=[]) =>
 review(item,rating,settings,zone,date,items);
const scheduled = (id, nextReview, ayahEnd) => ({...fresh,id,nextReview,ayahEnd});

test('actual Add review choices have different first gaps, regardless of age estimates', async () => {
 for (const [age, gaps] of [[0,[1,1,1]], [14,[2,1,1]], [90,[3,2,1]]]) {
  const item = await createMemorizationItem(1,1,7,undefined,zone,age);
  assert.equal(item.isBeginner, age===0);
  assert.deepEqual(['easy','medium','hard'].map(r=>step(item,r).interval),gaps);
 }
});

test('two Easy ratings eight days apart cannot produce the old 66-day jump',()=>{
 const first = step({...fresh,memorizationAge:90},'easy');
 const second = step(first,'easy',adaptive,'2026-03-15');
 assert.equal(first.interval,3);
 assert.equal(second.interval,6);
 assert.equal(second.nextReview,'2026-03-21');
 assert(Math.abs(second.stability-65.62422616189995)<1e-8);
});

for (const algorithm of ALGORITHMS) {
 test(algorithm+' respects all pace limits, including old, late and lapsed passages',()=>{
  for (const [pace,{maxDays}] of Object.entries(REVIEW_PACES)) {
   const settings={algorithm,pace};
   let item={...mature,interval:365,stability:1200};
   for (let i=0;i<15;i++) {
    item=step(item,'easy',settings);
    assert.equal(item.interval,maxDays);
   }
   const lapse=step(item,'hard',settings);
   assert.equal(lapse.interval,1);
   const retry=step(lapse,'hard',settings,lapse.lastReviewed);
   for (const key of ['nextReview','easeFactor','stability','difficulty']) assert.equal(retry[key],lapse[key]);
   assert(step(retry,'easy',settings).interval<=3);
  }
 });
 test(algorithm+' early practice leaves the next real test and its outcome unchanged',()=>{
  for (const initial of [mature, {...mockPassage(today,true),reviewCount:4,interval:3,lastReviewed:'2026-03-04'}]) {
   let item=initial;
   for (let i=0;i<20;i++) item=step(item,i%2?'easy':'medium',{algorithm},'2026-03-06');
   assert.equal(item.lastReviewed, initial.lastReviewed);
   assert.equal(item.nextReview,initial.nextReview);
   const control=step(initial,'medium',{algorithm}), result=step(item,'medium',{algorithm});
   for (const key of ['nextReview','interval','stability','difficulty','easeFactor','isBeginner']) assert.equal(result[key],control[key]);
   assert.equal(step(item,'hard',{algorithm},'2026-03-06').nextReview,today);
  }
 });
}

test('old 40-day gaps can be shortened from the last test without rewriting history',()=>{
 const old={...mature,interval:40,lastReviewed:'2026-12-17',nextReview:'2027-01-26'};
 const result=earlierReview(old,adaptive,'2026-12-17',zone);
 assert.deepEqual(result,{...old,interval:30,nextReview:'2027-01-16'});
 assert.equal(earlierReview(old,adaptive,'2027-01-20',zone).nextReview,'2027-01-20');
 assert.equal(earlierReview(result,adaptive,'2026-12-17',zone),undefined);
 assert.equal(step(old,'easy',adaptive,old.lastReviewed).nextReview,result.nextReview);
 assert.equal(old.nextReview,'2027-01-26');
});

test('busy dates use ayah load, ignore self, stay within three days and never delay a review',()=>{
 const rate=(items, dailyAyahs=30) => step(mature,'easy',{...adaptive,dailyAyahs},today,items);
 const packed=[scheduled('a','2026-04-06',24),scheduled('b','2026-04-05',30),scheduled('c','2026-04-04',15)];
 assert.equal(rate(packed).interval,28);
 assert.equal(rate(packed,31).interval,30);
 assert.equal(rate([{...mature,nextReview:'2026-04-06',ayahEnd:60}]).interval,30);
 assert.equal(rate([...packed,scheduled('d','2026-04-04',12),scheduled('e','2026-04-03',23)]).interval,27);
 assert.equal(step(mature,'hard',adaptive,today,[scheduled('f','2026-03-08',60)]).interval,1);
 const ladder={...mature, interval:7};
 assert.equal(step(ladder,'easy',{algorithm:'hifz'},today,[scheduled('g','2026-03-21',60)]).interval,14);
});

test('same-day queue distributes long passages and retains every urgent review',()=>{
 const items=Array.from({length:8},(_,i)=>({...mature,id:String(i),ayahEnd:15}));
 const scheduledItems=[];
 for (const item of items) scheduledItems.push(step(item,'easy',adaptive,today,scheduledItems));
 assert.deepEqual(scheduledItems.map(x=>x.interval), [30,30,29,29,28,28,27,27]);
 const now=Settings.now;
 Settings.now=()=>Date.parse(today+'T18:00:00Z');
 try {
  const due=items.concat(scheduledItems);
  assert.equal(getDueItems(due,zone).length,8);
  assert.equal(getUpcomingReviews(due,30,zone).length,8);
  assert.equal(previewIntervals(mature,adaptive,zone,scheduledItems.slice(0,2)).easy,29);
  const verse={...mature,ayahEnd:1};
  const updated=updateIndividualAyahRating(verse,1,'easy',zone,scheduledItems.slice(0,2)).updatedItem;
  assert.equal(updated.interval,29);
  const early={...mature,lastReviewed:'2026-03-01',interval:10,nextReview:'2026-03-11'};
  assert.deepEqual(previewIntervals(early,adaptive,zone),{easy:4,medium:4,hard:1});
 } finally {Settings.now=now;}
});

test('old and malformed local preferences fall back safely',()=>{
 global.window={};
 try {
  for (const [raw,expected] of [
   ['{"algorithm":"classic"}',{...DEFAULT_SETTINGS,algorithm:'classic'}],
   ['{"algorithm":["hifz"],"pace":"bad","dailyAyahs":0}',DEFAULT_SETTINGS],
   ['{"algorithm":"adaptive","pace":"frequent","dailyAyahs":60}',{algorithm:'adaptive',pace:'frequent',dailyAyahs:60}],
  ]) {
   global.localStorage={getItem:()=>raw};
   assert.deepEqual(getReviewSettings(),expected);
  }
 } finally {delete global.localStorage;delete global.window;}
});

test('more frequent paces increase simulated workload for a fluent passage',()=>{
 const counts=Object.keys(REVIEW_PACES).map(pace=>reviewBurden('adaptive',today,true,['easy'],365,zone,{pace}));
 assert(counts[0]<counts[1] && counts[1]<counts[2]);
});

test('daily progress counts one passage once and rolls over in the selected zone',()=>{
 const {dailyWorkload}=require('../src/lib/spacedRepetition.ts');
 const due=scheduled('a',today,25);
 let done=step(fresh,'medium');
 for(let i=0;i<50;i++) done=step(done,'easy',adaptive,today);
 assert.deepEqual(dailyWorkload([done,due],today,[due]),{completed:7,remaining:25});
 assert.deepEqual(dailyWorkload([done,due],'2026-03-08',[done,due]),{completed:0,remaining:32});
});
