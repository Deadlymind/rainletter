import assert from 'node:assert/strict';
import {chromium,firefox,webkit} from 'playwright';
import {readLink} from '../src/letter.js';

const home='https://rainletter.deadlymind.com/';
const other='https://another-app.deadlymind.com/';
for(const engine of [chromium,firefox,webkit]){
  const browser=await engine.launch(engine===chromium?{args:['--host-resolver-rules=MAP *.deadlymind.com 127.0.0.1:443','--ignore-certificate-errors']}:{});
  try {
    for(const [width,height] of [[390,844],[1440,900]]) {
      const ctx=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width,height},hasTouch:width===390});
      try {
        const page=await ctx.newPage();
        const errors=[];
        page.on('pageerror',e=>errors.push(e.message));
        page.on('requestfailed',r=>console.log(engine.name(),r.url(),r.failure()?.errorText));
        page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,250));});
        page.on('request',r=>{if(r.url().startsWith('https:')&&![home,other].some(s=>r.url().startsWith(s)))errors.push(r.url());});
        page.setDefaultTimeout(25000);
        async function ready(mode){
          await page.waitForFunction(mode=>(document.documentElement.dataset.look||'classic')===mode && !!document.querySelector('[data-language] option') && !!navigator.serviceWorker.controller,mode,{polling:100});
          assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        }
        await page.goto(home);
        await ready('classic');
        // A draft from the original release has none of the optional fields.
        const text='Old draft 日本語 مرحبا 🌧';
        await page.evaluate(text=>sessionStorage.setItem('rainletter.draft',JSON.stringify({text,example:false,key:'place',days:'15',lat:'4',lon:'-5'})),text);
        await page.reload();await ready('classic');
        let hash='';
        const switchTo=async mode=>{
          await page.locator('[data-switch]').click();
          await ready(mode);
          assert.equal(new URL(page.url()).hash,hash);
        };
        await switchTo('new');
        assert.equal(await page.inputValue('#message'),text);
        assert.equal(await page.inputValue('#lon'),'-5');
        const chosen=(await ctx.cookies(other)).find(c=>c.name==='loadout-look');
        assert.equal(chosen.value,'new');
        assert(chosen.expires>Date.now()/1000+360*86400);
        assert.match(await (await page.request.get(other)).text(),/data-look="new"/);
        const theme=()=>page.locator('html').getAttribute('data-theme');
        const before=await theme();
        await page.locator('[data-theme-toggle]').click();
        assert.notEqual(await theme(),before);
        await page.fill('#message','New letter');
        await page.click('#personal summary');
        await page.selectOption('#seal','1');
        await page.click('#make');
        const link=await page.inputValue('#url');
        assert.equal(new URL(link).search,'?look=new');
        assert.equal(readLink(link).seal,1);
        await page.keyboard.press('Escape');
        const caches=await page.evaluate(async()=>{
          const pages=await Promise.all(['/','/?look=new'].map(async path=>(await window.caches.match(path,{ignoreVary:true})).text()));
          return pages.map(page=>page.includes('data-look="new"'));
        });
        assert.deepEqual(caches,[false,true]);
        await ctx.setOffline(true);
        await page.reload();await ready('new');
        await switchTo('classic');
        assert.equal(await page.inputValue('#message'),'New letter');
        assert.equal(await page.inputValue('#seal'),'1');
        await switchTo('new');
        await ctx.setOffline(false);
        await switchTo('classic');
        assert(!(await ctx.cookies(other)).some(c=>c.name==='loadout-look'));
        hash=new URL(link).hash;
        await page.goto(link);await ready('new');
        assert(await page.isVisible('#locked'));
        assert(!(await ctx.cookies(other)).some(c=>c.name==='loadout-look'));
        await switchTo('classic');
        assert(await page.isVisible('#locked'));
        const missing=await page.goto(home+'missing?look=new');
        assert.equal(missing.status(),404);
        assert.equal(await page.locator('html').getAttribute('data-look'),'new');
        assert.deepEqual(errors,[]);
        console.log(engine.name(),width,'original draft, theme, share link, offline, switch, 404 passed');
      } catch(error) {
        console.log(engine.name(),width,await ctx.pages()[0]?.evaluate(async()=>({
          url:location.href,body:document.body.innerText.slice(0,260),cookie:document.cookie,
          sw:(await navigator.serviceWorker.getRegistrations()).map(r=>r.active?.state||r.installing?.state),keys:await caches.keys()
        })).catch(()=>null));
        throw error;
      } finally {await ctx.close();}
    }
  } finally {await browser.close();}
}
