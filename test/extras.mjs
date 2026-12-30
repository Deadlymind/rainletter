import assert from 'node:assert/strict';
import * as links from '../src/letter.js';
import * as sky from '../src/sky.js';
import { weatherOpens } from '../src/weather.js';
import { shuffled } from './han.mjs';
import { readDraft } from '../src/stationery.js';
import { qr } from '../src/card.js';

const root = 'https://rainletter.deadlymind.com/';
const sample = {text:'雨 في الليل 🌷', until:1765215000000, key:'snow', paper:2, seal:2, hand:2};
const roundTrip = data => {
  const link = links.makeLink(root,data);
  assert.deepEqual(links.readLink(link),data);
  assert.throws(()=>links.readLink(link.slice(0,-1)));
  return link;
};
roundTrip(sample);
for(const key of ['rain','snow','moon','place','warm','clear','sunset']) {
  for(let i=0;i<27;i++) {
    const data = {text:'雨 🌦️',until:sample.until,key,...(key==='place'?{place:[-6.2,179.2]}:{})};
    for(const [name,n] of [['paper',i%3],['hand',Math.floor(i/3)%3],['seal',Math.floor(i/9)]]) if(n) data[name]=n;
    roundTrip(data);
    roundTrip({...data,drawing:[1,1,54,7,255,14,90,198,100]});
    if(i===26) assert.ok(roundTrip({...data,text:shuffled[1]}).length<=3500);
  }
}
for (const drawing of [[254],[255],[256,2],[22,250],[0,2,255],[15,10,255,255,2,3]]) {
  assert.throws(()=>links.makeLink(root,{...sample,drawing}));
}
const bad = roundTrip({...sample,drawing:[0,7,114,7]});
assert.throws(()=>links.readLink(bad.replace('#3A','#3B')));
assert.throws(()=>links.makeLink(root,{...sample,text:shuffled[0],drawing:Array(160).fill(2)}),/Drawing/);
const check=(key, data, expected) => assert.equal(weatherOpens(key,{current:{weather_code:0,...data}}),expected);
for(const [temp,is_day,yes] of [[19.99,1,false],[20,1,true],[24,0,false]])check('warm',{temperature_2m:temp,is_day},yes);
for(const [cloud_cover,is_day,yes] of [[0,0,true],[1,0,false],[0,1,false]]) check('clear',{cloud_cover,is_day},yes);
assert.throws(()=>check('warm',{temperature_2m:null,is_day:1},false));
assert.throws(()=>check('clear',{cloud_cover:-1,is_day:0},false));
for(const [lon,hour] of [[0,18],[90,12],[-90,0],[179,6]]) {
  const now = Date.UTC(2027,2,20,hour,30);
  assert(sky.atSunset([0,lon],now));
  for(const offset of [-12,-1,1]) assert(!sky.atSunset([0,lon],now+offset*3600000));
}
for(const lat of [89,-89]) for(let h=0;h<24;h++) assert(!sky.atSunset([lat,0],Date.UTC(2027,5,21,h)));
console.log('Seven keys × 27 combinations with and without sketches, dense letters, 8 weather cases, 64 sunset checks passed.');
assert.equal(qr('x'.repeat(2954)),null);
assert.equal(qr('x'.repeat(2953)).getModuleCount(),177);
const draft = {rainletter:1,text:'中文 <img>',example:false,days:'30',lat:'',lon:'',key:'rain'};
assert.deepEqual(readDraft(JSON.stringify(draft)),draft);
for (const [lat,lon] of [['.537','-1'],['-.537','.078'],['2,5','-7,4'],['-,537',',078']]) {
  const place = {...draft,key:'place',lat,lon};
  assert.deepEqual(readDraft(JSON.stringify(place)),place);
}
for(const change of [{text:5},{lat:{}},{lat:'4\n5'},{seal:4},{drawing:[1]},{key:'bad'},{rainletter:2}]) {
  assert.throws(()=>readDraft(JSON.stringify({...draft,...change})));
}
