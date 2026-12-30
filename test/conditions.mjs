import assert from 'node:assert/strict';
import { metres, nextMoon, roundedPlace } from '../src/sky.js';
import { weatherOpens } from '../src/weather.js';

for (const [key, codes] of Object.entries({
  rain: [51,53,55,56,57,61,63,65,66,67,80,81,82,95,96,97,99],
  snow: [71,73,75,77,85,86],
  dry: [0,1,2,3,45,48],
})) {
  for (const weather_code of codes) {
    for (const goal of ['rain','snow']) {
      assert.equal(weatherOpens(goal, { current: { weather_code } }), key === goal);
    }
  }
}

for (const angle of [0,12,48,76,89.1,90,-90]) {
  const point = [angle, 179.991];
  const rounded = roundedPlace(point).map(Number);
  assert.ok(Math.abs(rounded[1]) <= 180 && Math.abs(rounded[0]) <= 90);
  assert.ok(metres(point, rounded) < 4000);
}
for (const d of [99.9, 100, 100.1]) {
  const distance = metres([0,0], [d / 6371000 * 180 / Math.PI, 0]);
  assert.equal(distance,d);
  assert.equal(distance <= 100, d <= 100);
}
assert.ok(metres([0,179.9999],[0,-179.9999]) < 23);
process.env.TZ = 'UTC';
assert.equal(new Date(nextMoon(Date.UTC(2027,0,1))).toISOString(), '2027-01-22T00:00:00.000Z');
assert.equal(nextMoon(Date.UTC(2027,0,22,23)), Date.UTC(2027,0,22));
assert.ok(nextMoon(Date.UTC(2027,0,23)) > Date.UTC(2027,1,18));
console.log('Weather codes, rounded grid, distance boundary, and local full moon checks passed.');
