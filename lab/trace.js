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
  $('revisionTitle').textContent='How payrolls changed';
  $('editions').replaceChildren();
  $('swing').replaceChildren();
  $('context').hidden=blind;
  if(blind)return;
  const name=stamp(month);
  const triple=[1,2,3].map(n=>releases.find(r=>r.edition===n));
  let headline=name+' estimates';
  let verdict='All three releases are needed to compare the two timings.';
  if(releases.length===3){
    const [a,b,c]=triple.map(r=>r.jobs>threshold);
    if(a===c&&b!==c){
      headline='Waiting hurt in '+name;
      verdict='The rule changed twice. Acting at R1 agreed with R3. Waiting for R2 did not.';
    }else if(b===c&&a!==c){
      headline='Waiting helped in '+name;
      verdict='The first revision moved the rule to the same side as R3.';
    }else if(a===c){
      headline='Both agreed in '+name;
      verdict='The rule stayed on the same side of the threshold across all three reports.';
    }else{
      headline='Both missed in '+name;
      verdict='The third estimate reversed the rule after two matching calls.';
    }
  }
  $('revisionTitle').textContent=headline;
  $('verdict').textContent=verdict+' R3 can change again.';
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
    const label=element('span','R'+(i+1));
    if(day){
      const date=element('time',day);
      date.dateTime=day;
      label.append(' ',date);
    }
    column.append(label);
    if(r){
      column.className=color(r);
      column.append(element('strong',format(r.jobs)),element('b',r.jobs>threshold?'Expand':'Hold'));
      column.append(element('span',previous?format(r.jobs-previous.jobs)+' vs R'+i:i?'No prior':'Initial'));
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
    'Using past revisions '+(Math.abs(diff)<.001?'tied acting at R1.':
      (diff>0?'added ':'saved ')+Math.abs(diff).toFixed(2)+' loss units compared with acting at R1.'):
    'No complete months remain.';
  $('waitSample').textContent=(through?'Through '+through:'Full retrospective archive')+' · '+cases.length+' of 84 months scored · '+pending+' pending · '+
    withdrawn+' excluded · '+future+' before R1';
  const waits=cases.filter(c=>c.policy.wait);
  const select=$('deferred');
  select.disabled=!waits.length;
  select.replaceChildren(new Option(waits.length?'Choose a month…':'No waits',''));
  for(const entry of waits){
    const effect=entry.now===entry.later?'same call':entry.now===entry.target?'hurt':'helped';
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
  const effect=now===later?'The timing made no difference to agreement.':
    now===target?'Waiting moved the rule away from R3.':'Waiting brought the rule into agreement with R3.';
  const lead=stamp(month)+' · '+(wait?'Wait for R2':'Act at R1');
  $('teaser').textContent=(wait?'Model said wait':'Model said act now')+'. Test the rule →';
  $('waitExample').append(element('strong',lead),
    element('p','At '+format(policy.first)+' jobs, '+help+' of '+sample+' earlier patterns would have helped and '+
      harm+' would have hurt. Estimated change in agreement was '+gain+'. '+(last?'History ends '+last+'. ':'')+
      (sample<24?'Fewer than 24 examples force an immediate call. ':'')+effect));
}
