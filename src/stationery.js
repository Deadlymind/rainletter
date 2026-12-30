import { inkLimit, keys, validInk } from './letter.js';

const $ = id => document.getElementById(id);
const features = ['paper', 'seal', 'hand'];
const seals = ['envelope.svg', 'heart.svg', 'leaf.svg'];

export function decorate(letter) {
  for (const name of features) document.body.dataset[name] = letter[name] || 0;
  const src = seals[letter.seal || 0];
  if ($('envelope').getAttribute('src') !== src) $('envelope').src = src;
  $('cardSeal').src = src;
}

export function draw(canvas, ink, cursor) {
  const c = canvas.getContext('2d');
  c.clearRect(0, 0, 510, 256);
  c.save();
  c.scale(2,2);
  c.strokeStyle = '#193e66';
  c.lineWidth = 2.3;
  c.lineCap = c.lineJoin = 'round';
  c.beginPath();
  let start = true;
  for (let i = 0; i < ink.length;) {
    if (ink[i] === 255) { i++; start = true; }
    const x = ink[i++], y = ink[i++];
    if (start) { c.moveTo(x,y); c.lineTo(x+.01,y); start = false; }
    else c.lineTo(x,y);
  }
  c.stroke();
  if (cursor) {
    c.beginPath();
    c.arc(cursor.x,cursor.y,4,0,2*Math.PI);
    c.strokeStyle = cursor.pen ? '#bd1717' : '#455269';
    c.stroke();
  }
  c.restore();
}

export function stationery(t, update, remember) {
  const canvas = $('pad'), preview = $('inkPreview');
  for (const name of features) {
    t[name+'Names'].forEach((label, i) => $(name).add(new Option(label,i)));
  }
  let ink = [], pointer = null;
  let cursor = { x:127, y:64, pen:false };
  function refresh() {
    draw(canvas,ink,canvas.matches(':focus-visible') ? cursor : null);
    preview.hidden = !ink.length;
    if (ink.length) draw(preview,ink);
    $('undoStroke').disabled = $('erase').disabled = !ink.length;
    $('inkStatus').textContent = ink.length + 2 > inkLimit ? t.full : '';
  }
  function point(x,y,first) {
    x = Math.max(0,Math.min(254,Math.round(x)));
    y = Math.max(0,Math.min(127,Math.round(y)));
    if (!first && ink.length && Math.hypot(x-ink.at(-2), y-ink.at(-1)) < 2.5) return;
    const mark = first && ink.length ? [255,x,y] : [x,y];
    if (mark.length + ink.length > inkLimit) { $('inkStatus').textContent = t.full; return; }
    ink.push(...mark);
    refresh();
    update();
  }
  function move(event, first) {
    const rect = canvas.getBoundingClientRect();
    point((event.clientX-rect.left)*255/rect.width, (event.clientY-rect.top)*128/rect.height, first);
  }
  canvas.onpointerdown = e => {
    if (pointer !== null || e.button !== 0) return;
    pointer = e.pointerId;
    canvas.setPointerCapture(pointer);
    cursor.pen = false;
    move(e,true);
  };
  canvas.onpointermove = e => { if (pointer === e.pointerId) move(e,false); };
  canvas.onlostpointercapture = () => { pointer = null; };
  canvas.onfocus = refresh;
  canvas.onblur = () => { cursor.pen = false; refresh(); };
  canvas.onkeydown = event => {
    const delta = {ArrowUp:[0,-4],ArrowDown:[0,4],ArrowRight:[4,0],ArrowLeft:[-4,0]}[event.key];
    const toggle = event.key === ' ' || event.key === 'Enter';
    if (!delta && !toggle) return;
    event.preventDefault();
    if (toggle) cursor.pen = !cursor.pen;
    else {
      cursor.x = Math.min(254,Math.max(0,cursor.x+delta[0]));
      cursor.y = Math.min(127,Math.max(0,cursor.y+delta[1]));
    }
    if (cursor.pen) point(cursor.x,cursor.y,toggle);
    refresh();
  };
  function remove(lastOnly) {
    remember();
    ink = lastOnly ? ink.slice(0,Math.max(0,ink.lastIndexOf(255))) : [];
    cursor.pen = false;
    refresh();
    update();
  }
  $('erase').onclick = () => remove(false);
  $('undoStroke').onclick = () => remove(true);
  return {
    read() {
      const data = {};
      for (const name of features) if (+$(name).value) data[name] = +$(name).value;
      if (ink.length) data.drawing = ink.slice();
      return data;
    },
    set(data) {
      for (const name of features) $(name).value = [1,2].includes(data?.[name]) ? data[name] : 0;
      ink = validInk(data?.drawing) ? data.drawing.slice() : [];
      cursor.pen = false;
      refresh();
    },
  };
}

export function readDraft(source) {
  const value = JSON.parse(source);
  // Drafts may contain unfinished edits (for example "-." or "2,"). Keep
  // the exact single-line field text. Only a finished link needs numbers.
  const valid = value?.rainletter === 1 && typeof value.text === 'string' && !/[\ud800-\udfff]/u.test(value.text)
    && keys.includes(value.key) && typeof value.example === 'boolean'
    && ['days','lat','lon'].every(field => typeof value[field] === 'string'
      && !/[\r\n\ud800-\udfff]/u.test(value[field]))
    && features.every(name => value[name] === undefined || [0,1,2].includes(value[name]))
    && (value.drawing === undefined || validInk(value.drawing));
  if (!valid) throw new RangeError('Draft');
  delete value.previous;
  return value;
}
export function draftFiles(t, read, apply) {
  const file = $('file'), feedback = $('fileStatus');
  $('saveFile').onclick = () => {
    const data = new Blob([JSON.stringify({rainletter:1,...read()})], {type:'application/json'});
    if (data.size > 1024*1024) { feedback.textContent = t.fileLimit; return; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(data);
    a.download = 'rainletter.json';
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),10000);
    feedback.textContent = t.filePrivate;
  };
  $('loadFile').onclick = () => file.click();
  let request = 0;
  async function load(source) {
    const id = ++request;
    try {
      if (!source || source.size > 1024*1024) throw new Error();
      const data = readDraft(new TextDecoder('utf-8',{fatal:true}).decode(await source.arrayBuffer()));
      if (id !== request) return;
      apply(data);
      feedback.textContent = t.loaded;
    } catch { if (id === request) feedback.textContent = t.fileError; }
  }
  file.onchange = () => { if (file.files.length) load(file.files[0]); file.value = ''; };
  for (const type of ['dragover','drop']) document.addEventListener(type, event => {
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    if (type === 'drop') load(event.dataTransfer.files.length === 1 && event.dataTransfer.files[0]);
  });
}
