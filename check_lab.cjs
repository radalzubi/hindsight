const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined});
 try{
  for(const width of [1440,390,320]){
    const page=await browser.newPage({offline:true,viewport:{width,height:900}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',e=>{if(e.type()==='error') errors.push(e.text())});
    page.setDefaultTimeout(3000);
    if(process.env.FIXTURE) {
      await page.route('https://offline.test/*', route=>{
        const name=new URL(route.request().url()).pathname.slice(1);
        if(!/^[a-z]+\.(js|html|css)$/.test(name)) return route.fulfill({status:204});
        return route.fulfill({path:resolve(__dirname,'lab',name)});
      });
      await page.goto('https://offline.test/index.html');
    } else await page.goto(pathToFileURL(resolve(__dirname,'lab/index.html')).href);
    const checkWidth=async()=>assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    await checkWidth();
    if(process.env.CAPTURE) await page.screenshot({path:'dist/lab-'+width+'.png',fullPage:true});
    const value=async expected=>assert.equal(await page.textContent('#number'),expected);
    await value('+142,000');
    await page.click('#expand');
    await page.click('#next');
    await value('+159,000');
    await page.click('#next');
    await value('+78,000');
    assert.match(await page.textContent('#decision'),/Hold/);
    await page.check('[value="3"][type="checkbox"]');
    await value('+159,000');
    await page.check('[value="ces"]');
    await value('Unknown');
    assert.equal(await page.isDisabled('#hold'),true);
    await page.click('#restore');
    await value('+78,000');
    await page.fill('#day','2024-09-05');
    await value('Unknown');
    await page.click('#next');
    await value('+142,000');
    await page.selectOption('#scope','full');
    assert.match(await page.textContent('#totals'),/42 \/ 550/);
    assert.equal(await page.locator('tbody tr').count(),550);
    await checkWidth();
    await page.selectOption('#flip','2024-08');
    await value('+142,000');
    await page.fill('#threshold','');
    assert.equal(await page.isHidden('#history'),true);
    await page.fill('#threshold','0');
    await page.selectOption('#month','2002-01');
    assert.equal(await page.isHidden('#day'),true);
    await page.selectOption('#month','2017-09');
    await value('-33,000');
    await page.click('#next');
    await value('+18,000');
    await page.click('header a[href="casebook.html"]');
    await page.click('#rail');
    await page.waitForFunction(()=>document.getElementById('rail').getAttribute('aria-pressed')==='true');
    await page.click('.wordmark');
    await value('+142,000');
    assert.deepEqual(errors,[]);
    console.log(width+'px offline flow passed');
    await page.close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
