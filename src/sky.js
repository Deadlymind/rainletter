import { weatherKey, weatherOpens } from './weather.js';

export const day = 86400000;
const radians = Math.PI / 180;
const sin = angle => Math.sin(angle * radians);

// Low-precision ecliptic longitudes from the original moon model.
function phase(ms) {
  const days = ms / day - 10957.5;
  const s = 357.529 + .98560028 * days;
  const sun = 280.459 + .98564736 * days + 1.915 * sin(s) + .02 * sin(2*s);
  const l = 218.316 + 13.176396 * days;
  const m = 134.963 + 13.064993 * days;
  const f = 93.272 + 13.22935 * days;
  const e = 297.85 + 12.190749 * days;
  const moon = l + 6.289*sin(m) + 1.274*sin(2*e-m) + .658*sin(2*e) + .214*sin(2*m)
    - .186*sin(s) - .114*sin(2*f) + .059*sin(2*e-2*m) + .057*sin(2*e-s-m)
    + .053*sin(2*e+m) + .046*sin(2*e-s);
  return ((moon - sun) % 360 + 360) % 360;
}

export function nextMoon(ms) {
  const local = new Date(ms);
  local.setHours(0, 0, 0, 0);
  for (let i = 0; i < 32; i++) {
    const start = local.getTime();
    local.setDate(local.getDate() + 1);
    if (phase(start) <= 180 && phase(local.getTime()) > 180) return start;
  }
  throw new RangeError('Invalid date');
}

export function metres([lat, lon], [otherLat, otherLon]) {
  const a = sin((lat-otherLat)/2) ** 2 +
    Math.cos(lat*radians) * Math.cos(otherLat*radians) * sin((lon-otherLon)/2) ** 2;
  // Round below a micrometre to avoid rejecting a spherical destination at exactly 100 m.
  return Math.round(1e6 * 12742000 * Math.asin(Math.sqrt(Math.min(1, a)))) / 1e6;
}

// Same low-precision sun as the lunar model. A sunset is a downward
// crossing of −0.833° (upper edge and approximate refraction). Work in UTC
// so that changing the phone's time zone does not move the sun.
export function atSunset([lat, lon], now = Date.now()) {
  const cos = x => Math.cos(x * radians);
  function above(ms) {
    const d = ms / day - 10957.5;
    const m = 357.529 + .98560028 * d;
    const lambda = 280.459 + .98564736 * d + 1.915 * sin(m) + .02 * sin(2*m);
    const tilt = 23.439 - 0.00000036 * d;
    const h = 280.46061837 + 360.98564736629 * d + lon;
    const z = sin(lat)*sin(tilt)*sin(lambda)
      + cos(lat)*(cos(h)*cos(lambda) + sin(h)*cos(tilt)*sin(lambda));
    return z > sin(-.833);
  }
  let previous = above(now - 3600000);
  for (let minutes = 59; minutes >= 0; minutes--) {
    const current = above(now - minutes*60000);
    if (previous && !current) return true;
    previous = current;
  }
  return false;
}

// About five kilometres between grid centres in each direction, including at high latitudes.
export function roundedPlace([lat, lon]) {
  const latitude = Math.round(lat * 4004 / 180) * 180 / 4004;
  const rows = Math.max(1, Math.round(8008 * Math.cos(latitude * radians)));
  const longitude = ((Math.round(lon * rows / 360) * 360 / rows + 540) % 360) - 180;
  return [Math.max(-90, Math.min(90, latitude)).toFixed(4), longitude.toFixed(4)];
}

const fresh = 5 * 60 * 1000;
// Keep one report in this page only. A failed refresh must never leave
// approximate coordinates on disk or make an expired answer reusable.
let last, expiry;
function forgetWeather() {
  clearTimeout(expiry);
  last = undefined;
}
if (typeof window !== 'undefined') window.addEventListener('pagehide', forgetWeather);
export function verifyReport(answer, now = Date.now()) {
  weatherKey(answer);
  // We request the default UTC zone. Recheck cached reports too.
  const stamp = answer.current.time;
  if (typeof stamp !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(stamp)) throw new RangeError('Weather time');
  const time = Date.parse(stamp + 'Z');
  if (!Number.isFinite(time) || new Date(time).toISOString().slice(0,16) !== stamp ||
      now - time > 30 * 60000 || time - now > fresh) throw new RangeError('Weather time');
}

export async function checkSky(point, signal, key = 'rain') {
  function validate(answer) {
    verifyReport(answer);
    weatherOpens(key,answer);
  }
  const [latitude, longitude] = roundedPlace(point);
  const cell = latitude + ',' + longitude;
  const age = Date.now() - last?.at;
  if (last && (age < 0 || age >= fresh)) forgetWeather();
  if (last?.cell === cell) {
    try { validate(last.answer); return last; } catch { forgetWeather(); }
  }
  if (!navigator.onLine) throw new Error('Offline');
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.search = new URLSearchParams({ latitude, longitude, current: 'weather_code,temperature_2m,cloud_cover,is_day' });
  const response = await fetch(url, { signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!response.ok) throw new Error('Weather unavailable');
  const answer = await response.json();
  validate(answer);
  forgetWeather();
  last = { cell, at: Date.now(), answer };
  expiry = setTimeout(forgetWeather, fresh);
  return last;
}
