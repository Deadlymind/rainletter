import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { serve } from '../tools/serve.mjs';

const worker = readFileSync(new URL('../sw.js',import.meta.url),'utf8');
const files = JSON.parse(worker.match(/const files = (\[[^;]+\]);/)[1]);
const server = serve(0,{localOnly:true});
try {
  await once(server,'listening');
  const root = 'http://127.0.0.1:'+server.address().port;
  for (const path of ['/','/?look=new','/404.html','/404.html?look=new',...files]) {
    const response = await fetch(root+path,{credentials:'omit'});
    assert.equal(response.status,200,path);
    const body = Buffer.from(await response.arrayBuffer());
    if (files.includes(path)) assert.ok(body.equals(readFileSync(new URL('..'+path,import.meta.url))),path);
    else assert.equal(body.toString().includes('data-look="new"'),path.includes('look=new'),path);
  }
  assert.ok(files.includes('/src/new/stamp.svg'));
  const missing = await fetch(root+'/missing',{headers:{cookie:'loadout-look=new'}});
  assert.equal(missing.status,404);
  assert.match(await missing.text(), /data-look="new"/);
  console.log('All',files.length,'static worker assets and four pages returned the intended content.');
} finally { server.close(); }
