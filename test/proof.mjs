import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { keys, makeLink, readLink } from '../src/letter.js';
import { weatherOpens } from '../src/weather.js';
import * as prose from './letters.mjs';

const weather = JSON.parse(readFileSync(new URL('weather.json', import.meta.url), 'utf8').trim());
const base = 'https://letters.example.org/letters/rainletter/';
const until = Date.UTC(2027, 2, 27, 16, 45, 33, 321);
const place = [-37.8228511, 144.9698001];
const texts = new Set();
function check(letter) {
  const link = makeLink(base + '?discard#discard', letter);
  assert.ok(link.startsWith(base + '#'));
  assert.match(link.slice(base.length + 1), /^[A-Za-z0-9_-]+$/);
  assert.deepEqual(readLink(link), letter);
  assert.throws(() => readLink(link.slice(0, -1)));
  texts.add(letter.text);
  return link.length;
}

// Whole original letters including line breaks. No padding or repeated blocks.
for (const [language, text] of Object.entries(prose)) {
  assert.equal([...text].length, 1500);
  const size = check({ text, key: 'place', place, until });
  console.log(language, 'different characters:', new Set(text).size, 'complete link:', size);
  assert.ok(size <= 3500);
}

let seed = 587;
function random(n) {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return Math.floor(n * seed / 2 ** 32);
}
const samples = [
  'تحت المطر', '春天的第一封信', 'नमस्ते दुनिया', 'เสียงฝน', 'በዝናብ', '안녕하세요',
  'חג שמח', 'ა ბ გ დ ე ვ ზ თ ი', 'Здравствуй', 'ঢাকা', 'いつかまた', 'Αθήνα',
  '👩🏾‍🚀🪼🌧️🏴‍☠️', '🇧🇷 🌈 ⛈️', '⠙⠗⠑⠁⠍', '𐀀𐀁', 'é e\u0301', ' \t\n\r\n ',
  '\uFEFF\0\u2028\u2029\u200f', '<a href="#?/&">🦉</a>', '\u{10ffff}',
  ...Object.values(prose).flatMap(text => text.split('\n').filter(Boolean)),
].map(line => [...line]);
for (let i = 0; i < 497; i++) {
  const count = i < 20 ? i + 1 : 10 + random(1491);
  const chars = [...String(i)];
  while (chars.length < count) {
    const block = samples[random(samples.length)];
    chars.push(...block.slice(0, count - chars.length));
  }
  const key = keys[i % keys.length];
  check({ text: chars.join(''), key, until: until + i, ...(key === 'place' ? { place } : {}) });
}
assert.equal(texts.size, 500);
for (const text of ['', ' \n\t', '雪'.repeat(1501), '🦉'.repeat(1501), '\ud800']) {
  assert.throws(() => makeLink(base, { text, key: 'rain', until }));
}
for (const [type, answer] of Object.entries(weather)) {
  assert.equal(weatherOpens('rain', answer), ['rain', 'drizzle', 'storm'].includes(type));
  assert.equal(weatherOpens('snow', answer), type === 'snow');
}
assert.throws(() => weatherOpens('rain', {}));
console.log(texts.size, 'distinct letters, 500 short links rejected after damage, 12 weather checks passed');
