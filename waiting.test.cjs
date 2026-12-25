// Independent input: press-release facts, ordered by observation, not panel.js.
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const {plan,evaluate}=require('./lab/wait.js');
const rows=runInNewContext(readFileSync(__dirname+'/lab/panel.js','utf8')+';payroll');
const press=new Map();
for(const line of readFileSync(__dirname+'/examples/press-releases.csv','utf8').trim().split('\n').slice(1)){
  const [day,,month,value]=line.split(',');
  if(!press.has(month)) press.set(month,[]);
  press.get(month).push({day,jobs:Number(value)});
}
const settings=[0,5,10,25];
const trial=evaluate(rows,100000,5);
assert.equal(trial.cases.length,84);
assert.deepEqual(trial.scores.map(r=>[r.waits,r.errors,r.loss]),[[0,2,2],[84,2,6.2],[5,3,3.25]]);
const july=trial.cases.find(item=>item.month==='2024-07');
assert.deepEqual(july.policy,{day:'2024-08-02',sample:112,last:'2024-07-05',first:114000,help:25,harm:6,wait:true});
assert.deepEqual([july.now,july.later,july.target],[true,false,true]);
assert.equal(evaluate(rows,100000,25).cases.find(x=>x.month==='2024-07').policy.wait,false);
assert.equal(plan([],july.policy.day,114000,100000,0).wait,false);
assert.throws(()=>plan(rows,july.policy.day,114000,100000,-1));
assert.throws(()=>plan(rows,july.policy.day,114000,100000,0.1));

// A candidate's own revisions, the entire same-day batch, and every future
// estimate are inaccessible when deciding whether to defer.
for(const {month,policy} of trial.cases) {
  const restricted=rows.map(row=>({...row,values:new Proxy(row.values,{get(values,index){
    if(!row.dates.length||row.dates[index]>=policy.day) throw Error('Future input for '+month);
    return values[index];
  }})}));
  assert.deepEqual(plan(restricted,policy.day,policy.first,100000,5),policy);
  const changed=rows.map(r=>({...r,values:r.values.map((x,i)=>r.dates[i]>=policy.day?x+5000000:x)}));
  assert.deepEqual(plan(changed,policy.day,policy.first,100000,5),policy);
}
for(const day of ['2018-01-01','2024-09-06','2024-10-04','2025-03-07']){
  const restricted=rows.map(row=>({...row,values:new Proxy(row.values,{get(values,index){
    if(row.dates[index]>day) throw Error('Future scoring input');
    return values[index];
  }})}));
  for(const removed of [[2],['ces'],['2024-09-06'],[]]){
    const {cases,pending,future,withdrawn}=evaluate(restricted,100000,5,removed,day);
    assert.equal(cases.length+pending+future+withdrawn,84);
    if(removed.includes(2)||removed.includes('ces')) assert.equal(cases.length,0);
    for(const {month} of cases) assert.ok(press.get(month)[2].day<=day);
  }
}

// Equivalent calculation in margin space, counting errors separately for
// each possible delay rather than counting favorable transitions.
for(const threshold of [0,89000,100000,114000,250000]){
  for(const cost of settings){
    const {cases,scores}=evaluate(rows,threshold,cost);
    const losses=[0,0,0];
    for(const item of cases){
      const [first,next,target]=press.get(item.month);
      const margin=threshold-first.jobs;
      let total=0,now=0,later=0;
      for(const [x,y,z] of press.values()){
        if(z.day>=first.day)continue;
        total++;
        now+=Number((0>margin)!==(z.jobs-x.jobs>margin));
        later+=Number((y.jobs-x.jobs>margin)!==(z.jobs-x.jobs>margin));
      }
      const wait=total>=24 && now*100>later*100+total*cost;
      assert.equal(item.policy.wait,wait);
      for(const [i,delay] of [false,true,wait].entries()){
        const jobs=(delay?next:first).jobs;
        losses[i]+=Number((jobs>threshold)!==(target.jobs>threshold))*100+Number(delay)*cost;
      }
    }
    assert.deepEqual(scores.map(s=>s.loss),losses.map(n=>n/100));
  }
}
console.log('84 protected wait decisions and 20 independent policy runs passed');
