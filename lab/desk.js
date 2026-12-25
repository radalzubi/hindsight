'use strict';
const $ = id => document.getElementById(id);
const jobsFormat = new Intl.NumberFormat('en-US', {signDisplay:'exceptZero'});
const format = value => jobsFormat.format(value);
const action = call => call ? (call.expand ? 'Expand' : 'Hold') : 'Abstain';
const monthFormat=new Intl.DateTimeFormat('en-US',{month:'short',year:'numeric',timeZone:'UTC'});
const stamp = month => monthFormat.format(new Date(month+'-01'));
const boxes = [...document.querySelectorAll('input[type=checkbox]')];
const names = ['First','Second','Third'];
const symbols = {up:'↑',down:'↓',same:'·',abstain:'×',pending:'?'};
const describe = call => call ? 'R'+call.edition+' · '+format(call.jobs)+' · '+action(call) : '—';
function element(tag, content) {
  const node=document.createElement(tag);
  node.textContent=content;
  return node;
}
for (const row of [...payroll].reverse()) $('month').add(new Option(stamp(row.month),row.month));
const publications=[...new Set(payroll.flatMap(r=>r.dates))].sort();
$('issue').add(new Option('None',''));
for(const day of publications) $('issue').add(new Option(day,day));
let selected, slot, vote, results=[], blind=true;
function mode() {
  $('ballot').hidden=!blind;
  $('saved').hidden=blind;
  $('download').hidden=!vote;
  $('record').textContent=vote?'Locked · '+stamp(vote.month)+' · R'+vote.edition+
    ' · '+format(vote.jobs)+' jobs · above '+vote.threshold.toLocaleString('en-US')+' · you chose '+vote.vote:
    'Exploration · no locked vote';
  $('explore').hidden=!blind;
  $('blindDate').hidden=!blind;
  $('dates').hidden=blind;
}
function clearEvidence(){
  boxes.forEach(box=>box.checked=false);
  $('issue').value='';
}
function start(month) {
  blind=true;
  vote=null;
  clearEvidence();
  $('scope').value='dated';
  $('ballotSlot').options[0].disabled=false;
  $('slot').value=$('ballotSlot').value='1';
  $('ledger').open=false;
  $('rows').replaceChildren();
  mode();
  choose(month);
}
function reveal(key) {
  if(!validate()) return;
  // Capture the ballot before rendering any later comparisons.
  if(key) vote=Replay.commit(selected,$('threshold').valueAsNumber,slot,key);
  blind=false;
  mode();
  $('slot').value=String(slot);
  $('scope').value='full';
  $('dateRow').hidden=!selected.dates.length;
  render();
  $('play').focus({preventScroll:true});
  $('revision').scrollIntoView({block:'start'});
}
function choose(month, edition=1) {
  selected=payroll.find(row=>row.month===month);
  $('month').value=month;
  $('row').href='https://github.com/radalzubi/hindsight/blob/main/examples/bls-revisions.csv?plain=1#L'+(payroll.indexOf(selected)+2);
  const calendar=selected.dates.length>0;
  $('dateRow').hidden=blind||!calendar;
  $('scope').options[0].disabled=!calendar;
  if(!calendar) $('scope').value='full';
  $('timing').textContent=calendar ? 'End of day in New York. Releases scheduled for 08:30 ET.' :
    'Release order only. No calendar dates for this observation.';
  const controls=names.map((name,i)=>{
    const button=element('button',calendar ? selected.dates[i].slice(5).replace('-','/')+'/'+selected.dates[i].slice(2,4) : name);
    button.setAttribute('aria-label',name+' release'+(calendar?' '+selected.dates[i]:''));
    button.onclick=()=>setSlot(i+1);
    return button;
  });
  $('dates').replaceChildren(...controls);
  setSlot(edition);
}
function setSlot(n) {
  slot=n;
  if(selected.dates.length) $('day').value=selected.dates[n-1];
  render();
}
const chart=VintageChart($,stamp,format,n=>setSlot(n));
function render() {
  $('linkBox').hidden=true;
  if (!validate()) {
    chart.clear();
    return;
  }
  const threshold=$('threshold').valueAsNumber;
  const cutoff=selected.dates.length ? Replay.byDate($('day').value) : {slot};
  const removed=boxes.filter(box=>box.checked).map(box=>box.value==='ces'?'ces':Number(box.value));
  if($('issue').value) removed.push($('issue').value);
  const releases=Replay.admit(selected,cutoff,removed);
  const call=Replay.decide(releases,threshold);
  $('vintage').textContent=call?names[call.edition-1]+' estimate · '+stamp(selected.month):'No admitted estimate';
  $('number').textContent=call?format(call.jobs):'Unknown';
  [...$('dates').children].forEach((button,i)=>button.setAttribute('aria-pressed',slot===i+1));
  $('next').textContent=slot===3?'First release ↺':'Next release →';
  $('expand').disabled=$('hold').disabled=!call;
  $('explore').disabled=!call;
  chart.render({
    frame:Replay.vintage(payroll,selected.month,cutoff,removed),
    month:selected.month, dates:selected.dates, cutoff, threshold, slot, vote, blind, call
  });
  if(blind){
    $('compact').textContent=stamp(selected.month)+' · R'+slot+' · '+format(call.jobs)+' jobs';
    $('blindDate').textContent=selected.dates.length?'Scheduled '+selected.dates[slot-1]:'Ordinal release '+slot;
    $('decision').textContent=slot===2?'Lock before the third estimate. A first-release vote needs a new round.':'Lock one choice before seeing revisions or the backtest.';
    $('timing').textContent=selected.dates.length?'08:30 ET · later estimates hidden':'Release order only · later estimates hidden';
    return;
  }
  $('timing').textContent=selected.dates.length?'End of day in New York. Releases scheduled for 08:30 ET.':
    'Release order only. No calendar dates for this observation.';
  $('calendar').hidden=!selected.dates.length;
  if(selected.dates.length){
    const year=selected.dates[(call?.edition||slot||1)-1].slice(0,4);
    $('calendar').href='https://www.bls.gov/schedule/'+year+'/home.htm';
    $('calendar').textContent=year+' BLS calendar';
  }
  const matches=vote && selected.month===vote.month;
  const changed=matches && call && (call.expand!==(vote.policy==='expand'));
  $('decision').textContent=(matches?'Locked rule said '+action({expand:vote.policy==='expand'})+'. ':'')+
    (call?'Current rule says '+action(call)+'. '+(changed?'The policy flipped.':''):'No evidence remains.');
  const limit=Replay.boundary(call);
  $('boundary').hidden=limit===null;
  if(limit!==null){
    $('boundary').textContent='Nearest threshold to reverse this call · '+limit.toLocaleString('en-US')+' jobs';
    $('boundary').onclick=()=>{ $('threshold').value=limit;render(); };
  }
  const issue=$('issue').value;
  $('issueNote').textContent=issue?'Removed '+issue+' from '+payroll.filter(r=>r.dates.includes(issue)).map(r=>stamp(r.month)).join(', ')+
    '. Other publications remain eligible.':'One release may contain three observation months. Only dated rows can match it.';
  const stages=[
    ['01 / CES survey',removed.includes('ces')?'Withdrawn':releases.length?releases.map(r=>'R'+r.edition+' '+format(r.jobs)).join(' · '):'No eligible release'],
    ['02 / Above '+threshold.toLocaleString('en-US')+'?',call?'R'+call.edition+': '+format(call.jobs)+(call.expand?' > ':' ≤ ')+threshold.toLocaleString('en-US'):'Unsupported'],
    ['03 / Hiring rule',action(call)]
  ];
  $('path').replaceChildren(...stages.map(([title,body])=>{
    const node=element('div',title);
    node.append(element('strong',body));
    return node;
  }));
  $('effect').textContent=!slot?'The observation has no scheduled release by this date.':
    !call?'Without an eligible release the claim loses support. The rule abstains.':
    call.edition<slot?'With the newest evidence withdrawn, the last remaining estimate controls the rule.':
    'Three estimates come from one survey. Later releases supersede the earlier amount. A tie means hold.';
  score(threshold,removed);
}
function validate() {
  if(!$('threshold').checkValidity() || (selected.dates.length && !$('day').checkValidity())){
    $('number').textContent='—';
    $('vintage').textContent='Check threshold or date';
    $('decision').textContent='Use a whole thousand and a valid date in the panel.';
    $('expand').disabled=$('hold').disabled=$('explore').disabled=true;
    document.querySelector('.trace').hidden=$('history').hidden=true;
    return false;
  }
  document.querySelector('.trace').hidden=$('history').hidden=blind;
  return true;
}
function score(threshold,removed) {
  const through=$('scope').value==='dated'?$('day').value:null;
  const vintage=Number($('slot').value);
  const levels=Replay.paired(payroll,threshold,removed,through);
  $('levels').replaceChildren(...levels.map(level=>{
    const tr=document.createElement('tr');
    for (const cell of [level.threshold.toLocaleString('en-US'),level.first+' / '+level.scored,level.second+' / '+level.scored]) {
      tr.append(element('td',cell));
    }
    return tr;
  }));
  const {first,second,scored}=levels[1];
  $('delta').textContent=scored?'Waiting one release produced '+Math.abs(first-second)+
    (first===second?' net change in reversals.':first>second?' fewer reversals.':' more reversals.')+
    ' Only months with both calls and a third estimate enter this table.':'No common scored months remain.';
  results=Replay.backtest(payroll,threshold,vintage,removed,through);
  const counts={up:0,down:0,same:0,pending:0,abstain:0};
  $('flip').replaceChildren(new Option('Choose a month…',''));
  const grid=$('grid');
  // Preserve unchanged cells during a threshold sweep.
  while(grid.children.length>results.length) grid.lastElementChild.remove();
  for (const [i,r] of results.entries()) {
    counts[r.outcome]++;
    let mark=grid.children[i];
    if(!mark) {
      mark=element('i','');
      grid.append(mark);
    }
    const title=r.month+' · '+r.outcome;
    if(mark.title!==title) {
      mark.textContent=symbols[r.outcome];
      mark.className=r.outcome;
      mark.title=title;
    }
    if(['up','down'].includes(r.outcome)) $('flip').add(new Option(stamp(r.month)+' · '+action(r.call)+' → '+action(r.comparison),r.month));
  }
  renderLedger();
  $('flip').disabled=$('flip').options.length===1;
  const flips=counts.up+counts.down;
  $('totals').replaceChildren(element('b',flips+' / '+(flips+counts.same)), ' scored calls reversed');
  $('coverage').textContent=(through?'Scheduled through '+through:'Full retrospective archive, independent of the desk cutoff')+
    ' · '+results.length+' months in order. '+counts.up+' up, '+counts.down+' down, '+counts.same+' unchanged, '+
    counts.pending+' without a third estimate, '+counts.abstain+' abstentions. Withdrawals apply here too.';
}
function renderLedger(){
  if(!$('ledger').open) return;
  const ledger=document.createDocumentFragment();
  for(const r of results){
    const tr=document.createElement('tr');
    for(const cell of [r.month,describe(r.call),describe(r.comparison),r.outcome]) tr.append(element('td',cell));
    ledger.append(tr);
  }
  $('rows').replaceChildren(ledger);
}
$('ledger').ontoggle=renderLedger;
$('day').onchange=()=>{
  slot=selected.dates.filter(day=>day<=$('day').value).length;
  render();
};
$('month').onchange=()=>choose($('month').value,blind?Number($('ballotSlot').value):1);
$('ballotSlot').onchange=()=>{
  // Once the second estimate has been seen, don't offer a first-release ballot again this round.
  $('ballotSlot').options[0].disabled=$('ballotSlot').value==='2';
  setSlot(Number($('ballotSlot').value));
};
$('next').onclick=()=>setSlot(slot%3+1);
$('threshold').oninput=render;
for(const node of [...boxes,$('slot'),$('scope'),$('issue')]) node.onchange=render;
$('restore').onclick=()=>{ clearEvidence(); render() };
for(const key of ['expand','hold']) $(key).onclick=()=>reveal(key);
$('flip').onchange=()=>{
  if(!$('flip').value) return;
  choose($('flip').value,Number($('slot').value));
  $('month').focus();
};

