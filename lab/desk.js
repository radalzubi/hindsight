'use strict';
const $ = id => document.getElementById(id);
// The original snapshot remains untouched unless the URL requests the extension.
// Set the schedule once, before building the publication picker or any chart.
const extendedCalendar=new URLSearchParams(location.search).get('calendar')==='v2';
if(extendedCalendar) {
  for(const row of payroll) {
    if(extension.months[row.month]) row.dates=extension.months[row.month];
  }
  Object.assign(pressIssues,extension.issues);
  $('day').min='2010-01-01';
  $('runTitle').textContent+=' · Calendar v2';
  $('calendarNote').textContent='Calendar v2 uses dated BLS reports for 180 observations from 2010 onward.';
  $('changeCalendar').href='index.html';
  $('changeCalendar').textContent='Return to calendar v1 · Start a new round with dates from 2015 →';
  $('archiveCount').href='https://github.com/radalzubi/hindsight/blob/main/EXTERNAL.md#calendar-v2';
  $('archiveCount').textContent='182 BLS releases';
}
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
let selected, slot, votes=[], results=[], blind=true;
const ballotText=v=>'R'+v.edition+' · '+format(v.jobs)+' · '+(v.vote==='expand'?'Expand':'Hold');
const groupNames={helped:'Waiting helped',hurt:'Waiting hurt',both:'Both agreed',neither:'Neither agreed'};
const groupNotes={helped:'Only R2 matched R3',hurt:'Only R1 matched R3',
  both:'R1 and R2 matched R3',neither:'R1 and R2 differed from R3'};
