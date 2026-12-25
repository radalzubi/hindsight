'use strict';
const $ = id => document.getElementById(id);
const jobsFormat = new Intl.NumberFormat('en-US', {signDisplay:'exceptZero'});
const format = value => jobsFormat.format(value);
const action = call => call ? (call.expand ? 'Expand' : 'Hold') : 'Abstain';
const stamp = month => new Date(month+'-01').toLocaleDateString('en-US',{month:'short',year:'numeric',timeZone:'UTC'});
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
let selected, slot, vote;
function choose(month, edition=1) {
  selected=payroll.find(row=>row.month===month);
  $('month').value=month;
  const calendar=selected.dates.length>0;
  $('dateRow').hidden=!calendar;
  $('scope').options[0].disabled=!calendar;
  if(!calendar) $('scope').value='full';
  $('timing').textContent=calendar ? 'End of day in New York. Releases scheduled for 08:30 ET.' :
    'Release order only. No calendar dates for this observation.';
  vote=null;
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
function render() {
  if (vote?.slot > slot) vote=null;
  if (!validate()) return;
  const threshold=$('threshold').valueAsNumber;
  const cutoff=selected.dates.length ? Replay.byDate($('day').value) : {slot};
  const removed=boxes.filter(box=>box.checked).map(box=>box.value==='ces'?'ces':Number(box.value));
  const releases=Replay.admit(selected,cutoff,removed);
  const call=Replay.decide(releases,threshold);
  $('vintage').textContent=call?names[call.edition-1]+' estimate · '+stamp(selected.month):'No admitted estimate';
  $('number').textContent=call?format(call.jobs):'Unknown';
  [...$('dates').children].forEach((button,i)=>button.setAttribute('aria-pressed',slot===i+1));
  $('next').textContent=slot===3?'First release ↺':'Next release →';
  for(const key of ['expand','hold']) {
    $(key).disabled=!call;
    $(key).setAttribute('aria-pressed',vote?.key===key);
  }
  $('decision').textContent=vote?
    'Your call at R'+vote.slot+' was '+vote.key+'. '+(call?'Current rule says '+action(call)+'.':'No evidence remains.') :
    'Make a call, then step through the releases.';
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
    $('expand').disabled=$('hold').disabled=true;
    document.querySelector('.trace').hidden=$('history').hidden=true;
    return false;
  }
  document.querySelector('.trace').hidden=$('history').hidden=false;
  return true;
}
function score(threshold,removed) {
  const through=$('scope').value==='dated'?$('day').value:null;
  const vintage=Number($('slot').value);
  const results=Replay.backtest(payroll,threshold,vintage,removed,through);
  const counts={up:0,down:0,same:0,pending:0,abstain:0};
  $('flip').replaceChildren(new Option('Choose a month…',''));
  const ledger=document.createDocumentFragment();
  const grid=document.createDocumentFragment();
  for (const r of results) {
    counts[r.outcome]++;
    const mark=element('i',symbols[r.outcome]);
    mark.className=r.outcome;
    mark.title=r.month+' · '+r.outcome;
    grid.append(mark);
    if(['up','down'].includes(r.outcome)) $('flip').add(new Option(stamp(r.month)+' · '+action(r.call)+' → '+action(r.comparison),r.month));
    const tr=document.createElement('tr');
    for(const cell of [r.month,describe(r.call),describe(r.comparison),r.outcome]) tr.append(element('td',cell));
    ledger.append(tr);
  }
  $('rows').replaceChildren(ledger);
  $('grid').replaceChildren(grid);
  $('flip').disabled=$('flip').options.length===1;
  const flips=counts.up+counts.down;
  $('totals').replaceChildren(element('b',flips+' / '+(flips+counts.same)), ' scored calls reversed');
  $('coverage').textContent=(through?'Scheduled through '+through:'Full retrospective archive, independent of the desk cutoff')+
    ' · '+results.length+' months in order. '+counts.up+' up, '+counts.down+' down, '+counts.same+' unchanged, '+
    counts.pending+' without a third estimate, '+counts.abstain+' abstentions. Withdrawals apply here too.';
}
$('day').onchange=()=>{
  slot=selected.dates.filter(day=>day<=$('day').value).length;
  render();
};
$('month').onchange=()=>choose($('month').value);
$('next').onclick=()=>setSlot(slot%3+1);
$('threshold').oninput=()=>{vote=null;render()};
for(const node of [...boxes,$('slot'),$('scope')]) node.onchange=render;
$('restore').onclick=()=>{ boxes.forEach(box=>box.checked=false); render() };
for(const key of ['expand','hold']) $(key).onclick=()=>{vote={key,slot};render()};
$('flip').onchange=()=>{
  if(!$('flip').value) return;
  choose($('flip').value,Number($('slot').value));
  $('month').focus();
};
choose('2024-08');
