'use strict';
// Only admitted estimates are passed to this renderer. The ballot is separate.
function VintageChart($,stamp,format,selectRelease) {
  const svg=$('curve');
  const controls=$('observations');
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  let state, inspection, timer, advancing=false, width=0, height=0;
  let last;
  function stop(){
    clearTimeout(timer);
    timer=null;
    $('play').textContent='Play revisions';
  }
  function begin(slot){
    stop();
    if(slot===3) slot=1;
    step(slot);
  }
  function step(slot){
    advancing=true;
    selectRelease(slot);
    advancing=false;
    if(slot===3 || !state || state.blind) return stop();
    timer=setTimeout(()=>step(slot+1),1850);
    $('play').textContent='Pause replay';
  }
  $('play').onclick=()=>timer ? stop() : begin(state.slot||1);
  $('releaseSlider').oninput=event=>selectRelease(Number(event.target.value));
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
  const label = r=>names[r.edition-1]+' report '+format(r.jobs)+(r.day?' on '+r.day:'');
  function describe(point){
    return stamp(point.month)+' · '+(point.missing?'No comparable revisions':
      point.readings.length ? point.readings.map(label).join(' · ') : 'No report available');
  }
  function inspect(i) {
    inspection=i;
    for(const [index,button] of [...controls.children].entries()){
      button.setAttribute('aria-pressed',index===i);
    }
    const point=state.frame[i];
    $('readout').replaceChildren();
    const title=document.createElement('strong');
    title.textContent=stamp(point.month);
    $('readout').append(title);
    if(!point.readings.length) {
      $('readout').append(point.missing?'No comparable revisions':'No report available');
    }
    for(const reading of point.readings){
      const entry=document.createElement('span');
      entry.textContent=label(reading);
      $('readout').append(entry);
    }
  }
  function render(data) {
    if(!advancing) stop();
    const reset=state?.month!==data.month||state?.blind!==data.blind;
    if(reset) {
      inspection=data.frame.findIndex(p=>p.month===data.month);
      last=null;
    }
    state=data;
    const {month,frame,cutoff,threshold,slot,dates,votes,call,blind}=data;
    const dated=Boolean(dates.length);
    const focus=frame.find(p=>p.month===month);
    $('revision').hidden=false;
    $('asOf').textContent=dated?'U.S. payrolls through '+reportDate(cutoff.day):
      names[slot-1]+' report · No publication date';
    $('revision').classList.toggle('preview',blind);
    $('transport').hidden=$('scrub').hidden=$('voteBar').hidden=blind;
    $('releaseSlider').min=slot===0?'0':'1';
    $('releaseSlider').value=String(slot);
    $('releaseSlider').setAttribute('aria-valuetext',slot?
      'Release '+slot+(dated?' on '+dates[slot-1]:''):'Before first release');
    $('scrubLabel').textContent=stamp(month)+' reports';
    $('scrub').classList.toggle('before',slot===0);
    if(reset) {
      $('ticks').replaceChildren(...[0,1,2].map(i=>{
        const button=document.createElement('button');
        button.textContent=dates[i]||names[i]+' report';
        button.onclick=()=>selectRelease(i+1);
        return button;
      }));
    }
    for(const [index,b] of [...$('ticks').children].entries()) {
      b.setAttribute('aria-pressed',slot===index+1);
    }
    $('pinned').textContent=votes.length ?
      'Locked for '+stamp(votes[0].month)+' at '+votes[0].threshold.toLocaleString('en-US')+' jobs · '+votes.map(lockedChoice).join('  /  ') :
      blind ? '' : 'No decisions locked';
    const delta=focus.revision;
    $('revisionNow').textContent=blind?'':stamp(month)+' · '+(call ?
      'Expand above '+threshold.toLocaleString('en-US')+' jobs · '+focus.readings.map(r=>r.jobs>threshold?'Expand':'Hold').join(' → ')+
      (delta!==null&&call.edition!==1?' · '+format(delta)+' since the first report':'') :
      'No report available');
    const issue=dated?cutoff.day:slot;
    const updated=frame.filter(point=>point.readings.some(r=>(r.day||r.edition)===issue));
    $('updates').hidden=blind||!updated.length;
    $('updates').dataset.kind=dated?'On this date':'At this stage';
    $('updates').replaceChildren(...updated.map(point=>{
      const box=document.createElement('span');
      const now=point.readings.at(-1);
      const prior=point.readings.at(-2);
      const lead=stamp(point.month);
      const text=prior?format(now.jobs-prior.jobs)+' since the '+names[prior.edition-1].toLowerCase()+' report' :
        now.edition===1?format(now.jobs)+' new':format(now.jobs)+' in the '+names[now.edition-1].toLowerCase()+' report';
      box.textContent=lead+' · '+text;
      return box;
    }));
    $('seriesNote').textContent=dated?
      'Select a month to see each report.':
      'Months are aligned by report order. Dates aren’t available.';
    draw();
  }
  function shape(tag,attrs,text) {
    const node=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const [k,v] of Object.entries(attrs)) node.setAttribute(k,v);
    if(text!==undefined) node.textContent=text;
    svg.append(node);
    return node;
  }
  function draw() {
    if(!state) return;
    const {frame,month,threshold,cutoff,slot}=state;
    width=svg.clientWidth;
    // Navigation and visibility changes can transiently collapse the SVG.
    // ResizeObserver repaints after the content box has space for an axis.
    if(width<80 || svg.clientHeight<80) return;
    const h=height=svg.clientHeight;
    const narrow=width<580;
    const values=frame.flatMap(p=>p.readings.map(r=>r.jobs));
    const low=Math.min(0,...values), high=Math.max(0,...values);
    const span=Math.max(high-low,100000);
    // A huge custom threshold must not flatten a small monthly series.
    const include=threshold>=low-span*.4&&threshold<=high+span*.4;
    $('ruleLabel').textContent='Above '+threshold.toLocaleString('en-US')+' jobs'+
      (!include&&values.length?' (off scale)':'');
    const floor=include?Math.min(low,threshold):low;
    const ceil=include?Math.max(high,threshold):high;
    const rawStep=Math.max(ceil-floor,100000)/4;
    const power=10**Math.floor(Math.log10(rawStep));
    const step=[1,2,2.5,5,10].map(k=>k*power).find(k=>k>=rawStep);
    const bottom=Math.floor(floor/step)*step;
    const top=Math.max(bottom+step,Math.ceil(ceil/step)*step);
    const left=narrow?47:64;
    const spacing=(width-left)/frame.length;
    const x=i=>left+(i+.5)*spacing;
    const y=value=>22+(top-value)/(top-bottom)*(h-66);
    const active=frame.findIndex(point=>point.month===month);
    const timeline=cutoff.day||slot;
    const animate=last && last.month===month && last.timeline<timeline && last.width===width &&
      !motion.matches && last.top===top && last.bottom===bottom;
    svg.replaceChildren();
    svg.setAttribute('viewBox','0 0 '+width+' '+h);
    shape('rect',{x:x(active)-spacing*.45,y:4,width:spacing*.9,height:h-6,fill:'#e3f2bf'});
    if(!values.length){
      shape('text',{x:width/2,y:h/2,'text-anchor':'middle'},'No reports available');
    }
    for(let value=bottom;values.length&&value<=top;value+=step) {
      shape('line',{x1:left,x2:width,y1:y(value),y2:y(value),stroke:value===0?'#8a9d91':'#d3d9c9'});
      shape('text',{x:left-8,y:y(value)+4,'text-anchor':'end'},value/1000);
    }
    if(include&&values.length) {
      shape('line',{x1:left,y1:y(threshold),x2:width,y2:y(threshold),
        stroke:'#a33c24','stroke-dasharray':'5 4','stroke-width':1.7});
    }
    const positions=frame.map((point,i)=>{
      const first=point.readings.find(r=>r.edition===1);
      const latest=point.readings.at(-1);
      return {x:x(i),initial:first&&y(first.jobs),current:latest&&y(latest.jobs)};
    });
    for(const [i,p] of positions.entries()) {
      if(p.initial!==undefined&&p.current!==undefined) {
        shape('line',{x1:p.x,x2:p.x,y1:p.initial,y2:p.current,
          stroke:p.initial<p.current?'#df947d':'#88b999','stroke-width':narrow?4:7});
      }
    }
    for(const key of ['initial','current']) {
      const path=positions.map((p,i)=>p[key]===undefined?'':(
        (positions[i-1]?.[key]===undefined?'M':'L')+p.x+' '+p[key])).join(' ');
      const node=shape('path',{d:path,fill:'none',stroke:key==='initial'?'#657d71':'#103a30',
        'stroke-width':key==='initial'?2:3,'stroke-dasharray':key==='initial'?'2 5':'none',
        'stroke-linecap':'round','stroke-linejoin':'round'});
      if(animate&&key==='current'&&path) {
        const from=positions.map((p,i)=>p.current===undefined?'':(
          (positions[i-1]?.current===undefined?'M':'L')+p.x+' '+(last.positions[i].current??p.current))).join(' ');
        node.animate([{d:'path("'+from+'")'},{d:'path("'+path+'")'}],{duration:430,easing:'ease-out'});
      }
    }
    const keep=controls.children.length===frame.length;
    if(!keep) controls.replaceChildren();
    for(const [i,p] of positions.entries()) {
      const point=frame[i], current=p.current;
      if(p.initial!==undefined) shape('circle',{cx:p.x,cy:p.initial,r:5,stroke:'#54695f',fill:'#f8f5ea','stroke-width':2});
      if(current===undefined&&values.length){
        shape('text',{x:p.x,y:h-55,'text-anchor':'middle'},point.missing?'×':'—');
      }
      if(current!==undefined) {
        const dot=shape('circle',{cx:p.x,cy:current,r:active===i?7:5,stroke:'#103a30',
          fill:active===i?'#d5f58a':'#103a30','stroke-width':3});
        if(animate) {
          const dy=(last.positions[i].current??current)-current;
          dot.animate([{transform:'translateY('+dy+'px)'},{transform:'translateY(0)'}],
            {duration:430,easing:'ease-out'});
        }
        if(!narrow||i===active){
          const below=p.initial!==undefined&&p.initial<current-5&&current<h-60;
          const textX=Math.min(width-22,Math.max(left+14,p.x));
          shape('text',{x:textX,y:current+(below?22:-13),'text-anchor':'middle',class:'value'},point.readings.at(-1).jobs/1000);
        }
      }
      const button=keep?controls.children[i]:document.createElement('button');
      button.textContent=stamp(point.month).slice(0,3);
      if(!narrow&&(i===0||point.month.endsWith('-01'))) button.textContent+=' ’'+point.month.slice(2,4);
      button.setAttribute('aria-label',describe(point));
      button.style.left=(p.x-spacing/2)+'px';
      button.style.width=spacing+'px';
      button.onclick=()=>inspect(i);
      button.onkeydown=event=>{
        if(!['ArrowRight','ArrowLeft'].includes(event.key)) return;
        event.preventDefault();
        const index=(i+(event.key==='ArrowLeft'?-1:1)+frame.length)%frame.length;
        controls.children[index].focus();
        inspect(index);
      };
      if(!keep) controls.append(button);
    }
    inspect(inspection);
    last={positions,month,timeline,top,bottom,width};
  }
  new ResizeObserver(()=>{if(svg.clientWidth!==width||svg.clientHeight!==height)draw()}).observe(svg);
  function clear(){
    stop();
    last=state=null;
    $('revision').hidden=true;
  }
  return {render,clear};
}