$('explore').onclick=()=>reveal(null);
$('restart').onclick=()=>{
  const pool=payroll.filter(row=>row.month!==selected.month);
  start(pool[Math.floor(Math.random()*pool.length)].month);
  $('ballotSlot').focus();
};
$('download').onclick=()=>{
  const a=document.createElement('a');
  a.download='hindsight-'+vote.month+'-r'+vote.edition+'.json';
  a.href=URL.createObjectURL(new Blob([JSON.stringify(vote,null,2)],{type:'application/json'}));
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
$('share').onclick=()=>{
  const state={
    month:selected.month, at:selected.dates.length?$('day').value:slot,
    threshold:$('threshold').value, issue:$('issue').value,
    remove:boxes.filter(b=>b.checked).map(b=>b.value).join(','),
    scope:$('scope').value, slot:$('slot').value
  };
  if(vote) state.vote=[vote.month,vote.edition,vote.threshold,vote.vote].join(',');
  const url=new URL(location.href);
  url.hash=new URLSearchParams(state);
  $('linkBox').hidden=false;
  $('link').value=url.href;
  $('link').select();
  $('linkNote').textContent=(url.protocol==='file:'?'Use this fragment with a hosted copy. Local file paths work here only. ':
    'Copy the selected address to replay this view. ')+(vote?'Includes your locked choice.':'');
};
function restoreView(){
  const params=new URLSearchParams(location.hash.slice(1));
  if(!params.has('month')) return start('2024-08');
  function check(ok){if(!ok) throw Error('Invalid replay')}
  function threshold(value){
    check(/^-?\d{1,8}$/.test(value)&&Number(value)%1000===0);
    return Number(value);
  }
  try {
    const row=payroll.find(r=>r.month===params.get('month'));
    check(row);
    const at=params.get('at');
    if(row.dates.length) {
      Replay.byDate(at);
      check(at>=$('day').min&&at<=$('day').max);
    } else check(['1','2','3'].includes(at));
    const cut=threshold(params.get('threshold'));
    const issue=params.get('issue');
    check(issue===''||publications.includes(issue));
    const remove=params.get('remove').split(',').filter(Boolean);
    check(remove.every(value=>boxes.some(b=>b.value===value)));
    check(['1','2','3'].includes(params.get('slot')));
    check(params.get('scope')==='full'||(row.dates.length&&params.get('scope')==='dated'));
    vote=null;
    if(params.has('vote')){
      const fields=params.get('vote').split(',');
      check(fields.length===4);
      const [month,edition,limit,key]=fields;
      vote=Replay.commit(payroll.find(r=>r.month===month),threshold(limit),Number(edition),key);
    }
    blind=false;
    $('threshold').value=cut;
    $('issue').value=issue;
    for(const box of boxes) box.checked=remove.includes(box.value);
    $('slot').value=params.get('slot');
    $('scope').value=params.get('scope');
    mode();
    choose(row.month,row.dates.length?1:Number(at));
    if(row.dates.length) {
      $('day').value=at;
      $('day').onchange();
    }
  } catch {
    start('2024-08');
    $('decision').textContent='Invalid replay link. Starting a fresh vote.';
  }
}
restoreView();
window.addEventListener('hashchange',()=>{if(location.hash.startsWith('#month=')) restoreView()});
