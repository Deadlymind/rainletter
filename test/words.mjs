import { languages, loadPack } from '../tools/packs.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { words, cities, plural, format } from '../src/words.js';
const read = name => readFileSync(new URL('../'+name,import.meta.url),'utf8');
const lookup = path => path.split('.').reduce((obj,name) => obj[name],words);
for(const page of ['index.html','404.html','_new/index.html','_new/404.html']) {
  const html = read(page);
  for (const [,key,copy] of html.matchAll(/data-t="([\w.]+)"[^>]*>([^<]*)</g)) {
    assert.equal(typeof lookup(key),'string',key);
    if(copy) assert.equal(copy,lookup(key));
  }
  for (const [,key,copy] of html.matchAll(/data-content="(\w+)" content="([^"]+)"/g)) {
    assert.equal(copy,lookup(key));
  }
}
const manifest = JSON.parse(read('app.webmanifest'));
assert(!Object.hasOwn(manifest,'description'),'The shared install manifest must be language neutral.');
assert.equal(manifest.name,words.title);
assert.equal(manifest.short_name,words.title);
assert.equal(cities.length,words.cities.length);
assert.equal(plural(words.tooLong,1),'Remove 1 more character.');
assert.equal(plural(words.tooLong,1001),'Remove 1,001 more characters.');
assert.throws(()=>format(words.summary,{key:'Rain'}));
console.log('First paint and metadata agree with the English table.',cities.length,'cities.');
for (const code of languages.slice(1)) await loadPack(code);
console.log(languages.length,'languages checked for keys, slots, plurals and unexpected English.');
