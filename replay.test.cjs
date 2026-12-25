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
assert.equal(paired(rows,100000,[2])[1].second,42);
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
console.log(levels);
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
