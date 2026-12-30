import { words as t, cities, locale, format, plural, position, localise } from './words.js';
import { keys, makeLink, readLink, limit } from './letter.js';
import { weatherKey, weatherOpens } from './weather.js';
import { day, nextMoon, metres, checkSky, atSunset } from './sky.js';
import { symbol, landscape } from './art.js';
import { mountFrame, shareURL, modern } from './frame.mjs';
import { stationery, draw, draftFiles, decorate } from './stationery.js';
import { renderCard } from './card.js';
import { keepView, takeView } from './view.js';
import { decimal } from './numbers.js';

const $ = selector => document.querySelector(selector);
const date = ms => new Date(ms).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
const moonDate = ms => format(t.waiting.moon, {date:new Date(ms).toLocaleDateString(locale, { dateStyle:'long' })});
const nearby = () => new Promise((resolve, reject) => {
  if (!navigator.geolocation) return reject();
  navigator.geolocation.getCurrentPosition(
    ({ coords: { latitude, longitude, accuracy } }) => resolve({ point: [latitude, longitude], accuracy }),
    reject, { timeout: 12000, maximumAge: 0, enableHighAccuracy: true });
});
const chooseCity = key => !['moon','place'].includes(key);
let pending = false;
const restored = takeView();
$('.skip').onclick = () => $('main').focus();
for (const el of document.querySelectorAll('canvas')) el.setAttribute('aria-label', t.drawing);

localise();
$('#about').ariaLabel = $('#about').title = t.about;
document.querySelectorAll('.dismiss').forEach(el => el.setAttribute('aria-label', t.close));
function info(about) {
  $('#info').dataset.topic = about ? 'about' : 'privacy';
  $('#infoTitle').textContent = about ? t.about : t.learn;
  const lines = about ? [...t.aboutSteps, ...t.details] : t.details;
  $('#infoText').replaceChildren(...lines.map(line => {
    const p = document.createElement('p');
    p.textContent = line;
    return p;
  }));
  $('#info').showModal();
  $('#info').scrollTop = 0;
}
$('#privacy').onclick = () => info(false);
$('#about').onclick = () => info(true);

let scene;
function sceneFor(key) {
  if (scene === key) return;
  scene = key;
  $('#caption').textContent = t.sealed[key];
  if (modern) {
    $('#scene').dataset.key = key;
    $('#postmark').innerHTML = symbol(key);
  } else $('#landscape').innerHTML = landscape(key);
}

function showLink(letter) {
  const link = makeLink(shareURL(), letter);
  const printable = link.length <= 2953;
  $('#print').hidden = !printable;
  $('#printHint').textContent = printable ? t.printHint : t.printLong;
  const prepare = () => renderCard(link,t.sealed[letter.key],format(t.deadline,{date:date(letter.until)}));
  $('#print').onclick = () => { if (prepare()) window.print(); };
  window.onbeforeprint = () => { if ($('#send').open && $('#card').hidden) prepare(); };
  $('#send').onclose = () => { $('#card').hidden = true; };
  $('#summary').textContent = format(t.summary,{key:t.sealed[letter.key],date:date(letter.until)});
  $('#local').hidden = !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  $('#longLink').hidden = link.length <= 3500;
  $('#test').href = $('#url').value = link;
  $('#url').onclick = () => $('#url').select();
  $('#copied').textContent = '';
  $('#copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(link);
      $('#copied').textContent = t.copied;
    } catch {
      $('#url').focus();
      $('#url').select();
      $('#copied').textContent = t.manual;
    }
  };
  $('#share').hidden = !navigator.share;
  $('#share').onclick = async () => {
    try { await navigator.share({ url: link }); }
    catch (error) { if (error.name !== 'AbortError') $('#copied').textContent = t.manual; }
  };
  $('#send').showModal();
  $('#send').scrollTop = 0;
}

