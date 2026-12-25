const assert = require('node:assert/strict');
const {admit,decide,backtest,byDate,commit,paired} = require('./lab/replay.js');
const rows = require('node:vm').runInNewContext(
  require('node:fs').readFileSync(__dirname+'/lab/panel.js','utf8')+'\npayroll');
const at = (month) => rows.find(r=>r.month===month);
const aug = at('2024-08');
const score = (test,key) => test.filter(r=>r.outcome===key).length;
const start=performance.now();
const all=backtest(rows,100000);
assert.equal(all.length,550);
assert.equal(score(all,'down')+score(all,'up'),42);
assert.equal(score(all,'same'),508);
assert.equal(backtest(rows,100000,1,[],'2025-03-07').length,120);
assert.deepEqual(backtest(rows,100000),all);
assert.equal(score(backtest(rows,100000,1,['ces']),'abstain'),550);
assert.equal(score(backtest(rows,100000,1,[1]),'abstain'),550);
assert.equal(score(backtest(rows,100000,1,[3]),'pending'),550);
assert.equal(score(backtest(rows,100000,3),'same'),550);
assert.equal(score(backtest([aug],100000,1,[],'2024-10-31'),'pending'),1);
assert.equal(score(backtest([aug],100000,1,[],'2024-11-01'),'down'),1);
assert.equal(decide(admit(aug,{slot:2},[2]),142000).expand,false);
assert.equal(decide(admit(aug,{slot:3},[3]),100000).jobs,159000);
assert.equal(decide(admit(aug,{slot:0}),0),null);
assert.equal(decide(admit(at('2017-09'),{slot:1}),0).expand,false);
assert.equal(decide(admit(at('2017-09'),{slot:3}),0).expand,true);
assert.throws(()=>admit(aug,{slot:4}));
assert.throws(()=>byDate('2024-02-31'));
assert.throws(()=>decide([],NaN));
assert.throws(()=>admit({...aug,values:[null]},{slot:1}));
let boundaries=0;
for(const row of rows){
  if(!row.dates.length) assert.deepEqual(admit(row,byDate('2025-03-07')),[]);
  for(let i=0;i<3;i++){
    const restricted = {...row,values:new Proxy(row.values,{get(values,key){
      if(+key>i) throw Error('Read beyond cutoff');
      return values[key];
    }})};
    const view = admit(restricted,{slot:i+1});
    assert.equal(view.length,i+1);
    assert.equal(decide(view,100000).jobs,row.values[i]);
    if(!row.dates.length) continue;
    const day=row.dates[i];
    const before=new Date(Date.parse(day)-86400000).toISOString().slice(0,10);
    assert.equal(admit(row,byDate(before)).length,i);
    assert.deepEqual(admit(restricted,byDate(day)),view);
    boundaries++;
  }
}
assert.equal(boundaries,360);
const levels=paired(rows,100000);
assert.equal(levels[1].first,42);
for(const {threshold,first,second,scored} of levels) {
  assert.equal(scored,550);
  assert.equal(first,550-score(backtest(rows,threshold,1),'same'));
  assert.equal(second,550-score(backtest(rows,threshold,2),'same'));
}
assert.equal(paired(rows,100000,['ces'])[1].scored,0);
assert.equal(paired(rows,100000,[2])[1].scored,0);
assert.equal(paired(rows,100000,[],'2024-09-06')[1].scored,114);
assert.equal(score(backtest(rows,100000,1,['2024-11-01']),'pending'),1);
assert.equal(score(backtest(rows,100000,1,['2024-11-01']),'abstain'),1);
assert.equal(admit(at('2024-09'),{slot:2},['2024-11-01']).length,1);
assert.throws(()=>commit(aug,100000,3,'hold'));
assert.throws(()=>commit(aug,100000,1,'maybe'));
for(const row of rows) {
  for(const edition of [1,2]) {
    const mutated={...row,values:row.values.map((value,i)=>i>=edition?999999999-value:value)};
    const record=commit(row,100000,edition,'hold');
    assert.ok(Object.isFrozen(record));
    assert.deepEqual(commit(mutated,100000,edition,'hold'),record);
    const run=r=>backtest([r],100000,edition)[0];
    assert.deepEqual(run(row).call,run(mutated).call);
    if(row.dates.length){
      const asOf=r=>backtest([r],100000,edition,[],row.dates[edition-1]);
      assert.deepEqual(asOf(row),asOf(mutated));
    }
  }
}
console.table(levels.map(({threshold,first,second,scored,net})=>({threshold,first,second,scored,net})));
const runs=100;
const bench=performance.now();
for(let i=0;i<runs;i++) backtest(rows,100000);
console.log({observations:rows.length, boundaries, up:score(all,'up'), down:score(all,'down'),
  runs, meanMs:(performance.now()-bench)/runs, totalMs:performance.now()-start});

const {boundary}=require('./lab/replay.js')
assert.equal(boundary(null),null)
for(const row of rows) for(const slot of [1,2,3]){
  const seen=admit(row,{slot})
  const call=decide(seen,100000)
  if(!call) continue
  const cut=boundary(call)
  assert.notEqual(decide(seen,cut).expand,call.expand)
  assert.equal(decide(seen,cut+(call.expand?-1000:1000)).expand,call.expand)
}

// Guard the entire chart frame, including neighboring months and scale inputs.
const {vintage}=require('./lab/replay.js');
const chart=(day,removed=[])=>vintage(rows,'2024-08',byDate(day),removed);
const monthJobs=frame=>frame.map(r=>r.readings.at(-1)?.jobs);
assert.deepEqual(monthJobs(chart('2024-09-06')),
  [310000,108000,216000,118000,89000,142000,undefined,undefined]);
