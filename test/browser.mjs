import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { chromium, firefox, webkit } from 'playwright';
import { makeLink, readLink } from '../src/letter.js';
import { roundedPlace } from '../src/sky.js';
import { words as t } from '../src/english.js';
import { chinese } from './letters.mjs';
import { shuffled } from './han.mjs';
import { repairs, weatherRetention } from './repairs.mjs';
import { serve } from '../tools/serve.mjs';

const ready = page => page.waitForFunction(() => document.querySelector('[data-language]')?.options.length === 20);
const base = 'http://127.0.0.1:4410/';
const fixtures = JSON.parse(readFileSync(new URL('weather.json', import.meta.url)));
const server = serve(4410, { localOnly: true });
await once(server, 'listening');
try {
  for (const engine of [chromium, firefox, webkit]) {
    const browser = await engine.launch();
    try {
      // Without the editor script the illustration and instructions must
      // stay visible. The controls below the missing keys must not jump.
      const initial = await browser.newPage({javaScriptEnabled:false,viewport:{width:390,height:844}});
      for (const look of ['classic','new']) {
        await initial.goto(base+'?look='+look);
        for (const id of ['noscript','#caption','#envelope']) assert(await initial.isVisible(id),look+' '+id);
        for (const id of ['#days','#make']) assert(await initial.isHidden(id),look+' '+id);
        assert.equal(await initial.getAttribute('#writer','inert'),'');
      }
      await initial.close();
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'UTC' });
      ctx.setDefaultTimeout(12000);
      // Replace weather and position APIs before application code in every document.
      // Service-worker requests for the shell stay entirely on loopback.
      await ctx.addInitScript(answers => {
        navigator.serviceWorker?.addEventListener('message',event=>{
          if (event.data?.type === 'cache-error') console.error(event.data.message);
        });
        window.mock = { weather: 'dry', position: null, calls: [] };
        const native = window.fetch.bind(window);
        window.fetch = async (input, init) => {
          const url = new URL(input.url || input, location.href);
          if (url.origin === location.origin) return native(input, init);
          if (url.origin !== 'https://api.open-meteo.com') throw new Error('Unexpected request');
          window.mock.calls.push(url.href);
          if (window.mock.weather === 'offline') throw new TypeError('Offline');
          const answer = answers[window.mock.weather];
          answer.current.time = new Date().toISOString().slice(0,16);
          return new Response(JSON.stringify(answer));
        };
        Object.defineProperty(navigator, 'geolocation', { configurable: true, value: {
          getCurrentPosition(ok, no) {
            const fix = window.mock.position;
            if (!fix) return no({ code: 1 });
            ok({ coords: { latitude: fix[0], longitude: fix[1], accuracy: fix[2] ?? 4 } });
          },
        } });
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
          writeText: async text => { window.copiedText = text; },
        } });
      }, fixtures);
      const errors = [];
      ctx.on('page', page => {
        page.on('pageerror', err => errors.push(String(err)));
        page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
        page.on('request', req => { if (!req.url().startsWith(base)) errors.push(req.url()); });
      });
      const regression = await ctx.newPage();
      await regression.setViewportSize({width: 320, height: 568});
      await regression.goto(base);
      // Keep the first client alive until the worker claims it. WebKit can
      // leave the install event suspended if this temporary tab closes early.
      try {
        await regression.waitForFunction(() => !!navigator.serviceWorker.controller, null, {polling:100,timeout:25000});
      } catch (error) {
        console.log(engine.name(),await regression.evaluate(async () => ({
          visibility:document.visibilityState, caches:await caches.keys(),
          workers:(await navigator.serviceWorker.getRegistrations()).map(r=>[r.scope,r.active?.state,r.installing?.state])
        })),errors);
        throw error;
      }
      const checks = await regression.evaluate(repairs);
      assert.ok(Object.values(checks).every(Boolean), JSON.stringify(checks));
      await regression.evaluate(()=>localStorage.setItem('rainletter.weather','{"cell":"legacy"}'));
      await regression.reload();
      await ready(regression);
      const retention = await regression.evaluate(weatherRetention);
      assert.ok(Object.values(retention).every(Boolean),JSON.stringify(retention));
      await regression.close();
      for (const look of ['classic','new']) for (const lang of ['en','de']) {
        const place = await ctx.newPage();
        const w = lang==='en' ? t : JSON.parse(readFileSync(new URL('../locales/de.json',import.meta.url))).words;
        await place.goto(base+'?look='+look+'&lang='+lang);
        await ready(place);
        assert.equal(await place.getAttribute('html','lang'),lang);
        await place.check('input[value=place]');
        await place.fill('#message','Coordinates ☔');
        await place.fill('#lat','.537');
        await place.fill('#lon','-.125');
        const saving = place.waitForEvent('download');
        await place.click('#saveFile');
        const path = await (await saving).path();
        for (const id of ['lat','lon','message']) await place.fill('#'+id,'');
        await place.setInputFiles('#file',path);
        await place.waitForFunction(()=>document.querySelector('#fileStatus').textContent);
        assert.equal(await place.textContent('#fileStatus'),w.loaded);
        assert.equal(await place.inputValue('#lat'),'.537');
        assert.equal(await place.inputValue('#lon'),'-.125');
        assert.equal(await place.inputValue('#message'),'Coordinates ☔');
        for (const paste of [false,true]) {
          for (const [id,value] of [['lat','2,5'],['lon','-7,4'],['days','26,5']]) {
            await place.fill('#'+id,'');
            if (paste) await place.keyboard.insertText(value);
            else await place.keyboard.type(value);
          }
          await place.click('#make');
          assert.equal(await place.isVisible('#send'),false);
          assert.equal(await place.textContent('#error'),w.explainDays);
          await place.fill('#days','26');
          const start = await place.evaluate(()=>Date.now());
          await place.click('#make');
          const letter = readLink(await place.inputValue('#url'));
          assert.deepEqual(letter.place,[2.5,-7.4]);
          const made = letter.until - 26*86400000;
          assert(made>=start && made<=await place.evaluate(()=>Date.now()));
          await place.keyboard.press('Escape');
        }
        for (const [id,invalid] of [['lon','180,1'], ['lat','-90,1'], ['lat','2,5.7']]) {
          await place.fill('#'+id,invalid);
          await place.click('#make');
          assert.equal(await place.textContent('#error'),w.badPlace);
          assert.equal(await place.isVisible('#send'),false);
          await place.fill('#'+id,'0');
        }
        await place.close();
      }
      await ctx.clearCookies();
      const custom = await ctx.newPage();
      await custom.goto(base);
      await ready(custom);
      const literal = '☔ مرحبا <img src=x onerror=alert(1)>';
      await custom.fill('#message',literal);
      await custom.click('#personal summary');
      for(const name of ['paper','seal','hand']) await custom.selectOption('#'+name,'2');
      await custom.focus('#pad');
      for(const key of ['Space','ArrowUp','ArrowRight','Space']) await custom.keyboard.press(key);
      await custom.check('input[value=warm]');
      const saving = custom.waitForEvent('download');
      await custom.click('#saveFile');
      const path = await (await saving).path();
      const draft = JSON.parse(readFileSync(path,'utf8'));
      assert.equal(draft.drawing.length,6);
      assert.equal(draft.text,literal);
      await custom.click('#erase');
      await custom.click('#undo');
      await custom.fill('#message','Different');
      await custom.setInputFiles('#file',path);
      await custom.waitForFunction(msg=>document.querySelector('#message').value===msg,literal);
      await custom.reload();
      await ready(custom);
      await custom.click('#make');
      const styled = await custom.inputValue('#url');
      const opened = readLink(styled);
      assert.deepEqual(opened.drawing,draft.drawing);
      for(const name of ['paper','seal','hand']) assert.equal(opened[name],2);
      await custom.evaluate(() => { window.print = ()=>{}; });
      await custom.click('#print');
      assert((await custom.getAttribute('#card path','d')).length > 500);
      assert.equal(await custom.innerText('#card h2'), t.sealed.warm);
      const recipient = await ctx.newPage();
      await recipient.goto(styled);
      await recipient.evaluate(() => {
        window.fetch = async () => new Response(JSON.stringify({ current:{ time:new Date().toISOString().slice(0,16),temperature_2m:20,weather_code:1,is_day:1 } }));
      });
      await recipient.selectOption('#city',{label:'Madrid'});
      await recipient.click('#look');
      await recipient.waitForSelector('#inkRead');
      assert.equal(await recipient.textContent('#opened .prose'),literal);
      await recipient.close();
      await custom.close();
      const marked = await ctx.newPage();
      await marked.goto(base);
      await ready(marked);
      await marked.goto(base+'?pseudo=1');
      await ready(marked);
      await marked.click('#see');
      assert.match(await marked.textContent('#preview .prose'),/^⟦[\s\S]+⟧$/);
      await marked.click('#about');
      assert.match(await marked.textContent('#infoTitle'),/^⟦.+⟧$/);
      await marked.close();
      const editor = await ctx.newPage();
      await editor.goto(base);
      await ready(editor);
      for (const width of [1440, 360, 390]) {
        await editor.setViewportSize({ width, height: width > 600 ? 960 : 844 });
        assert.ok(await editor.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      }
      await editor.click('#see');
      assert.equal(await editor.textContent('#preview .prose'), t.exampleBody);
      await editor.click('#see');
      await editor.click('#reset');
      await editor.click('#make');
      assert.equal(await editor.textContent('#error'), t.empty);
      await editor.fill('#message', chinese + '💌');
      await editor.click('#make');
      assert.equal(await editor.isVisible('#send'), false);
      assert.equal(await editor.inputValue('#message'), chinese + '💌');
      await editor.fill('#message', chinese);
      await editor.fill('#days', '0');
      await editor.click('#make');
      assert.equal(await editor.textContent('#error'), t.explainDays);
      await editor.fill('#days', '31');
      await editor.reload();
      await ready(editor);
      assert.equal(await editor.inputValue('#message'), chinese);
      assert.equal(await editor.inputValue('#days'), '31');
      await editor.focus('#make');
      await editor.keyboard.press('Enter');
      await editor.click('#copy');
      const link = await editor.evaluate(() => window.copiedText);
      assert.equal(readLink(link).text, chinese);
      assert.ok(link.length <= 3500);
      assert.equal(await editor.evaluate(() => mock.calls.length), 0);
      await editor.keyboard.press('Escape');

      await editor.fill('#message', shuffled[0]);
      await editor.check('input[value="place"]');
      await editor.fill('#lat', '-37.8228511');
      await editor.fill('#lon', '144.9698001');
      await editor.click('#make');
      await editor.click('#copy');
      const dense = await editor.evaluate(() => window.copiedText);
      assert.equal(dense, await editor.getAttribute('#test', 'href'));
      assert.equal(readLink(dense).text, shuffled[0]);
      assert.ok(dense.length <= 3500);
      await editor.keyboard.press('Escape');

      async function reader(url) {
        const page = await ctx.newPage();
        await page.goto(url);
        await page.waitForSelector('#reader');
        assert.equal(await page.evaluate(() => mock.calls.length), 0);
        return page;
      }
      const stress = await reader(dense);
      await stress.evaluate(() => { mock.position = [-37.8228511, 144.9698001]; });
      await stress.click('#look');
      await stress.waitForSelector('#opened');
      assert.equal(await stress.textContent('#opened .prose'), shuffled[0]);
      await stress.close();

      const first = await reader(link);
      assert.equal(await first.textContent('#opened .prose'), '');
      await first.click('#look');
      assert.equal(await first.textContent('#answer'), t.denied);
      await first.selectOption('#city', { label: 'London' });
      await first.click('#look');
      await first.waitForFunction(() => mock.calls.length === 1 && !document.querySelector('#look').disabled);
      assert.equal(await first.isVisible('#opened'), false);
      const request = new URL(await first.evaluate(() => mock.calls[0]));
      assert.deepEqual([request.searchParams.get('latitude'), request.searchParams.get('longitude')], roundedPlace([51.51, -.13]));
      assert.equal(request.hash, '');
      assert.deepEqual([...request.searchParams.keys()].sort(), ['current', 'latitude', 'longitude']);
      await first.click('#look');
      assert.equal(await first.evaluate(() => mock.calls.length), 1);
      await first.evaluate(() => { mock.position = [34.56789, 44.67891]; mock.weather = 'storm'; });
      await first.selectOption('#city', { value: '' });
      await first.click('#look');
      await first.waitForSelector('#opened');
      assert.equal(await first.textContent('#opened .prose'), chinese);
      const gps = new URL(await first.evaluate(() => mock.calls[1]));
      assert.deepEqual([gps.searchParams.get('latitude'), gps.searchParams.get('longitude')], roundedPlace([34.56789,44.67891]));
      await first.reload();
      await first.waitForSelector('#opened');
      assert.equal(await first.evaluate(() => mock.calls.length), 0);

      const text = 'أهلاً 🌧️\n<em>大雨</em>';
      const until = Date.now() + 600000;
      const snow = await reader(makeLink(base, { key: 'snow', text, until }));
      await snow.selectOption('#city', { label: 'Oslo' });
      await snow.evaluate(() => { mock.weather = 'offline'; });
      await snow.click('#look');
      assert.equal(await snow.textContent('#answer'), t.skyFailed);
      await snow.evaluate(() => { mock.weather = 'snow'; });
      await snow.click('#look');
      await snow.waitForSelector('#opened');
      assert.equal(await snow.textContent('#opened .prose'), text);
      assert.equal(await snow.locator('#opened em').count(), 0);

      const visit = await reader(makeLink(base, { key: 'place', text, until, place: [0,0] }));
      const latitude = metres => metres / 6371000 * 180 / Math.PI;
      await visit.evaluate(lat => { mock.position = [lat,0,4]; },latitude(100.1));
      await visit.click('#look');
      assert.equal(await visit.isVisible('#opened'), false);
      assert.equal(await visit.textContent('#answer'), t.away.replace('{metres}','101'));
      await visit.evaluate(lat => { mock.position = [lat,0,100.1]; },latitude(100));
      await visit.click('#look');
      assert.equal(await visit.textContent('#answer'), t.inaccurate);
      await visit.evaluate(() => { mock.position[2] = 100; });
      await visit.click('#look');
      await visit.waitForSelector('#opened');
      assert.equal(await visit.evaluate(() => mock.calls.length), 0);

      const moon = await reader(makeLink(base, { key: 'moon', text, until: Date.UTC(2035,3,1) }));
      await moon.evaluate(() => { Date.now = () => Date.UTC(2027,0,21,12); });
      await moon.click('#look');
      assert.equal(await moon.isVisible('#opened'), false);
      await moon.evaluate(() => { Date.now = () => Date.UTC(2027,0,22,12); });
      await moon.click('#look');
      await moon.waitForSelector('#opened');
      assert.equal(await moon.evaluate(() => mock.calls.length), 0);
      const late = await reader(makeLink(base, { key: 'rain', text, until: 1 }));
      await late.waitForSelector('#opened');
      const damaged = await reader(link.slice(0, -1));
      await damaged.waitForSelector('#broken');
      // WebKit suspends requestAnimationFrame on a background reader tab.
      await first.bringToFront();
      try {
        await first.waitForFunction(() => !!navigator.serviceWorker.controller, null, {polling:100});
      } catch (error) {
        console.log(engine.name(), await first.evaluate(async () => ({
          visibility: document.visibilityState, caches: await caches.keys(),
          workers: (await navigator.serviceWorker.getRegistrations()).map(r => [r.scope, r.active?.state, r.installing?.state]),
          controlled: !!navigator.serviceWorker.controller
        })),errors);
        throw error;
      }
      await ctx.setOffline(true);
      await first.reload();
      await first.waitForSelector('#opened');
      assert.equal(await first.textContent('#opened .prose'), chinese);
      await ctx.setOffline(false);
      assert.deepEqual(errors, []);
      console.log(engine.name(), 'writer, four keys, denial, caching, fallback, persistence and offline reload passed');
    } finally { await browser.close(); }
  }
} finally { server.close(); }