function writer() {
  const form = $('#writer'), field = $('#message'), days = $('#days');
  const lat = $('#lat'), lon = $('#lon');
  const draftName = 'rainletter.draft';
  field.placeholder = t.placeholder;
  for (const key of keys) {
    const label = document.createElement('label');
    label.innerHTML = '<input type="radio" name="key" value="' + key + '">' + symbol(key) + '<span></span>';
    label.querySelector('span').textContent = t.key[key];
    $('.choices').append(label);
  }
  let example = true;
  let previous;
  let preview = !!restored?.preview;
  let finding = 0;
  const extras = stationery(t,update,()=>{ previous = snapshot(); });
  function fill(draft) {
    extras.set(draft);
    previous = draft?.previous;
    example = draft?.example ?? !draft?.text;
    field.value = example ? t.exampleBody : draft?.text ?? '';
    days.value = draft?.days ?? 30;
    form.elements.key.value = keys.includes(draft?.key) ? draft.key : 'rain';
    lat.value = draft?.lat ?? '';
    lon.value = draft?.lon ?? '';
  }
  try { fill(JSON.parse(sessionStorage.getItem(draftName))); } catch { fill(); }

  function snapshot() {
    return { text: field.value, example, days: days.value, key: form.elements.key.value, lat: lat.value, lon: lon.value, ...extras.read() };
  }
  draftFiles(t, snapshot, data => {
    const old = snapshot();
    fill(data);
    previous = old;
    finding++;
    $('#here').disabled = false;
    $('#status').textContent = '';
    update();
    field.focus();
  });
  function numbers(key) {
    const duration = decimal(days.value);
    const place = [decimal(lat.value), decimal(lon.value)];
    days.setCustomValidity(Number.isInteger(duration) && duration >= 1 && duration <= 3650 ? '' : t.explainDays);
    lat.setCustomValidity(key !== 'place' || Math.abs(place[0]) <= 90 ? '' : t.badPlace);
    lon.setCustomValidity(key !== 'place' || Math.abs(place[1]) <= 180 ? '' : t.badPlace);
    return { duration, place };
  }
  function update() {
    const draft = snapshot();
    decorate(draft);
    $('#card').hidden = true;
    $('#fileStatus').textContent = '';
    const key = form.elements.key.value;
    const text = field.value;
    // Count scalars without allocating an array for a very large paste.
    let length = 0;
    for (const _ of text) length++;
    const over = length > limit;
    $('#chars').textContent = format(t.counter,{count:length,limit});
    $('#chars').classList.toggle('error', over);
    $('#error').textContent = over ? plural(t.tooLong,length - limit) : '';
    $('#reset').textContent = example ? t.clear : text ? t.reset : t.restore;
    $('#unit').textContent = plural(t.days, numbers(key).duration);
    $('#coordinates').hidden = key !== 'place';
    $('#keyHint').textContent = t[key + 'Hint'] ?? '';
    $('#save').textContent = example ? t.example : t.saved;
    $('#undo').hidden = !previous;
    try {
      sessionStorage.setItem(draftName, JSON.stringify({ ...draft, previous }));
      pending = false;
    } catch { pending = true; $('#save').textContent = t.lost; }
    sceneFor(key);
    if (!text.trim() || over) preview = false;
    $('#view').hidden = preview;
    $('#preview').hidden = !preview;
    $('#preview .prose').textContent = preview ? text : '';
    $('#see').textContent = preview ? t.shut : t.preview;
    $('#see').disabled = !text.trim() || over;
  }
  form.oninput = event => {
    if (event.target === field) example = false;
    if (event.target === lat || event.target === lon || event.target.name === 'key') {
      finding++;
      $('#here').disabled = false;
      $('#status').textContent = '';
    }
    update();
  };
  $('#reset').onclick = () => {
    const replace = !example && field.value || extras.read().drawing;
    if (replace && !confirm(t.resetAsk)) return;
    if (replace || field.value && Object.keys(extras.read()).length) previous = snapshot();
    if (field.value) extras.set({});
    example = !field.value;
    field.value = example ? t.exampleBody : '';
    preview = false;
    update();
    field.focus();
  };
  $('#undo').onclick = () => {
    if (!previous) return;
    const current = snapshot();
    fill(previous);
    if (current.text && !current.example || current.drawing) previous = current;
    finding++;
    $('#here').disabled = false;
    $('#status').textContent = '';
    update();
    field.focus();
  };
  $('#see').onclick = () => {
    preview = !preview;
    update();
    if (preview) $('#preview .scroll').focus({ preventScroll: true });
  };
  $('#here').onclick = async () => {
    const request = ++finding;
    $('#here').disabled = true;
    $('#status').textContent = t.finding;
    try {
      const { point, accuracy } = await nearby();
      if (request !== finding) return;
      if (accuracy > 100) { $('#status').textContent = t.inaccurate; return; }
      lat.value = point[0].toFixed(6);
      lon.value = point[1].toFixed(6);
      $('#status').textContent = format(t.found,{value:Math.ceil(accuracy)});
      update();
    } catch { if (request === finding) $('#status').textContent = t.failedHere; }
    finally { if (request === finding) $('#here').disabled = false; }
  };
  function error(input, message) {
    $('#error').textContent = message;
    input.focus();
  }
  form.onsubmit = event => {
    event.preventDefault();
    const key = form.elements.key.value;
    const text = field.value;
    if (!text.trim()) return error(field, t.empty);
    if (text.length > limit * 2 || text.length > limit && [...text].length > limit) { field.focus(); return; }
    const { duration, place } = numbers(key);
    if (!days.validity.valid) return error(days, t.explainDays);
    const letter = { text, key, until: Date.now() + duration * day, ...extras.read() };
    if (key === 'place') {
      for (const input of [lat, lon]) {
        if (!input.validity.valid) return error(input, t.badPlace);
      }
      letter.place = place;
    }
    try { showLink(letter); }
    catch (e) { error(field, e.message === 'Drawing' ? t.inkLong : t.malformed); }
  };
  update();
  if (restored) {
    $('#personal').open = !!restored.personal;
    if (restored.link) {
      // Keep the exact original deadline and message, even for a sample
      // whose translation would otherwise change the shared link.
      try {
        const letter = readLink(restored.link);
        $('#make').focus({preventScroll:true});
        showLink(letter);
      } catch { /* An incomplete dialog state must never block editing. */ }
    }
  }
}

