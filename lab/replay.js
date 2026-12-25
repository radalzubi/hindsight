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

  // Compare both decision times using only months with the same available target.
  function paired(rows, threshold, withdrawn=[], through=null) {
    if (through !== null) byDate(through);
    const levels=[threshold-25000, threshold, threshold+25000].map(cut=>({
      threshold:cut, scored:0, first:0, second:0
    }));
    for (const row of rows) {
      if (through!==null && (!row.dates.length || row.dates[2]>through)) continue;
      const first=admit(row,{slot:1},withdrawn).at(-1);
      const second=admit(row,{slot:2},withdrawn).at(-1);
      const target=admit(row,{slot:3},withdrawn).at(-1);
      if (!first || !second || target?.edition!==3) continue;
      for (const level of levels) {
        const result=target.jobs>level.threshold;
        level.scored++;
        level.first+=Number((first.jobs>level.threshold)!==result);
        level.second+=Number((second.jobs>level.threshold)!==result);
      }
    }
    return levels;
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
  return {boundary,byDate,admit,decide,backtest,commit,paired,vintage};
})();
if (typeof module !== 'undefined') module.exports = Replay;
