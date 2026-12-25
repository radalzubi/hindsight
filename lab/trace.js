'use strict';

// Read the surviving editions only. In particular, never bridge a withdrawn
// middle estimate with a line that looks like a measured R1 to R2 revision.
function sourceLink(month,day,edition) {
  const link=element('a',day?pressIssues[day]:'BLS · '+month.slice(0,4));
  if(day){
    const [year,m,d]=day.split('-');
    link.href='https://www.bls.gov/news.release/archives/empsit_'+m+d+year+'.htm#ces_table10';
    link.title='BLS Summary table B · Total nonfarm · '+stamp(month);
  }else{
    link.href='https://www.bls.gov/web/empsit/cesnaicsrev.htm#'+month.slice(0,4);
    link.title='BLS revisions table · '+stamp(month)+' · seasonally adjusted column '+edition;
  }
  link.target='_blank';
  link.rel='noopener noreferrer';
  link.setAttribute('aria-label',link.textContent+' · '+link.title+' (new tab)');
  return link;
}

function editionTrace(month,dates,releases,threshold,slot,blind) {
  $('proof').hidden=blind;
  $('revisionTitle').textContent='Jobs reported so far';
  $('editions').replaceChildren();
  $('swing').replaceChildren();
  $('context').hidden=blind;
  if(blind)return;
  const name=stamp(month);
  const triple=[1,2,3].map(n=>releases.find(r=>r.edition===n));
  let headline=name+' jobs reports';
  let verdict=slot<3?'Step through all three reports to compare the decisions.':
    'Restore the missing reports to compare the decisions.';
  if(releases.length===3){
    const [a,b,c]=triple.map(r=>r.jobs>threshold);
    const first=votes.find(v=>v.edition===1&&v.month===month&&v.threshold===threshold);
    const locked=first?((first.vote==='expand'?'Expanding':'Holding steady')+
      ((first.vote==='expand')===a?' followed':' went against')+' your rule that day. '):'';
    if(a===c&&b!==c){
      headline='The recommendation changed twice';
      verdict=locked+'The second report suggested '+(b?'expanding':'holding steady')+'. The third backed the first.';
    }else if(b===c&&a!==c){
      headline='The second report changed the decision';
      verdict=locked+'The next two reports both pointed to '+(c?'expanding.':'holding steady.');
    }else if(a===c){
      headline='All three reports pointed to '+(c?'expanding':'holding steady');
      verdict=locked+'The estimates stayed '+(a?'above':'at or below')+' the cutoff.';
    }else{
      headline='The third report changed the decision';
      verdict=locked+'Waiting for one revision would have led to the same decision.';
    }
  }
  $('revisionTitle').textContent=headline;
  $('verdict').textContent=verdict;
  $('cutLabel').textContent='Above '+threshold.toLocaleString('en-US')+' jobs';
  const span=Math.max(1000,...releases.map(r=>Math.abs(r.jobs-threshold)));
  const y=r=>50-41*(r.jobs-threshold)/span;
  const color=r=>r.jobs>threshold?'gain':'loss';
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 600 100');
  svg.setAttribute('preserveAspectRatio','none');
  $('swing').append(svg);
  for(const [i,r] of triple.entries()){
    const previous=triple[i-1];
    const day=dates[i];
    const column=element('div','');
    const label=element('span',names[i]+' report');
    if(day){
      const date=element('time',day);
      date.dateTime=day;
      label.append(' ',date);
    }
    column.append(label);
    if(r){
      column.className=color(r);
      column.append(element('strong',format(r.jobs)),element('b',r.jobs>threshold?'Expand':'Hold'));
      column.append(element('span',previous?format(r.jobs-previous.jobs)+' change':i?'No prior':'First estimate'));
      column.append(sourceLink(month,day,i+1));
      const dot=element('i','');
      dot.className=color(r);
      dot.style.left=(i+.5)*100/3+'%';
      dot.style.top=y(r)+'%';
      $('swing').append(dot);
      if(previous){
        const line=document.createElementNS(svg.namespaceURI,'line');
        for(const [key,value] of Object.entries({x1:200*i-100,x2:200*i+100,y1:y(previous),y2:y(r)})){
          line.setAttribute(key,value);
        }
        line.setAttribute('vector-effect','non-scaling-stroke');
        svg.append(line);
      }
    }else{
      column.append(element('strong','—'),element('b',slot<i+1?'Pending':'Withdrawn'));
    }
    $('editions').append(column);
  }
  $('locator').textContent=dates.length?'BLS table B · Total nonfarm · '+name+' · multiply by 1,000 for jobs':
    'BLS revisions · '+name+' · seasonally adjusted 1st–3rd columns · multiply by 1,000 for jobs';
}

// The fixed test window shares the desk's threshold, exclusions and scoring
// cutoff. Different delay costs change which decisions are deferred.
function compareWaiting(rows,threshold,removed,through,month){
  const cost=Number($('cost').value);
  const {cases,scores,pending,withdrawn,future}=Waiting.evaluate(rows,threshold,cost,removed,through);
  $('waitTable').replaceChildren(...scores.map(({label,waits,errors,loss})=>{
    const tr=element('tr','');
    for(const value of [label,waits,errors,cases.length?loss.toFixed(2):'—'])tr.append(element('td',value));
    return tr;
  }));
  const diff=scores[2].loss-scores[0].loss;
  $('waitResult').textContent=cases.length?
    'Using past revisions '+(Math.abs(diff)<.001?'tied the first report.':
      (diff>0?'added ':'saved ')+Math.abs(diff).toFixed(2)+' points compared with using the first report.'):
    'No complete months remain.';
  $('waitSample').textContent=(through?'Through '+through:'All dates')+' · '+cases.length+' of 84 months scored · '+pending+' pending · '+
    withdrawn+' excluded · '+future+' before the first report';
  const waits=cases.filter(c=>c.policy.wait);
  const select=$('deferred');
  select.disabled=!waits.length;
  select.replaceChildren(new Option(waits.length?'Choose a month…':'No waits',''));
  for(const entry of waits){
    const effect=entry.now===entry.later?'same decision':entry.now===entry.target?'only the first matched':'only the second matched';
    select.add(new Option(stamp(entry.month)+' · '+effect,entry.month));
  }
  const item=cases.find(c=>c.month===month);
  $('waitExample').hidden=!item;
  $('waitExample').replaceChildren();
  $('teaser').hidden=!item;
  $('teaser').textContent='';
  if(!item)return;
  const {policy,now,later,target}=item;
  const {help,harm,sample,wait,last}=policy;
  const gain=sample?((help-harm)*100/sample).toFixed(1)+' percentage points':'unavailable';
  const effect=now===later?'Both decisions matched or both differed.':
    now===target?'Only the first decision matched the third.':'Only the second decision matched the third.';
  const lead=stamp(month)+' · '+(wait?'Wait for the second report':'Use the first report');
  $('teaser').textContent='Test a rule for waiting';
  $('waitExample').append(element('strong',lead),
    element('p','At '+format(policy.first)+' jobs, '+help+' of '+sample+' past revisions would have helped and '+
      harm+' would have hurt. Estimated gain in agreement was '+gain+'. '+(last?'Data through '+last+'. ':'')+
      (sample<24?'With fewer than 24 examples, use the first report. ':'')+effect));
}
