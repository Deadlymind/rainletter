import { metres } from '../src/sky.js';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const index = readFileSync(new URL('../index.html', import.meta.url),'utf8');
const initial = !index.includes('<main hidden') && /<noscript[^>]*>[^<]+/.test(index) && index.includes('envelope.svg');
const failures = [];
for (const lat of [-80,-71,-28,5,31,45,67,85]) {
  for (const d of [99.9999,100,100.0001]) {
    const end = lat + (d / 6371000) * (180 / Math.PI);
    if ((metres([lat,0], [end,0]) <= 100) !== (d <= 100)) failures.push({lat,d});
  }
}
console.log({ initial, failures });
assert.ok(initial && !failures.length);
const { verifyReport } = await import('../src/sky.js');
const now = Date.UTC(2027, 1, 1, 3, 0);
for (const time of ['2027-02-01T02:29','2027-02-01T03:06','2027-02-29T03:00','bad',null,undefined]) {
  assert.throws(() => verifyReport({ current: { weather_code:61, time } }, now));
}
for (const time of ['2027-02-01T02:30','2027-02-01T03:05']) {
  verifyReport({ current: { weather_code:61, time } }, now);
}
