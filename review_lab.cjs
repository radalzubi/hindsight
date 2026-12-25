// Independent, offline browser audit. The oracle comes from the press CSV,
// without importing the renderer, release selector or waiting model.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {readFileSync}=require('node:fs');
const {resolve}=require('node:path');
const facts=readFileSync('examples/press-releases.csv','utf8').trim().split(/\r?\n/).slice(1).map(line=>{
  const [day,id,month,value,url]=line.split(',');
  return {day,id,month,value:Number(value),url};
});
const probes=facts.filter(row=>row.month==='2024-07');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined});
  try{
    for(const width of [390,1440,320,1024]) {
      const page=await browser.newPage({offline:true,hasTouch:width<700,reducedMotion:'reduce',
        viewport:{width,height:900}});
      page.setDefaultTimeout(5000);
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      const local=route=>{
        const name=new URL(route.request().url()).pathname.slice(1);
        return /^[a-z]+\.(js|html|css)$/.test(name)?
          route.fulfill({path:resolve('lab',name)}):route.fulfill({status:204});
      };
      // Read the static article without the app. Use the press CSV as the oracle.
      const article=await browser.newPage({offline:true,javaScriptEnabled:false,viewport:{width,height:900}});
      await article.route('https://offline.test/*',local);
      await article.goto('https://offline.test/index.html');
      assert.ok(await article.isVisible('#caseStudy'));
      assert.ok(await article.isHidden('#desk'));
      assert.ok(await article.isHidden('#openReplay'));
      assert.equal(await article.evaluate(()=>document.documentElement.scrollWidth),width);
      assert.deepEqual(await article.locator('#julyTrace a').evaluateAll(nodes=>nodes.map(a=>a.href)),probes.map(r=>r.url));
      assert.deepEqual(await article.locator('#julyTrace b').allTextContents(),
        probes.map(r=>'+'+r.value.toLocaleString('en-US')));
      assert.match(await article.innerText('.locked'),/August 2 · Expand hiring/);
      const source=readFileSync('lab/replay.js','utf8').split('\n')[16];
      const spaces=str=>str.trim().replace(/\s+/g,' ');
      assert.equal(spaces(await article.innerText('.excerpt code')),spaces(source));
      if(process.env.CAPTURE) await article.screenshot({path:'dist/noscript-'+width+'.png',fullPage:true});
      await article.close();
      await page.route('https://offline.test/*',local);
      await page.goto('https://offline.test/index.html?replay=1');
      const text=q=>page.textContent(q);
      const activate=q=>width<700?page.tap(q):page.press(q,'Enter');
      // Check every link the browser constructs against the archived source rows.
      if(width===390) {
        const linked=await page.evaluate(()=>payroll.flatMap(row=>row.dates.map((day,i)=>{
          const a=sourceLink(row.month,day,i+1);
          return {day,id:a.textContent,month:row.month,value:row.values[i],url:a.href};
        })));
        const key=r=>r.day+r.month;
        assert.deepEqual(linked.sort((a,b)=>key(a).localeCompare(key(b))),facts);
      }
      // Trap future reads across the entire UI, including the background chart.
      await page.evaluate(()=>{
        window.limit='2015-01-01';
        window.forbidden=[];
        for(const row of payroll.filter(r=>r.dates.length)){
          row.values=new Proxy(row.values,{get(a,i){
            if(row.dates[i]>window.limit) window.forbidden.push([row.month,i]);
            return a[i];
          }});
        }
      });
      await page.evaluate(day=>{window.limit=day;start('2024-07')},probes[0].day);
      for(const [i,f] of probes.entries()) {
        assert.equal(await text('#number'),'+'+f.value.toLocaleString('en-US'));
        if(i===2) break;
        assert.equal(await page.getAttribute('#blindDate a','href'),f.url);
        assert.equal(await text('#blindDate a'),f.id);
        assert.ok(await page.isHidden('#history'));
        assert.ok(await page.isHidden('#proof'));
        assert.ok(await page.isHidden('#auditCall a:nth-child(2)'));
        assert.deepEqual(await page.evaluate(()=>window.forbidden),[]);
        await page.evaluate(day=>window.limit=day,i===0?probes[1].day:'9999-12-31');
        await activate(i===0?'#expand':'#hold');
      }
      assert.match(await text('#waitExample'),/17.0 percentage points/);
      assert.match(await text('#locator'),/multiply by 1,000/);
      assert.match(await text('#ruleLabel'),/100,000 jobs/);
      await page.fill('#day','2024-07-01');
      assert.equal(await text('#number'),'Unknown');
      assert.ok(await page.isHidden('#teaser'),'No R1 model hint before publication');
      assert.equal(await text('#waitExample'),'');
      await page.fill('#day',probes[0].day);
      assert.equal(await text('#waitExample'),'');
      await page.selectOption('#scope','dated');
      await page.fill('#day','2025-03-07');
      const original=await text('#partition');
      const complete=new Set(facts.map(x=>x.month)).size;
      assert.ok(original.startsWith(complete+' months compared'));
      await activate('[data-group=helped]');
      assert.equal(await page.inputValue('#day'),'2025-03-07');
      assert.equal(await text('#partition'),original);
      await page.fill('#day','2024-07-01');
      await page.evaluate(()=>{window.limit='2024-07-01';window.forbidden=[]});
      await page.selectOption('#month','2024-07');
      assert.deepEqual(await page.evaluate(()=>window.forbidden),[]);
      assert.equal(await text('#number'),'Unknown');
      await page.evaluate(()=>window.limit='9999-12-31');
      await activate('#restart');
      await page.fill('#threshold','57');
      await page.selectOption('#month','2024-08');
      assert.equal(await text('#compact'),'');
      assert.equal(await text('#blindDate'),'');
      assert.ok(await page.isDisabled('#expand'));
      await page.fill('#threshold','100000');
      assert.match(await text('#compact'),/Aug 2024/);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
      await activate('#sources > summary');
      await activate('#changeCalendar');
      await page.waitForURL('**/index.html?calendar=v2');
      assert.equal(await page.inputValue('#month'),'2011-08');
      assert.equal(await text('#number'),'0');
      assert.equal(await text('#blindDate a'),'USDL-11-1277');
      await activate('#hold');
      assert.equal(await text('#number'),'+57,000');
      // Same-button double taps intentionally cannot commit both votes.
      if(width<700) await page.waitForTimeout(650);
      await activate('#hold');
      assert.equal(await text('#number'),'+104,000');
      assert.match(await text('#decision'),/Hold → Hold → Expand/);
      assert.match(await text('#waitResult'),/added 0.20/);
      assert.equal(await page.getAttribute('#editions a','href'),
        'https://www.bls.gov/news.release/archives/empsit_09022011.htm#ces_table10');
      if(width===390){
        const extra=readFileSync('examples/press-extension-v2.csv','utf8').trim().split(/\r?\n/).slice(1);
        const linked=await page.evaluate(()=>payroll.filter(row=>row.month<'2015-01').flatMap(row=>
          row.dates.map((day,i)=>{
            const a=sourceLink(row.month,day,i+1);
            return [day,a.textContent,row.month,row.values[i],a.href].join(',');
          })));
        assert.deepEqual(linked.sort(),extra.sort());
        const download=page.waitForEvent('download');
        await page.click('#download');
        const saved=JSON.parse(readFileSync(await (await download).path(),'utf8'));
        assert.equal(saved.calendar.version,'CES-calendar-v2');
        assert.equal(saved.decisions[0].jobs,0);
        assert.equal(saved.decisions[0].releaseId,'USDL-11-1277');
      }
      await page.selectOption('#scope','dated');
      await page.fill('#day','2011-09-01');
      assert.equal(await text('#number'),'Unknown');
      await page.fill('#day','2011-09-02');
      assert.equal(await text('#number'),'0');
      await activate('#evidence > summary');
      await page.selectOption('#issue','2011-09-02');
      assert.equal(await text('#number'),'Unknown');
      await activate('#restore');
      await page.fill('#day','2025-03-07');
      assert.match(await text('#partition'),/180 months compared/);
      await activate('#share');
      const replay=await page.inputValue('#link');
      assert.equal(new URL(replay).search,'?calendar=v2');
      await page.goto(replay);
      await page.reload();
      assert.match(await text('#partition'),/180 months compared/);
      assert.equal(await text('#number'),'+104,000');
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
      await page.goto(replay.replace('?calendar=v2',''));
      assert.match(await text('#decision'),/The dates don’t match/);
      assert.deepEqual(errors,[]);
      await page.close();
      console.log(width+'px publication and interaction boundaries passed');
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
