import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {English, languages, loadPack} from '../tools/packs.mjs';
import {readLink} from '../src/letter.js';
import {measure} from './metrics.mjs';

const home='https://rainletter.deadlymind.com/';
const sizes=[[320,568],[390,844],[1440,900]];
const extended=['ar','ja','ru','de','hi'];
const enlarged=['de','ru','ar'];
const direction=lang=>['ar','ur'].includes(lang)?'rtl':'ltr';
const canonical=(modern,lang)=>{
  const url=new URL(home);
  if (modern) url.searchParams.set('look','new');
  if (lang!=='en') url.searchParams.set('lang',lang);
  return url.href;
};
const browser=await chromium.launch({args:['--host-resolver-rules=MAP *.deadlymind.com 127.0.0.1:443','--ignore-certificate-errors']});
const create=locale=>browser.newContext({locale,ignoreHTTPSErrors:true,colorScheme:'light',reducedMotion:'reduce'});
let pictures=0,files=0;
const issues=[];
async function ready(page,lang) {
  await page.waitForFunction(lang=>
    document.documentElement.lang===lang && !document.documentElement.hasAttribute('data-arriving') &&
    document.querySelector('[data-language]')?.value===lang && navigator.serviceWorker.controller?.state==='activated',
    lang,{polling:100});
}
async function change(page,lang,selector='[data-language]') {
  await page.selectOption(selector,lang);
  await page.waitForURL(url=>url.searchParams.get('lang')===lang);
  await ready(page,lang);
}

// Check the response itself, including HTML entity decoding. Do not depend
// on the app having run to set the page title or discover share images.
async function metadata(page,response,modern,lang,w,missing=false) {
  assert.equal(response.status(),missing?404:200);
  const parsed=await page.evaluate(({html,missing})=>{
    const doc=new DOMParser().parseFromString(html,'text/html');
    const h=doc.documentElement;
    const $=selector=>doc.querySelector(selector);
    const basic=[h.lang,h.dir,h.dataset.look || 'classic',doc.title,$('h1').textContent];
    if (missing) return [...basic,$('a').textContent,$('a').getAttribute('href')];
    return [...basic,$('#message').value,$('#message').placeholder,$('#reset').textContent,
      $('link[rel=canonical]').href,
      ...['description','og:url','og:title','og:description','og:image','og:image:alt','twitter:title','twitter:description','twitter:image','twitter:image:alt']
        .map(key=>$('[name="'+key+'"],[property="'+key+'"]').content),
      ...[...doc.querySelectorAll('link[hreflang]')].map(el=>[el.hreflang,el.href])];
  },{html:await response.text(),missing});
  const url=canonical(modern,lang);
  const basic=[lang,direction(lang),modern?'new':'classic'];
  if (missing) {
    assert.deepEqual(parsed,[...basic,w.missing,w.missing,w.write,url.slice(home.length-1)]);
    return;
  }
  const title=lang==='en'?w.title:w.title+' · '+w.description;
  const image=home+(lang==='en'?'share.jpg':'social/'+lang+'.jpg');
  assert.deepEqual(parsed,[...basic,title,w.sealed.rain,w.exampleBody,w.placeholder,w.clear,url,
    w.description,url,title,w.description,image,w.shareAlt,title,w.description,image,w.shareAlt,
    ...languages.map(code=>[code,canonical(modern,code)]),['x-default',canonical(modern,'en')]]);
  assert.deepEqual(await page.evaluate(async src=>{
    const pic=new Image();
    pic.src=src;
    await pic.decode();
    return [pic.naturalWidth,pic.naturalHeight];
  },image),[1200,630]);
}

