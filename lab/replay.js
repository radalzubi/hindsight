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
      if (withdrawn.includes(i+1)) continue;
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
  return {byDate,admit,decide,backtest};
})();
if (typeof module !== 'undefined') module.exports = Replay;