function mode() {
  $('ballot').hidden=!blind;
  $('saved').hidden=blind;
  $('download').hidden=!votes.length;
  $('record').textContent=votes.length?'Saved · '+stamp(votes[0].month)+' · above '+
    votes[0].threshold.toLocaleString('en-US')+' jobs. '+votes.map(ballotText).join(' / '):
    'Exploration · no saved decisions';
  $('prior').hidden=!blind||!votes.length;
  $('prior').textContent=blind&&votes.length?'Saved · '+ballotText(votes[0]):'';
  $('threshold').disabled=$('month').disabled=blind&&votes.length>0;
  $('explore').hidden=!blind||votes.length>0;
  $('blindDate').hidden=!blind;
  $('dates').hidden=blind;
}
function clearEvidence(){
  boxes.forEach(box=>box.checked=false);
  $('issue').value='';
}
function start(month) {
  blind=true;
  votes=[];
  clearEvidence();
  $('scope').value='dated';
  $('slot').value='1';
  $('cost').value='5';
  $('ledger').open=false;
  $('rows').replaceChildren();
  mode();
  choose(month);
}
function reveal(key) {
  if(!blind||!validate()) return;
  if(key){
    votes=Replay.lock(votes,selected,$('threshold').valueAsNumber,key);
    if(votes.length===1){
      mode();
      setSlot(2);
      $('stage').focus({preventScroll:true});
      return;
    }
  } else if(votes.length) return;
  blind=false;
  mode();
  $('slot').value='1';
  $('scope').value='full';
  $('dateRow').hidden=!selected.dates.length;
  setSlot(key?3:1);
  $('play').focus({preventScroll:true});
  $('revision').scrollIntoView({block:'start'});
}
function choose(month, edition=1, asOf=null) {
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
  // Restore the actual cutoff in a single render. Even one intermediate
  // render at R1 would read a later release for a pre-publication link.
  if(asOf!==null) {
    $('day').value=asOf;
    applyDate();
  } else setSlot(edition);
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
    month:selected.month, dates:selected.dates, cutoff, threshold, slot, votes, blind, call
  });
  editionTrace(selected.month,selected.dates,releases,threshold,slot,blind);
  if(blind){
    $('compact').textContent=stamp(selected.month)+' · R'+slot+' · '+format(call.jobs)+' jobs';
    $('blindDate').textContent=selected.dates.length?'Scheduled '+selected.dates[slot-1]:'Ordinal release '+slot;
    if(selected.dates.length) $('blindDate').append(' · ',sourceLink(selected.month,selected.dates[slot-1],slot));
    $('stage').textContent='Decision '+slot+' of 2 · '+(slot===1?'Initial report':'Revised report');
    $('decision').textContent=slot===1?'Choose once to lock your decision and reveal the second estimate.':
      'Lock a second decision to reveal the third estimate. Your first choice stays saved.';
    $('timing').textContent=selected.dates.length?'08:30 ET · later estimates hidden':'Release order only · later estimates hidden';
    return;
  }
  $('timing').textContent=selected.dates.length?'End of day in New York. Releases scheduled for 08:30 ET.':
    'Release order only. No calendar dates for this observation.';
  $('calendar').hidden=!selected.dates.length;
  if(selected.dates.length){
    const year=selected.dates[(call?.edition||slot||1)-1].slice(0,4);
    $('calendar').href=year<'2015'?'https://www.bls.gov/bls/news-release/empsit.htm':
      'https://www.bls.gov/schedule/'+year+'/home.htm';
    $('calendar').textContent=year<'2015'?'BLS release archive':year+' BLS calendar';
  }
  const trail=releases.map(r=>r.jobs>threshold?'Expand':'Hold');
  const flips=trail.slice(1).filter((s,i)=>s!==trail[i]).length;
  $('decision').textContent=call?'Current rule · '+trail.join(' → ')+'. '+
    (flips===2?'The rule flipped twice.':flips?'The rule flipped.':''):'No evidence remains.';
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
    // A hidden desktop print must not leave a stale mobile quote or citation.
    for(const id of ['compact','blindDate','stage']) $(id).replaceChildren();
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
  // Full-archive totals are retrospective. A selected-month outcome must
  // stay off the current desk until its third estimate is available.
  compareWaiting(payroll,threshold,removed,through,slot===3?selected.month:null);
  const vintage=Number($('slot').value);
  const levels=Replay.paired(payroll,threshold,removed,through);
  $('levels').replaceChildren(...levels.map(level=>{
    const tr=document.createElement('tr');
    for (const cell of [level.threshold.toLocaleString('en-US'),level.first+' / '+level.scored,level.second+' / '+level.scored]) {
      tr.append(element('td',cell));
    }
    return tr;
  }));
  const {first,second,scored,net,groups,pending,withdrawn,undated,future}=levels[1];
  $('delta').textContent=scored?'Disagreements with R3 went from '+first+' at R1 to '+second+' at R2. '+
    (net?'Waiting produced '+Math.abs(net)+(net>0?' fewer':' more')+' disagreements overall.':'The net change was zero.'):
    'No complete triples remain for this comparison.';
  $('groups').replaceChildren(...Object.entries(groupNames).map(([key,name])=>{
    const months=groups[key], example=months.at(-1);
    const button=element('button','');
    button.dataset.group=key;
    button.disabled=!example;
    button.append(element('strong',months.length),element('span',name),element('span',groupNotes[key]),
      element('span',example?stamp(example)+' →':'No example'));
    button.onclick=()=>{
      choose(example,3,through);
      $('play').focus({preventScroll:true});
      $('revision').scrollIntoView({block:'start'});
    };
    return button;
  }));
  $('partition').textContent=scored+' eligible months across all four groups. '+pending+' awaiting R3, '+
    withdrawn+' excluded by withdrawals, '+future+' before R1 and '+undated+' without dates for this cutoff.';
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
function applyDate(){
  slot=selected.dates.filter(day=>day<=$('day').value).length;
  render();
}
$('day').onchange=applyDate;
$('month').onchange=()=>{
  const month=$('month').value;
  const dated=payroll.find(row=>row.month===month).dates.length>0;
  const keepDay=!blind && dated && $('scope').value==='dated' && $('day').checkValidity();
  choose(month,1,keepDay?$('day').value:null);
};
$('next').onclick=()=>setSlot(slot%3+1);
$('threshold').oninput=render;
for(const node of [...boxes,$('slot'),$('scope'),$('issue'),$('cost')]) node.onchange=render;
$('restore').onclick=()=>{ clearEvidence(); render() };
for(const key of ['expand','hold']) $(key).onclick=event=>{if(event.detail<=1)reveal(key)};
$('deferred').onchange=()=>{
  if(!$('deferred').value) return;
  const cutoff=$('scope').value==='dated'?$('day').value:null;
  choose($('deferred').value,3,cutoff);
  $('play').focus({preventScroll:true});
  $('revision').scrollIntoView({block:'start'});
};
$('flip').onchange=()=>{
  if(!$('flip').value) return;
  choose($('flip').value,Number($('slot').value));
  $('month').focus();
};

