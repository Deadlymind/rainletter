import { centres } from './centres.js';

const pack = await globalThis.loadoutWords;
export const locale = pack?.lang ?? 'en';
const table = pack?.words ?? (await import('./english.js')).words;
const pseudo = typeof location !== 'undefined' && new URL(location.href).searchParams.get('pseudo') === '1';
function mark(value) {
  if (typeof value === 'string') return '⟦'+value+'⟧';
  if (Array.isArray(value)) return value.map(mark);
  return Object.fromEntries(Object.entries(value).map(([key,v])=>[key,mark(v)]));
}
export const words = pseudo ? mark(table) : table;
for (const [path,variants] of Object.entries(pack?.forms ?? {})) {
  const group = path.split('.')[0];
  Object.assign(words[group],pseudo ? mark(variants) : variants);
}
export const cities = centres.map((point,i)=>[words.cities[i], ...point]);
const number = new Intl.NumberFormat(locale);
const forms = new Intl.PluralRules(locale);
const coordinate = new Intl.NumberFormat(locale,{minimumFractionDigits:6,maximumFractionDigits:6,useGrouping:false});
const list = new Intl.ListFormat(locale,{type:'unit',style:'short'});

export function format(pattern, fields) {
  return pattern.replace(/\{(\w+)\}/g, (_,key) => {
    if (!Object.hasOwn(fields,key)) throw new RangeError('Missing slot '+key);
    const value = fields[key];
    if (typeof value !== 'number') return String(value);
    const text = number.format(value);
    return ['ar','ur'].includes(locale) ? '\u2066'+text+'\u2069' : text;
  });
}
export function plural(phrases,count) {
  return format(phrases[forms.select(count)] ?? phrases.other,{count});
}
export function position(place) {
  return '\u2066'+list.format(place.map(value => coordinate.format(value)))+'\u2069';
}
export function localise() {
  for (const [attr,property] of [['t','textContent'],['content','content'],['alt','alt'],['placeholder','placeholder']]) {
    for (const el of document.querySelectorAll('[data-'+attr+']')) {
      const value = el.dataset[attr].split('.').reduce((from,key)=>from[key],words);
      if (typeof value !== 'string') throw new RangeError('Missing text '+el.dataset[attr]);
      el[property] = value;
    }
  }
  const home = new URL('https://rainletter.deadlymind.com/');
  if (document.documentElement.dataset.look === 'new') home.searchParams.set('look','new');
  if (locale !== 'en') home.searchParams.set('lang',locale);
  if (document.body.classList.contains('notFound')) {
    document.title = words.missing;
    document.querySelector('a').href = home.pathname+home.search;
    return;
  }
  if (locale !== 'en') document.title = words.title+' · '+words.description;
  document.querySelector('link[rel=canonical]').href = home.href;
  document.querySelector('meta[property="og:url"]').content = home.href;
  for (const el of document.querySelectorAll('meta[property="og:title"],meta[name="twitter:title"]')) el.content = document.title;
  const art = locale === 'en' ? 'share.jpg' : 'social/'+locale+'.jpg';
  for (const el of document.querySelectorAll('meta[property="og:image"],meta[name="twitter:image"]')) el.content = new URL(art,home).href;
  for (const el of document.querySelectorAll('a.brand, a[data-t="write"]')) el.href = home.pathname+home.search;
}