async function roundTrip(page,text,w) {
  const download=page.waitForEvent('download');
  await page.click('#saveFile');
  const file=await download;
  assert.equal(file.suggestedFilename(),'rainletter.json');
  const path=await file.path();
  const data=JSON.parse(await readFile(path,'utf8'));
  assert.deepEqual([data.text,data.key,data.days,data.example,data.paper,data.seal,data.hand,data.drawing.length],
    [text,'rain','3',false,1,1,1,6]);
  assert.equal(await page.textContent('#fileStatus'),w.filePrivate);
  await page.fill('#message','☂');
  await page.click('#erase');
  await page.setInputFiles('#file',path);
  await page.waitForFunction(msg=>document.querySelector('#message').value===msg,text);
  assert.equal(await page.textContent('#fileStatus'),w.loaded);
  files++;
  return data;
}
async function printCard(page,w,path) {
  await page.evaluate(()=>window.dispatchEvent(new Event('beforeprint')));
  assert.equal(await page.textContent('#card h2'),w.sealed.rain);
  assert.equal(await page.textContent('#card .back small'),w.scan);
  assert((await page.getAttribute('#card path','d')).length>500);
  await page.setViewportSize({width:800,height:1123});
  await page.emulateMedia({media:'print'});
  const pdf=await page.pdf({format:'A4',printBackground:true});
  assert.equal(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)?.length,1);
  const overlap=await page.evaluate(()=>{
    const qr=document.querySelector('#card svg').getBoundingClientRect();
    const above=document.querySelector('#card h2').getBoundingClientRect();
    const below=document.querySelector('#card p').getBoundingClientRect();
    return !qr.width || above.bottom>qr.top+1 || below.top<qr.bottom-1;
  });
  assert(!overlap,'Check the QR and its caption');
  await page.screenshot({path});
  pictures++;
}

