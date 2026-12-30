import { words as english } from './english.js';
import { centres } from './centres.js';

export const locale = 'en';
const pseudo = typeof location !== 'undefined' && new URL(location.href).searchParams.get('pseudo') === '1';
function mark(value) {
  if (typeof value === 'string') return '⟦'+value+'⟧';
  if (Array.isArray(value)) return value.map(mark);
  return Object.fromEntries(Object.entries(value).map(([key,v])=>[key,mark(v)]));
}
export const words = pseudo ? mark(english) : english;
export const cities = centres.map((point,i)=>[words.cities[i], ...point]);
const number = new Intl.NumberFormat(locale);
const forms = new Intl.PluralRules(locale);
const coordinate = new Intl.NumberFormat(locale,{minimumFractionDigits:6,maximumFractionDigits:6,useGrouping:false});
const list = new Intl.ListFormat(locale,{type:'unit',style:'short'});

export function format(pattern, fields) {
  return pattern.replace(/\{(\w+)\}/g, (_,key) => {
    if (!Object.hasOwn(fields,key)) throw new RangeError('Missing slot '+key);
    const value = fields[key];
    return typeof value === 'number' ? number.format(value) : String(value);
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
}
