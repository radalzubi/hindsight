// One loss unit per disagreement with the third estimate. A delay costs an
// additional fraction of a unit. No claim about profits or hiring outcomes.
const Waiting = (() => {
  const replay=typeof module==='undefined'?Replay:require('./replay.js');

  // Translate each completed pair of revisions to today's first estimate.
  // This preserves the dependence between the two corrections. The historical
  // sample ends strictly before the publication that triggered the decision.
  function plan(rows,day,first,threshold,cost,removed=[]) {
    replay.byDate(day);
    if(!Number.isSafeInteger(first)||!Number.isSafeInteger(threshold)||
       !Number.isInteger(cost)||cost<0||cost>100) throw Error('Invalid policy inputs');
    let sample=0,help=0,harm=0,last=null;
    const initial=first>threshold;
    for(const row of rows) {
      if(!row.dates.length||row.dates[2]>=day) continue;
      const past=replay.admit(row,{slot:3},removed);
      if(past.length!==3) continue;
      const [a,b,c]=past.map(r=>r.jobs);
      const revised=first+(b-a)>threshold;
      const third=first+(c-a)>threshold;
      if(initial!==third&&revised===third) help++;
      if(initial===third&&revised!==third) harm++;
      sample++;
      if(last===null||row.dates[2]>last) last=row.dates[2];
    }
    // Integer comparison, ties and insufficient evidence favor acting now.
    const wait=sample>=24 && (help-harm)*100>cost*sample;
    return Object.freeze({day,sample,last,first,help,harm,wait});
  }

  // The evaluation window is fixed. Missing editions exclude a test case for
  // all three policies. Never use the next issue to choose whether to wait.
  function evaluate(rows,threshold,cost,removed=[],through=null) {
    if(through!==null) replay.byDate(through);
    const cases=[];
    let future=0,pending=0,withdrawn=0;
    for(const row of rows) {
      if(row.month<'2018-01'||row.month>'2024-12') continue;
      if(through && row.dates[0]>through){future++;continue}
      if(through && row.dates[2]>through){pending++;continue}
      const first=replay.admit(row,{slot:1},removed)[0];
      if(!first){withdrawn++;continue}
      const policy=plan(rows,row.dates[0],first.jobs,threshold,cost,removed);
      const readings=replay.admit(row,{slot:3},removed);
      if(readings.length!==3){withdrawn++;continue}
      const [now,later,target]=readings.map(r=>r.jobs>threshold);
      cases.push({month:row.month,policy,now,later,target});
    }
    function score(label,delay){
      let waits=0,errors=0;
      for(const item of cases){
        const wait=delay(item);
        waits+=Number(wait);
        errors+=Number((wait?item.later:item.now)!==item.target);
      }
      return {label,waits,errors,loss:(errors*100+cost*waits)/100};
    }
    return {cases,future,pending,withdrawn,scores:[
      score('First report',()=>false),
      score('Second report',()=>true),
      score('Use past revisions',item=>item.policy.wait)
    ]};
  }
  return {plan,evaluate};
})();
if(typeof module!=='undefined') module.exports=Waiting;