async function check(modern,lang) {
  const {words:w,forms}=lang==='en'?{words:English,forms:{}}:await loadPack(lang);
  const mode=modern?'new':'classic';
  const query='?look='+(modern?'new-kept':'classic')+'&lang='+lang;
  const ctx=await create(lang);
  ctx.setDefaultTimeout(15000);
  const requests=new Set(),errors=[];
  ctx.on('request',r=>{
    const url=r.url();
    if (/^https?:/.test(url) && !url.startsWith(home)) errors.push(url);
    if (url.startsWith(home+'locales/')) requests.add(url.slice(home.length));
  });
  ctx.on('weberror',e=>errors.push(e.error().message));
  await ctx.addInitScript(()=>{
    const native=window.fetch.bind(window);
    window.fetch=async(input,init)=>{
      const url=new URL(input.url || input,location.href);
      if (url.origin===location.origin) return native(input,init);
      if (url.origin!=='https://api.open-meteo.com') throw Error('Unexpected request');
      return new Response(JSON.stringify({current:{weather_code:61,time:new Date().toISOString().slice(0,16)}}));
    };
  });
  let stage='initial',size;
  try {
    for(const [width,height] of sizes) {
      size=width;
      const full=width===390 && extended.includes(lang);
      const path='checks/'+mode+'/'+lang+'-'+width+'-';
      let page=await ctx.newPage();
      await page.setViewportSize({width,height});
      const capture=async name=>{
        stage=name;
        const result=await page.evaluate(measure);
        assert.deepEqual([result.width,result.lang,result.dir],[width,lang,direction(lang)]);
        const modal=await page.locator('dialog[open]').count();
        await page.screenshot({path:path+name+'.png',fullPage:!modal,animations:'disabled'});
        pictures++;
        if (result.issues.length) {
          console.error(mode,lang,width,name,JSON.stringify(result));
          issues.push({mode,name,...result});
        }
      };
      stage='navigation';
      const response=await page.goto(home+query);
      await ready(page,lang);
      if (width===320) {
        await metadata(page,response,modern,lang,w);
        if(lang!=='en') await page.waitForFunction(async code=>!!await caches.match('/locales/'+code+'.json',{ignoreVary:true}),lang);
        assert.deepEqual([...requests],lang==='en'?[]:['locales/'+lang+'.json']);
      }
      assert.equal(await page.getAttribute('[data-language]','aria-label'),w.language);
      assert.deepEqual(await page.locator('[data-language] option').evaluateAll(list=>list.map(el=>el.value)),languages);
      assert.equal(await page.inputValue('#message'),w.exampleBody);
      assert.equal(await page.textContent('#caption'),w.sealed.rain);
      await capture('start');
      if(width===320 && enlarged.includes(lang)) {
        await page.check('input[value=sunset]');
        await page.evaluate(()=>{document.documentElement.style.fontSize='200%';scrollTo(0,0);});
        assert.equal(await page.textContent('#caption'),w.sealed.sunset);
        await capture('large-sunset');
        await page.click('#make');
        await capture('large-send');
        await page.click('#send .dismiss');
        assert(!await page.isVisible('#send'));
        if(lang==='ru') {
          await page.click('#privacy');
          assert.equal(await page.textContent('#infoTitle'),w.learn);
          await capture('large-privacy');
          assert.equal(await page.locator('#infoTitle').evaluate(title=>{
            const range=document.createRange();
            range.selectNodeContents(title);
            return new Set([...range.getClientRects()].map(rect=>rect.top)).size;
          }),1,'Russian privacy heading must fit on one line');
          await page.click('#info .dismiss');
          assert(!await page.isVisible('#info'));
        }
        await page.evaluate(()=>document.documentElement.style.removeProperty('font-size'));
        await page.check('input[value=rain]');
      }
      for (const id of ['about','privacy']) {
        await page.click('#'+id);
        assert.equal(await page.textContent('#infoTitle'),id==='about'?w.about:w.learn);
        if(full && id==='privacy') {
          await change(page,'en','#info .language select');
          assert.equal(await page.textContent('#infoTitle'),English.learn);
          await change(page,lang,'#info .language select');
        }
        await capture(id);
        await page.keyboard.press('Escape');
        await page.waitForSelector('#info',{state:'hidden'});
      }
      const text=w.exampleBody+'\n☔ مرحبا 東京 <img>';
      stage='editor';
      if(width===390) {
        await page.fill('#message','☂'.repeat(1503));
        const category=new Intl.PluralRules(lang).select(3);
        const pattern=forms['tooLong.other']?.[category] ?? w.tooLong[category] ?? w.tooLong.other;
        // Let the browser choose the numeric glyphs for this language.
        const number=await page.evaluate(code=>new Intl.NumberFormat(code).format(3),lang);
        const count=direction(lang)==='rtl'?'\u2066'+number+'\u2069':number;
        assert.equal(await page.textContent('#error'),pattern.replace('{count}',count));
      }
      await page.fill('#message',text);
      await page.click('#personal summary');
      for(const id of ['seal','hand','paper'])await page.selectOption('#'+id,'1');
      await page.focus('#pad');
      for(const key of ['Space','ArrowRight','ArrowUp','Space'])await page.keyboard.press(key);
      for(const n of [1,2,11,3]) {
        await page.fill('#days',String(n));
        const form=new Intl.PluralRules(lang).select(n);
        assert.equal(await page.textContent('#unit'),forms['days.other']?.[form] ?? w.days[form] ?? w.days.other);
      }
      assert.deepEqual(await page.evaluate(()=>['#days','#chars','#pad'].map(id=>getComputedStyle(document.querySelector(id)).direction)),['ltr','ltr','ltr']);
      const saved=full && await roundTrip(page,text,w);
      await capture('stationery');
      await page.click('#see');
      assert.equal(await page.textContent('#preview .prose'),text);
      if(full) {
        await change(page,'en');
        assert(await page.isVisible('#preview'));
        await change(page,lang);
        assert.equal(await page.textContent('#preview .prose'),text);
        assert(await page.isVisible('#pad'));
      }
      await capture('preview');
      await page.click('#see');
      await page.click('#make');
      const link=await page.inputValue('#url');
      const letter=readLink(link);
      assert.equal(new URL(link).search,modern?'?look=new':'');
      assert.deepEqual([letter.text,letter.drawing.length,letter.seal,letter.paper,letter.hand],[text,6,1,1,1]);
      if(full) {
        assert.deepEqual(letter.drawing,saved.drawing);
        await change(page,'en','#send .language select');
        assert.equal(await page.inputValue('#url'),link);
        await ctx.setOffline(true);
        await change(page,lang,'#send .language select');
        assert.equal(await page.inputValue('#url'),link);
        await ctx.setOffline(false);
      }
      await capture('send');
      if(full) await printCard(page,w,path+'card.png');
      await page.close();

      stage='recipient';
      page=await ctx.newPage();
      await page.setViewportSize({width,height});
      await page.goto(link);
      await ready(page,lang);
      assert.equal(await page.textContent('#waiting'),w.waiting.rain);
      assert.deepEqual(await page.locator('#city option').allTextContents(),[w.current,...w.cities]);
      await page.selectOption('#city','47');
      if(full) {
        for (const code of ['en',lang]) {
          await change(page,code);
          assert.equal(await page.inputValue('#city'),'47');
          assert.equal(new URL(page.url()).hash,new URL(link).hash);
        }
      }
      await capture('locked');
      await page.click('#look');
      await page.waitForSelector('#inkRead');
      assert.equal(await page.textContent('#readerTitle'),w.open);
      assert.equal(await page.textContent('#opened .prose'),text);
      assert.equal(await page.locator('#opened .prose img').count(),0);
      await capture('opened');
      if (full) {
        await ctx.setOffline(true);
        await page.reload();
        await ready(page,lang);
        assert.equal(await page.textContent('#opened .prose'),text);
        await ctx.setOffline(false);
      }
      stage='missing';
      const missing=await page.goto(home+'missing'+query);
      await metadata(page,missing,modern,lang,w,true);
      await page.waitForFunction(title=>document.title===title,w.missing);
      assert.equal(await page.textContent('h1'),w.missing);
      assert.equal(await page.getAttribute('a','href'),canonical(modern,lang).slice(home.length-1));
      await capture('404');
      await page.close();
    }
    assert.deepEqual(errors,[]);
    console.log(mode,lang,'320, 390, 1440 px, previews, editor, dialogs, reader, missing page',extended.includes(lang)?'+ file, print and offline changes':'');
  } catch(error) {
    const page=ctx.pages().at(-1);
    console.error({mode,lang,size,stage,requests:[...requests],errors},await page?.evaluate(async()=>({
      language:document.documentElement.lang,view:document.documentElement.dataset.look,
      url:location.pathname+location.search,active:navigator.serviceWorker.controller?.state,
      text:document.body.innerText.slice(0,240),caches:await caches.keys()
    })).catch(()=>null));
    throw error;
  } finally {await ctx.close();}
}

async function priority() {
  const ctx=await create('ja-JP');
  try {
    const page=await ctx.newPage();
    await page.goto(home);
    await ready(page,'ja');
    await change(page,'ru');
    assert.equal(await page.evaluate(()=>localStorage.getItem('loadout.language')),'ru');
    await page.goto(home+'?lang=de');
    await ready(page,'de');
    await page.goto(home+'?lang=unknown');
    await ready(page,'ru');
    await ctx.setOffline(true);
    await page.goto(home);
    await ready(page,'ru');
    await page.goto(home+'?lang=fr');
    await ready(page,'en');
    assert.equal(await page.inputValue('#message'),English.exampleBody);
  } finally {await ctx.close();}
}

try {
  await priority();
  for (const modern of [false,true]) for (const lang of languages) await check(modern,lang);
  console.log(pictures,'temporary screenshots,',files,'saved draft round trips,',issues.length,'views with layout issues');
  assert.equal(files,10);
  assert.equal(pictures,2*languages.length*sizes.length*9+files+2*enlarged.length*2+2);
  assert.equal(issues.length,0,JSON.stringify(issues.slice(0,8)));
} finally {await browser.close();}
