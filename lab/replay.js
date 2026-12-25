// Pure selectors. The decision rule receives only admitted releases.
const Replay = (() => {
  function byDate(day) {
    if (!/^\d{4}-\d\d-\d\d$/.test(day) || !Number.isFinite(Date.parse(day)) ||
        new Date(day).toISOString().slice(0,10) !== day) throw Error('Invalid knowledge date');
    return {day};
  }

  function admit(row, cutoff, withdrawn = []) {
    if (cutoff.day !== undefined) {
      byDate(cutoff.day);
      if (!row.dates.length) return [];
    } else if (![0,1,2,3].includes(cutoff.slot)) throw Error('Invalid vintage');
    if (withdrawn.includes('ces')) return [];
    const admitted = [];
    for (let i=0; i<3; i++) {
      if (cutoff.day !== undefined ? row.dates[i] > cutoff.day : i >= cutoff.slot) break;
      if (withdrawn.includes(i+1) || (row.dates.length && withdrawn.includes(row.dates[i]))) continue;
      const jobs = row.values[i];
      if (!Number.isSafeInteger(jobs)) throw Error('Invalid estimate');
      admitted.push({edition:i+1, jobs});
    }
    return admitted;
  }

  function decide(admitted, threshold) {
    if (!Number.isSafeInteger(threshold)) throw Error('Invalid threshold');
    if (!admitted.length) return null;
    const latest = admitted.at(-1);
    return {...latest, expand: latest.jobs > threshold};
  }

  // Each observation has a fixed decision vintage. Score *after* locking the call.
  function backtest(rows, threshold, slot=1, withdrawn=[], through=null) {
    if (![1,2,3].includes(slot)) throw Error('Invalid decision vintage');
    if (through !== null) byDate(through);
    const results = [];
    for (const row of rows) {
      if (through !== null && (!row.dates.length || row.dates[slot-1] > through)) continue;
      const call = decide(admit(row,{slot},withdrawn),threshold);
      const later = through === null || row.dates[2] <= through
        ? decide(admit(row,{slot:3},withdrawn),threshold) : null;
      // Do not silently substitute an earlier edition as the evaluation target.
      const comparison = later?.edition === 3 ? later : null;
      const outcome = !call ? 'abstain' : !comparison ? 'pending' :
        call.expand === comparison.expand ? 'same' : call.expand ? 'down' : 'up';
      results.push({month:row.month,call,comparison,outcome});
    }
    return results;
  }
  // No later estimates enter this frozen, primitive-only record.
  function commit(row,threshold,edition,vote) {
    if (![1,2].includes(edition) || !['expand','hold'].includes(vote)) throw Error('Invalid vote');
    const call=decide(admit(row,{slot:edition}),threshold);
    return Object.freeze({
      schema:'hindsight.vote.v1', month:row.month, edition, scheduled:row.dates[edition-1]||null,
      jobs:call.jobs, operator:'>', threshold, vote, policy:call.expand?'expand':'hold',
      source:'https://www.bls.gov/web/empsit/cesnaicsrev.htm',
      panelSha256:'da9e34ecc331fd8224599982c8ea998ff144e4a6685286bf5e054d555eb27fb5'
    });
  }

  // One immutable decision per release. No vote is copied into a later edition.
  function lock(priors,row,threshold,vote) {
    if(priors.length>1 || (priors.length===1 &&
      (priors[0].month!==row.month || priors[0].threshold!==threshold || priors[0].edition!==1)))
      throw Error('Round already complete or mismatched');
    return Object.freeze([...priors,commit(row,threshold,priors.length+1,vote)]);
  }

  // Compare the *actual* first and second readings with the third. A repeated
  // first value cannot stand in for a withdrawn second release here.
  function partition(rows,threshold,withdrawn=[],through=null) {
    if(!Number.isSafeInteger(threshold)) throw Error('Invalid threshold');
    if(through!==null) byDate(through);
    const groups={both:[],helped:[],hurt:[],neither:[]};
    let pending=0,withdrawnCount=0,undated=0,future=0;
    for(const row of rows) {
      if(through!==null) {
        if(!row.dates.length){undated++;continue}
        if(row.dates[0]>through){future++;continue}
        if(row.dates[2]>through){pending++;continue}
      }
      const visible=admit(row,{slot:3},withdrawn);
      if(visible.length!==3){withdrawnCount++;continue}
      const [initial,revised,third]=visible.map(r=>r.jobs>threshold);
      const initialMatches=initial===third;
      const revisedMatches=revised===third;
      // "Helped" and "hurt" refer only to agreement with R3.
      if(initialMatches && revisedMatches) groups.both.push(row.month);
      else if(initialMatches) groups.hurt.push(row.month);
      else if(revisedMatches) groups.helped.push(row.month);
      else groups.neither.push(row.month);
    }
    const scored=Object.values(groups).reduce((n,g)=>n+g.length,0);
    const first=groups.helped.length+groups.neither.length;
    const second=groups.hurt.length+groups.neither.length;
    return {threshold,groups,first,second,scored,net:first-second,pending,
      withdrawn:withdrawnCount,undated,future};
  }
  function paired(rows,threshold,withdrawn=[],through=null) {
    return [threshold-25000,threshold,threshold+25000].map(cut=>
      partition(rows,cut,withdrawn,through));
  }
  // Smallest movement on the input's 1,000-job grid that reverses the strict inequality.
  function boundary(call){
    if(!call) return null;
    const cut=Math.ceil(call.jobs/1000)*1000-(call.expand?0:1000);
    return Math.abs(cut)<=99999000 ? cut : null;
  }
  // Fixed observation positions prevent new publications shifting past months.
  // Use the same day's cutoff across dated rows. Never invent dates before 2015.
  function vintage(rows, month, cutoff, withdrawn=[]) {
    const anchor=rows.find(row=>row.month===month);
    if (!anchor || Boolean(anchor.dates.length)!==(cutoff.day!==undefined))
      throw Error('Observation and cutoff use different schedules');
    const dated=Boolean(anchor.dates.length);
    const monthly=rows.filter(row=>Boolean(row.dates.length)===dated);
    const serial=key=>Number(key.slice(0,4))*12+Number(key.slice(5))-1;
    const start=dated ? Math.max(serial(monthly[0].month),
      Math.min(serial(month)-5,serial(monthly.at(-1).month)-7)) :
      Math.max(serial(monthly[0].month),serial(month)-7);
    const frame=[];
    for(let t=start;t<start+8 && (dated || t<=serial(month));t++){
      const key=Math.floor(t/12)+'-'+String(t%12+1).padStart(2,'0');
      const row=monthly.find(r=>r.month===key);
      const readings=row ? admit(row,cutoff,withdrawn).map(r=>({
        ...r, day:row.dates[r.edition-1]||null
      })) : [];
      const first=readings.find(r=>r.edition===1);
      const latest=readings.at(-1);
      frame.push({month:key, readings, missing:!row,
        revision:first&&latest ? latest.jobs-first.jobs : null});
    }
    return frame;
  }
  return {boundary,byDate,admit,decide,backtest,commit,paired,vintage,partition,lock};
})();
if (typeof module !== 'undefined') module.exports = Replay;