function reader() {
  $('#writer').hidden = true;
  $('#reader').hidden = false;
  $('#see').hidden = true;
  const title = $('#readerTitle');
  let letter;
  try { letter = readLink(location.href); }
  catch {
    sceneFor('rain');
    $('#caption').textContent = t.readerTitle;
    title.textContent = t.badLink;
    $('#locked').hidden = true;
    $('#broken').hidden = false;
    return;
  }
  const { key, place, until, text } = letter;
  decorate(letter);
  sceneFor(key);
  const inkId = letter.drawing ? '.' + location.hash.split('.')[0].slice(-7) : '';
  const id = 'rainletter.open.' + until + '.' + location.hash.slice(-7) + inkId;
  const look = $('#look'), answer = $('#answer'), city = $('#city');
  let opened = false, timer, request;
  function reveal(move = false) {
    if (opened) return;
    opened = true;
    clearTimeout(timer);
    request?.abort();
    $('#locked').hidden = true;
    $('#scene').hidden = true;
    $('main').className = 'delivered';
    $('#opened').hidden = false;
    title.textContent = t.open;
    $('#opened .prose').textContent = text;
    if (letter.drawing) {
      $('#inkRead').hidden = false;
      draw($('#inkRead'),letter.drawing);
    }
    try {
      localStorage.setItem(id, '1');
      $('#remember').textContent = t.remembered;
    } catch { $('#remember').textContent = t.notSaved; }
    if (move) title.focus();
  }
  function clock() {
    clearTimeout(timer);
    if (opened) return;
    const delay = until - Date.now();
    let saved = false;
    try { saved = localStorage.getItem(id) === '1'; } catch {}
    if (saved || delay <= 0) return reveal();
    if (delay > day * 3650 + 300000) $('#clockWarning').hidden = false;
    if (!document.hidden) timer = setTimeout(clock, Math.min(delay, 60000));
  }
  addEventListener('storage', clock);
  addEventListener('pageshow', clock);
  document.addEventListener('visibilitychange', clock);
  clock();
  if (opened) return;

  title.textContent = t.readerTitle;
  look.textContent = key === 'place' ? t.distance : t.read;
  $('#waiting').textContent = key === 'place' ? format(t.waiting.place,{point:position(place)})
    : key === 'moon' ? moonDate(nextMoon(Date.now()))
    : t.waiting[key];
  $('#deadline').textContent = format(t.deadline,{date:date(until)});
  $('#location').hidden = $('#weatherHint').hidden = !chooseCity(key);
  if (key === 'sunset') $('#weatherHint').textContent = t.localSky;
  city.add(new Option(t.current, ''));
  cities.forEach(([name], index) => city.add(new Option(name, String(index))));
  if (restored?.city && cities[restored.city]) city.value = restored.city;
  city.onchange = () => { answer.textContent = ''; };

  $('#check').onsubmit = async event => {
    event.preventDefault();
    if (look.disabled || opened) return;
    if (Date.now() >= until) return reveal(true);
    if (key === 'moon') {
      const now = Date.now(), full = nextMoon(now);
      if (full <= now) return reveal(true);
      answer.textContent = moonDate(full);
      return;
    }
    look.disabled = city.disabled = true;
    let timeout;
    try {
      let point;
      if (key === 'place' || city.value === '') {
        answer.textContent = t.finding;
        let fix;
        try { fix = await nearby(); }
        catch { answer.textContent = chooseCity(key) ? t.denied : t.noPosition; return; }
        if (opened) return;
        point = fix.point;
        if (key === 'place') {
          if (fix.accuracy > 100) { answer.textContent = t.inaccurate; return; }
          const distance = metres(point, place);
          if (distance <= 100) return reveal(true);
          answer.textContent = format(t.away,{metres:Math.ceil(distance)});
          return;
        }
      } else point = cities[Number(city.value)].slice(1);
      if (key === 'sunset') {
        if (atSunset(point)) return reveal(true);
        answer.textContent = t.waitingSunset;
        return;
      }
      answer.textContent = t.checking;
      request = new AbortController();
      timeout = setTimeout(() => request.abort(), 10000);
      const report = await checkSky(point, request.signal, key);
      if (weatherOpens(key, report.answer)) return reveal(true);
      if (key === 'clear' || key === 'warm') {
        answer.textContent = key === 'clear' ? t.nightWait : t.warmWait;
        return;
      }
      const time = new Date(report.at).toLocaleTimeString(locale, { timeStyle: 'short' });
      answer.textContent = format(t.report[weatherKey(report.answer)], {time});
    } catch (error) { answer.textContent = error.message === 'Weather time' ? t.stale : t.skyFailed; }
    finally { clearTimeout(timeout); look.disabled = city.disabled = false; }
  };
}

// Do not let a slow startup overwrite edits made before draft recovery.
$('#writer').removeAttribute('inert');
if (location.href.includes('#')) reader();
else writer();
$('main').hidden = false;
addEventListener('hashchange', () => {
  scrollTo(0, 0);
  location.reload();
});
mountFrame(t, {pending: () => pending});
keepView(restored, () => pending);
globalThis.loadoutShow?.();
