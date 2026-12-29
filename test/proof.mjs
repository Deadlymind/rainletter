import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { keys, makeLink, readLink, limit, denseRadix, fragmentRadix } from '../src/letter.js';
import { weatherOpens } from '../src/weather.js';
import * as prose from './letters.mjs';
import { sample, shuffled } from './han.mjs';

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
console.log(texts.size, 'distinct letters, 500 truncated links rejected, 12 weather checks passed');

// Static fixtures from v1 cover both UTF-8 and the packed dictionary.
for (const [hash, text] of [
  ['AQdCekh-D9CQAMBC6VMvUf0jQGIfCJo4JQrml6fpk77mjqVXocPN', '旧链接'],
  ['AQNCekh-D9CQAMBC6VMvUf0jQGIfCJo4JQoMgAXFbqAtdJC4', '雪'.repeat(100)],
]) assert.deepEqual(readLink(base + '#' + hash), { text, key: 'place', place, until });
for (const unit of ['A', '雪', '💌']) {
  const repeated = { text: unit.repeat(1500), key: 'snow', until };
  assert.deepEqual(readLink(makeLink(base, repeated)), repeated);
}

// A v2 link contains the base, '#', a version digit, the dense text and
// 39 metadata digits. Freeze both radices to protect previously sent links.
assert.equal(denseRadix, 21303n);
assert.equal(fragmentRadix, 80n);
const available = 3500 - base.length - 1 - 1 - 39;
assert.ok(2n * denseRadix ** BigInt(limit) < fragmentRadix ** BigInt(available));
console.log('Dense alphabet:', Number(denseRadix), 'symbols fit', available, 'fragment digits at maximum length');

let largest = 0, cases = 0;
function stress(text, key = 'place') {
  const letter = { text, key, until, ...(key === 'place' ? { place } : {}) };
  const url = makeLink(base + '?discard#discard', letter);
  assert.equal(base.length, 47);
  assert.ok(url.startsWith(base + '#') && url.length <= 3500);
  assert.equal(new URL(url).href, url);
  assert.deepEqual(readLink(url), letter);
  assert.throws(() => readLink(url.slice(0, -1)));
  assert.throws(() => readLink(url + 'X'));
  for (const i of [base.length + 1, Math.floor(url.length / 2), url.length - 23, url.length - 1]) {
    const damaged = url.slice(0, i) + (url[i] === 'A' ? 'B' : 'A') + url.slice(i + 1);
    assert.throws(() => readLink(damaged));
  }
  largest = Math.max(largest, url.length);
  cases++;
  return url;
}
const hanText = fn => Array.from({ length: 1500 }, (_, i) => String.fromCharCode(fn(i))).join('');
stress(hanText(i => 0x4e00 + i));
stress(hanText(i => 0x9fff - i));
stress(hanText(i => 0x4e00 + i * 12));
const seen = new Set();
for (const text of shuffled) {
  assert.equal(new Set(text).size, 1500);
  for (const char of text) {
    assert.ok(char >= '\u4e00' && char <= '\u9fff');
    seen.add(char);
  }
  const url = stress(text);
  assert.match(url, /[a-zA-Z0-9]$/);
  assert.ok(!url.includes('%'));
}
assert.equal(seen.size, 0x5200);
for (let i = 0; i < 4; i++) stress(hanText(() => 0x4e00 + sample(0x5200)));
const punctuation = '一一\t\n\r A-Z 8? & # /，。：！！　“舞”……—‘雪’、‧\u00a0\uff65';
stress(punctuation + shuffled[1].slice(punctuation.length));
stress(shuffled[3].slice(0, 1499));
for (const key of keys.slice(0, 3)) stress(shuffled[2], key);
console.log(cases, 'additional dense cases, complete Han block coverage, maximum URL:', largest);
