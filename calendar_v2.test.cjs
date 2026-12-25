// Compare the optional history with the press CSV rather than the browser's date overlay.
const {readFileSync}=require('node:fs');
const assert=require('node:assert/strict');
const {runInNewContext}=require('node:vm');
const R=require('./lab/replay'), W=require('./lab/wait');
const dataset=(file,name)=>runInNewContext(readFileSync('lab/'+file+'.js','utf8')+';'+name);
const original=dataset('panel','payroll');
const overlay=dataset('extended','extension');
const all=original.map(r=>({...r,dates:overlay.months[r.month]||r.dates}));
const series=new Map();
for(const file of ['press-extension-v2','press-releases']){
  const lines=readFileSync('examples/'+file+'.csv','utf8').trim().split(/\r?\n/).slice(1);
  for(const line of lines) {
    const [day,id,month,value]=line.split(',');
    if(!series.has(month)) series.set(month,[]);
    series.get(month).push({day,id,jobs:Number(value)});
  }
}
const end='2025-03-07';
assert.equal(R.partition(original,100000,[],end).scored,120);
const scoring=R.partition(all,100000,[],end);
assert.deepEqual([scoring.scored,scoring.first,scoring.second],[180,8,8]);
let checked=0;
for(const row of all.filter(x=>x.month in overlay.months)){
  const records=series.get(row.month);
  for(const [i,{day}] of records.entries()){
    const before=new Date(Date.parse(day)-86400000).toISOString().slice(0,10);
    for(const at of [before,day]){
      const guarded={...row,values:new Proxy(row.values,{get(a,k){
        if(records[k].day>at) throw Error('Future estimate '+row.month);
        return a[k];
      }})};
      const actual=R.admit(guarded,R.byDate(at));
      assert.deepEqual(actual.map(x=>x.jobs),records.filter(r=>r.day<=at).map(r=>r.jobs));
    }
    assert.equal(R.admit(row,R.byDate(day),[day]).length,i);
    checked++;
  }
}
assert.equal(checked,180);
// Calculate the loss advantage directly by comparing each simulated pair
// with its own final call. Exclude the entire batch on the decision day.
for(const cost of [0,5,10,25]){
  const score=W.evaluate(all,100000,cost);
  assert.equal(score.cases.length,84);
  let waits=0, missed=0;
  for(const {month,policy} of score.cases) {
    const [a,b,c]=series.get(month);
    let sample=0, gain=0;
    for(const [x,y,z] of series.values()){
      if(z.day>=a.day) continue;
      const cut=100000-a.jobs+x.jobs;
      const observed=z.jobs>cut;
      gain+=Number((x.jobs>cut)!==observed)-Number((y.jobs>cut)!==observed);
      sample++;
    }
    const defer=sample>=24&&gain*100>cost*sample;
    assert.deepEqual([policy.sample,policy.wait],[sample,defer]);
    waits+=Number(defer);
    missed+=Number(((defer?b:a).jobs>100000)!==(c.jobs>100000));
  }
  assert.equal(score.scores[2].loss,(100*missed+waits*cost)/100);
}
assert.equal(W.evaluate(original,100000,5).scores[2].loss,3.25);
assert.equal(W.evaluate(all,100000,5).scores[2].loss,2.20);
console.log(checked+' new release boundaries and four press-only policy reconstructions passed');