assert.deepEqual(monthJobs(chart('2024-10-04')),
  [310000,108000,216000,118000,144000,159000,254000,undefined]);
assert.deepEqual(monthJobs(chart('2024-11-01')),
  [310000,108000,216000,118000,144000,78000,223000,12000]);
assert.deepEqual(chart('2024-11-01',['2024-11-01']),chart('2024-10-04'));
assert.equal(chart('2024-11-01')[5].revision,-64000);
assert.equal(chart('2024-11-01',[1])[5].revision,null);
assert.ok(chart('2024-11-01',['ces']).every(r=>!r.readings.length));
assert.throws(()=>vintage(rows,'2024-08',{slot:1}));
assert.throws(()=>vintage(rows,'2002-01',byDate('2024-09-06')));
const gap=vintage(rows,'2003-06',{slot:2});
assert.deepEqual(gap.filter(r=>r.missing).map(r=>r.month),['2003-03','2003-04']);
assert.ok(gap.every(row=>row.readings.every(r=>r.day===null&&r.edition<=2)));
assert.equal(vintage(rows,'1979-01',{slot:1}).length,1);
const dated=rows.filter(row=>row.dates.length);
let frames=0;
for(const row of dated){
  for(const release of row.dates){
    const prior=new Date(Date.parse(release)-86400000).toISOString().slice(0,10);
    for(const day of [prior,release]){
      const guard=dated.map(r=>({...r,values:new Proxy(r.values,{get(values,key){
        if(r.dates[key]>day) throw Error('Chart accessed future estimate');
        return values[key];
      }})}));
      const before=vintage(guard,row.month,byDate(day));
      assert.equal(before.length,8);
      for(const item of before){
        const raw=at(item.month);
        const eligible=raw.dates.filter(d=>d<=day).length;
        assert.equal(item.readings.length,eligible);
        assert.equal(item.readings.at(-1)?.jobs,raw.values[eligible-1]);
      }
      frames++;
    }
  }
}
assert.equal(frames,720);


// July 2024 changed sides twice. An R1-versus-R3 ledger alone misses it.
const {partition,lock}=require('./lab/replay.js');
const july=at('2024-07');
assert.equal(july.dates.join(','),'2024-08-02,2024-09-06,2024-10-04');
assert.equal(july.values.join(','),'114000,89000,144000');
const firstLock=lock([],july,100000,'expand');
const bothLocks=lock(firstLock,july,100000,'hold');
assert.equal(firstLock.length,1);
assert.equal(firstLock[0],bothLocks[0]);
assert.ok(Object.isFrozen(bothLocks)&&bothLocks.every(Object.isFrozen));
assert.deepEqual(bothLocks.map(v=>v.policy),['expand','hold']);
assert.equal(decide(admit(july,{slot:3}),100000).expand,true);
assert.throws(()=>lock(bothLocks,july,100000,'expand'));
assert.throws(()=>lock(firstLock,aug,100000,'hold'));
assert.throws(()=>lock(firstLock,july,110000,'hold'));
assert.equal(lock(firstLock,july,100000,'expand')[1].vote,'expand');
const four=partition(rows,100000);
assert.deepEqual(Object.values(four.groups).map(g=>g.length),[496,25,12,17]);
assert.equal(four.net,13);
assert.ok(four.groups.hurt.includes('2024-07'));
assert.ok(four.groups.neither.includes('2024-08'));
assert.ok(four.groups.helped.includes('2021-01'));
assert.ok(four.groups.both.includes('2024-12'));
for(const day of [null,'2015-01-01','2024-08-02','2024-09-06','2024-10-04','2025-03-07']){
  for(const removed of [[],[1],[2],[3],['ces'],['2024-09-06']]){
    for(const threshold of [-100000,0,89000,100000,114000,144000,99999000]){
      const p=partition(rows,threshold,removed,day);
      const allMonths=Object.values(p.groups).flat();
      assert.equal(allMonths.length,p.scored);
      assert.equal(new Set(allMonths).size,p.scored);
      assert.equal(p.scored+p.pending+p.withdrawn+p.undated+p.future,550);
      assert.equal(p.net,p.groups.helped.length-p.groups.hurt.length);
      for(const [key,months] of Object.entries(p.groups)) for(const month of months){
        const row=at(month);
        if(day) assert.ok(row.dates.length&&row.dates[2]<=day);
        const [x,y,z]=row.values.map(n=>n>threshold);
        const expected=x===y?(y===z?'both':'neither'):x===z?'hurt':'helped';
        assert.equal(key,expected);
      }
    }
  }
}
assert.equal(partition(rows,100000,[],'2024-09-06').pending,2);
assert.equal(partition(rows,100000,['2024-09-06']).withdrawn,3);
for(const edition of [1,2]) {
  const guarded={...july,values:new Proxy(july.values,{get(target,key){
    if(Number(key)>=edition) throw Error('Future ballot read');
    return target[key];
  }})};
  assert.equal(lock(edition===1?[]:firstLock,guarded,100000,'hold').length,edition);
  assert.equal(partition([guarded],100000,[],july.dates[edition-1]).pending,1);
}

require('./reference.test.cjs');
require('./waiting.test.cjs');

// Worked example. A missing September publication cannot make October visible.
const absentSeptember={...july,values:new Proxy(july.values,{get(target,key){
  if(Number(key)>0) throw Error('Read a missing or future release');
  return target[key];
}})};
const snapshot=day=>decide(admit(absentSeptember,byDate(day),['2024-09-06']),100000);
assert.equal(snapshot('2024-08-01'),null);
assert.deepEqual(snapshot('2024-09-06'),{edition:1,jobs:114000,expand:true});
assert.equal(backtest([july],100000,1,['2024-10-04'],'2024-10-04')[0].outcome,'pending');