$('explore').onclick=()=>reveal(null);
$('restart').onclick=()=>{
  const pool=payroll.filter(row=>row.month!==selected.month);
  start(pool[Math.floor(Math.random()*pool.length)].month);
  $('stage').focus();
};
$('download').onclick=()=>{
  const a=document.createElement('a');
  const decisions=votes.map(v=>({...v,releaseId:pressIssues[v.scheduled]||null,
    releaseURL:sourceLink(v.month,v.scheduled,v.edition).href}));
  const record={schema:'hindsight.round.v2',decisions};
  if(extendedCalendar) record.calendar={version:extension.version,extensionSha256:extension.digest};
  a.download='hindsight-'+votes[0].month+'-decisions.json';
  a.href=URL.createObjectURL(new Blob([JSON.stringify(record,null,2)],{type:'application/json'}));
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
$('share').onclick=()=>{
  const state={
    month:selected.month, at:selected.dates.length?$('day').value:slot,
    threshold:$('threshold').valueAsNumber, issue:$('issue').value,
    remove:boxes.filter(b=>b.checked).map(b=>b.value).join(','),
    scope:$('scope').value, slot:$('slot').value,cost:$('cost').value
  };
  if(extendedCalendar) state.calendar='v2';
  if(votes.length) state.vote=votes.map(v=>[v.month,v.edition,v.threshold,v.vote].join(',')).join(';');
  const url=new URL(location.href);
  url.hash=new URLSearchParams(state);
  $('linkBox').hidden=false;
  $('link').value=url.href;
  $('link').select();
  const transfer=extendedCalendar?'Copy the query and fragment, starting at ?calendar=v2, to a hosted copy. ':
    'Use this fragment with a hosted copy. Local file paths work here only. ';
  $('linkNote').textContent=(url.protocol==='file:'?transfer:
    'Copy the selected address to replay this view. ')+(votes.length?'Includes your saved decisions.':'');
};
function restoreView(){
  const params=new URLSearchParams(location.hash.slice(1));
  if(!params.has('month')) return start(extendedCalendar?'2011-08':'2024-07');
  // A copied fragment must never silently replay on a different history.
  if(params.get('calendar')!==(extendedCalendar?'v2':null)){
    start(extendedCalendar?'2011-08':'2024-07');
    $('decision').textContent='Calendar mismatch. Use the full replay address, including the calendar version.';
    return;
  }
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
    votes=[];
    if(params.has('vote')){
      const parts=params.get('vote').split(';');
      check(parts.length<=2);
      for(const part of parts){
        const fields=part.split(',');
        check(fields.length===4);
        const [month,edition,limit,key]=fields;
        const source=payroll.find(r=>r.month===month);
        // Legacy links may contain a single second-edition decision.
        if(parts.length===1) votes=Object.freeze([Replay.commit(source,threshold(limit),Number(edition),key)]);
        else{
          check(Number(edition)===votes.length+1);
          votes=Replay.lock(votes,source,threshold(limit),key);
        }
      }
    }
    blind=false;
    $('threshold').value=cut;
    $('issue').value=issue;
    for(const box of boxes) box.checked=remove.includes(box.value);
    const delay=params.get('cost')??'5';
    check(['0','5','10','25'].includes(delay));
    $('cost').value=delay;
    $('slot').value=params.get('slot');
    $('scope').value=params.get('scope');
    mode();
    if(row.dates.length) choose(row.month,undefined,at);
    else choose(row.month,Number(at));
  } catch {
    start(extendedCalendar?'2011-08':'2024-07');
    $('decision').textContent='Invalid replay link. Starting a fresh vote.';
  }
}
restoreView();
window.addEventListener('hashchange',()=>{if(location.hash.startsWith('#month=')) restoreView()});
