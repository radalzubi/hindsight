// Differential check against the source CSV, independent of the generated panel,
// admission selector, and chart. Every failing scenario prints its replay inputs.
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {runInNewContext} = require('node:vm');
const {backtest,partition} = require('./lab/replay.js');
const panel = runInNewContext(readFileSync(__dirname+'/lab/panel.js','utf8')+'\npayroll');
const observations = readFileSync(__dirname+'/examples/bls-revisions.csv','utf8')
  .trim().split(/\r?\n/).slice(1).map(line=>{
    const [month,r1,r2,r3,...dates] = line.split(',');
    return {month, dates, jobs:[+r1,+r2,+r3]};
  });

// Work backwards from the requested edition. Never substitute for a missing R3.
// For a paired comparison count mismatches directly, then derive net change.
function reference({threshold,slot,withdrawn,through}) {
  const ledger=[];
  const groups={both:[],neither:[],helped:[],hurt:[]};
  let pending=0, excluded=0, undated=0, future=0, first=0, second=0, scored=0;
  for(const {month,dates,jobs} of observations) {
    if(through && !dates[0]) {undated++;continue}
    const available=through ? dates.filter(day=>day<=through).length : 3;
    if(!available) {future++;continue}
    const missing=index=>withdrawn.includes('ces') ||
      withdrawn.includes(index+1) || withdrawn.includes(dates[index]);
    const reading=index=>({edition:index+1,jobs:jobs[index],expand:jobs[index]>threshold});
    if(available>=slot) {
      let i=slot-1;
      while(i>=0 && missing(i)) i--;
      const call=i<0 ? null : reading(i);
      const comparison=available===3 && !missing(2) ? reading(2) : null;
      let outcome='same';
      if(!call) outcome='abstain';
      else if(!comparison) outcome='pending';
      else if(call.expand && !comparison.expand) outcome='down';
      else if(!call.expand && comparison.expand) outcome='up';
      ledger.push({month,call,comparison,outcome});
    }
    if(available<3) {pending++;continue}
    if([0,1,2].some(missing)) {excluded++;continue}
    // Truth table indexed by the three policy decisions, low to high edition.
    const bits=jobs.map(value=>Number(value>threshold)).join('');
    const key={'000':'both','001':'neither','010':'hurt','011':'helped',
               '100':'helped','101':'hurt','110':'neither','111':'both'}[bits];
    groups[key].push(month);
    first+=Number(bits[0]!==bits[2]);
    second+=Number(bits[1]!==bits[2]);
    scored++;
  }
  return {ledger,paired:{groups,threshold,scored,first,second,net:first-second,
    pending,withdrawn:excluded,future,undated}};
}

const seed=202407;
let state=seed;
function pick(items){
  state=(Math.imul(1664525,state)+1013904223)>>>0;
  return items[Math.floor(state*items.length/2**32)];
}
const dated=observations.filter(row=>row.dates[0]);
const cases=240;
for(let i=0;i<cases;i++){
  const row=pick(dated);
  const threshold=pick([0,100000,...row.jobs,pick(pick(observations).jobs)]);
  const slot=pick([1,2,3]);
  const through=pick([null,null,...row.dates,'2015-01-01','2025-03-07']);
  const issue=pick(row.dates);
  const withdrawn=pick([[],[],[1],[2],[3],['ces'],[issue],[issue,pick([1,2,3])],[1,2]]);
  const settings={threshold,slot,withdrawn,through};
  const expected=reference(settings);
  try {
    assert.deepEqual(backtest(panel,threshold,slot,withdrawn,through),expected.ledger);
    assert.deepEqual(partition(panel,threshold,withdrawn,through),expected.paired);
  } catch(error) {
    console.error({seed,i,...settings});
    throw error;
  }
}
console.log('CSV differential cases passed:',cases,'seed:',seed);
