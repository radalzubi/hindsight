/* Compare identical browser work across revisions. Optionally pass a lab/ folder. */
const {chromium}=require('playwright');
const {resolve}=require('node:path');
const folder=process.argv[2]||resolve(__dirname,'lab');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined});
  try{
    const page=await browser.newPage({offline:true,viewport:{width:1024,height:900}});
    await page.route('https://offline.test/*',route=>{
      const name=new URL(route.request().url()).pathname.slice(1);
      if(!/^[a-z]+\.(js|html|css)$/.test(name))return route.fulfill({status:204});
      return route.fulfill({path:resolve(folder,name)});
    });
    const loads=[],edits=[];
    for(let i=0;i<7;i++){
      await page.goto('https://offline.test/index.html?replay=1');
      const metrics=await page.evaluate(()=>{
        const started=performance.now();
        document.querySelector('#expand').click();
        if(!document.querySelector('#ballot').hidden) document.querySelector('#hold').click();
        const scope=document.querySelector('#scope');
        scope.value='full';
        scope.dispatchEvent(new Event('change'));
        const threshold=document.querySelector('#threshold');
        const times=[];
        for(let i=0;i<10;i++){
          const before=performance.now();
          threshold.value=100000+i*1000;
          threshold.dispatchEvent(new Event('input'));
          void document.body.offsetHeight;
          times.push(performance.now()-before);
        }
        return {started,times};
      });
      if(i){loads.push(metrics.started);edits.push(...metrics.times)}
    }
    function quantiles(values){
      values.sort((a,b)=>a-b);
      return [0.5,0.95].map(f=>Number(values[Math.ceil(f*values.length)-1].toFixed(2)));
    }
    console.log({chromium:browser.version(),navigationMs:quantiles(loads),editMs:quantiles(edits)});
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
