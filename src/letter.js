export const limit = 1500;
export const keys = ['rain', 'snow', 'moon', 'place', 'warm', 'clear', 'sunset'];
const check = ok => { if (!ok) throw new RangeError('Invalid letter'); };

function checksum(bytes) {
  let value = -1;
  for (const byte of bytes) {
    value ^= byte;
    for (let i = 0; i < 8; i++) value = value >>> 1 ^ (value & 1 ? 0xedb88320 : 0);
  }
  return ~value >>> 0;
}

// One small alphabet per letter. Sort Unicode scalars and encode the gaps
// using Rice codes, with a fixed escape for large jumps between scripts.
function pack(points) {
  const alphabet = [...new Set(points)].sort((a, b) => a - b);
  const ranks = new Map(alphabet.map((p, i) => [p, i]));
  const gaps = alphabet.map((p, i) => i ? p - alphabet[i - 1] - 1 : p);
  let k = 0, min = Infinity;
  for (let i = 0; i <= 20; i++) {
    const cost = gaps.reduce((s, n) => s + ((n >> i) >= 12 ? 33 : (n >> i) + 1 + i), 0);
    if (cost < min) { min = cost; k = i; }
  }
  let offset = 0;
  const bytes = [];
  function write(value, bits) {
    while (bits--) {
      const bit = (value >> bits) & 1;
      bytes[offset >> 3] |= bit << (7 - (offset & 7));
      offset++;
    }
  }
  write(points.length, 11);
  write(alphabet.length, 11);
  write(k, 5);
  for (const gap of gaps) {
    const run = gap >> k;
    if (run >= 12) { write(0, 12); write(gap, 21); }
    else { write(1, run + 1); write(gap, k); }
  }
  // Truncated binary ranks. Some symbols need one fewer bit.
  const width = Math.ceil(Math.log2(alphabet.length));
  const short = (1 << width) - alphabet.length;
  for (const p of points) {
    const n = ranks.get(p);
    if (n < short) write(n, width - 1);
    else write(n + short, width);
  }
  return Uint8Array.from(bytes);
}

function unpack(bytes) {
  let offset = 0;
  function read(bits) {
    check(offset + bits <= bytes.length * 8);
    let n = 0;
    while (bits--) {
      n = n * 2 + ((bytes[offset >> 3] >> (7 - (offset & 7))) & 1);
      offset++;
    }
    return n;
  }
  const length = read(11), size = read(11), k = read(5);
  check(length <= limit && size > 0 && size <= length && k <= 20);
  const alphabet = [];
  let point = -1;
  for (let i = 0; i < size; i++) {
    let run = 0;
    while (run < 12 && !read(1)) run++;
    point += (run === 12 ? read(21) : (run << k) + read(k)) + 1;
    check(point <= 0x10ffff && (point < 0xd800 || point > 0xdfff));
    alphabet.push(String.fromCodePoint(point));
  }
  const width = Math.ceil(Math.log2(size));
  const short = (1 << width) - size;
  let text = '';
  for (let i = 0; i < length; i++) {
    if (size === 1) { text += alphabet[0]; continue; }
    const prefix = read(width - 1);
    const rank = prefix < short ? prefix : prefix * 2 + read(1) - short;
    text += alphabet[rank];
  }
  check(Math.ceil(offset / 8) === bytes.length);
  return text;
}

// 7 keys × 3 papers × 3 seals × 3 hands fit in one byte. The original
// four keys and default stationery keep their original numbers.
function styleByte({ key, paper = 0, seal = 0, hand = 0 }) {
  for (const n of [paper, seal, hand]) check([0, 1, 2].includes(n));
  return keys.indexOf(key) + 7 * (paper + 3 * seal + 9 * hand);
}
function attributes(n) {
  check(n < 189);
  const result = { key: keys[n % 7] };
  for (const name of ['paper','seal','hand']) {
    n = Math.floor(n / (name === 'paper' ? 7 : 3));
    if (n % 3) result[name] = n % 3;
  }
  return result;
}

export const inkLimit = 480;
export function validInk(drawing) {
  if (!Array.isArray(drawing) || drawing.length > inkLimit) return false;
  for (let i = 0; i < drawing.length;) {
    if (drawing[i] === 255 && i > 0) i++;
    const x = drawing[i++], y = drawing[i++];
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || x > 254 || y < 0 || y > 127) return false;
  }
  return true;
}

function validate({ text, key, until, place }) {
  check(typeof text === 'string' && text.length <= 2 * limit && text.trim() &&
    !/[\uD800-\uDFFF]/u.test(text) && [...text].length <= limit);
  check(keys.includes(key) && Number.isSafeInteger(until) && until > 0 && until <= 8640000000000000);
  if (key === 'place') check(place?.length === 2 && place.every(Number.isFinite)
    && Math.abs(place[0]) <= 90 && Math.abs(place[1]) <= 180);
  else check(place === undefined);
}

function base64url(bytes) {
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

function from64(hash) {
  check(/^[A-Za-z0-9_-]+$/.test(hash));
  const bytes = Uint8Array.from(atob(hash.replaceAll('-', '+').replaceAll('_', '/')), s => s.charCodeAt(0));
  check(base64url(bytes) === hash);
  return bytes;
}

// Version 2 is a fallback for dense Chinese where a per-letter dictionary
// costs too much. The body uses RFC 3986 fragment characters except apostrophe.
// No percent escapes, spaces, additional # signs or non-ASCII URL characters.
const digits = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-._~!$&()*+,;=:@/?';
const outputRadix = BigInt(digits.length);
const range = (start, length) => String.fromCharCode(...Array.from({ length }, (_, i) => start + i));
const extra = range(0, 128) + range(0x3000, 64) + range(0xff01, 101) + '…—·‘’“”–•‧¥©®°×±÷\u00a0';
const han = 0x9fff - 0x4e00 + 1;
const radix = BigInt(han + extra.length);
// The leading sentinel gives 2 × 21303^1500 as an exclusive upper bound.
// The proof checks this fits 3412 base-80 digits using the actual radices.
export { radix as denseRadix, outputRadix as fragmentRadix };

function denseChecksum(fields, body) {
  return checksum([...fields.subarray(0, 25), ...new TextEncoder().encode(body)]);
}

function denseHash(points, header) {
  // A leading sentinel preserves leading zero digits (一) and the exact length.
  let value = 1n;
  for (const p of points) {
    let digit = p - 0x4e00;
    if (digit < 0 || digit >= han) {
      const other = extra.indexOf(String.fromCodePoint(p));
      if (other < 0) return null;
      digit = han + other;
    }
    value = value * radix + BigInt(digit);
  }
  let body = '';
  while (value) {
    body = digits[Number(value % outputRadix)] + body;
    value /= outputRadix;
  }
  // Carry the key, deadline and exact coordinates from v1, padding the
  // coordinates with zeros for other keys. The 29-byte suffix is 39 URL
  // characters and always ends in a letter or digit, even after punctuation.
  const fields = new Uint8Array(29);
  fields.set(header.subarray(1));
  if (header[0] === 1) fields[0] &= 3;
  new DataView(fields.buffer).setUint32(25, denseChecksum(fields, body));
  return '2' + body + base64url(fields);
}

function readDense(hash) {
  check(hash.length > 40 && hash.length <= 3452);
  const fields = from64(hash.slice(-39));
  const body = hash.slice(1, -39);
  const view = new DataView(fields.buffer);
  check(body[0] !== digits[0] && view.getUint32(25) === denseChecksum(fields, body));
  const letter = { ...attributes(fields[0]), until: view.getFloat64(1) };
  if (letter.key === 'place') letter.place = [view.getFloat64(9), view.getFloat64(17)];
  else check(fields.subarray(9, 25).every(n => n === 0));
  let value = 0n;
  for (const char of body) {
    const index = digits.indexOf(char);
    check(index >= 0);
    value = value * outputRadix + BigInt(index);
  }
  const chars = [];
  while (value >= radix) {
    const digit = Number(value % radix);
    chars.push(digit < han ? String.fromCodePoint(digit + 0x4e00) : extra[digit - han]);
    value /= radix;
  }
  check(value === 1n);
  letter.text = chars.reverse().join('');
  validate(letter);
  return letter;
}

export function makeLink(base, letter) {
  const link = messageLink(base, letter);
  if (!letter.drawing) return link;
  const { drawing } = letter;
  check(validInk(drawing) && drawing.length);
  const url = new URL(link), body = url.hash.slice(1);
  const bytes = new Uint8Array(drawing.length + 4);
  bytes.set(drawing);
  new DataView(bytes.buffer).setUint32(drawing.length, checksum([...drawing, ...new TextEncoder().encode(body)]));
  url.hash = '3' + base64url(bytes) + '.' + body;
  if (url.href.length > 3500) throw new RangeError('Drawing');
  return url.href;
}

function messageLink(base, letter) {
  validate(letter);
  const { text, key, until, place } = letter;
  const raw = new TextEncoder().encode(text);
  const points = Array.from(text, s => s.codePointAt(0));
  const packed = pack(points);
  const body = packed.length < raw.length ? packed : raw;
  const header = place ? 26 : 10;
  const bytes = new Uint8Array(header + body.length + 4);
  const view = new DataView(bytes.buffer);
  const style = styleByte(letter);
  bytes[0] = style < 4 ? 1 : body === raw ? 4 : 3;
  bytes[1] = style < 4 && body === raw ? style + 4 : style;
  view.setFloat64(2, until);
  if (place) { view.setFloat64(10, place[0]); view.setFloat64(18, place[1]); }
  bytes.set(body, header);
  view.setUint32(header + body.length, checksum(bytes.subarray(0, -4)));
  const url = new URL(base);
  url.search = url.searchParams.get('look') === 'new' ? '?look=new' : '';
  url.hash = base64url(bytes);
  if (url.href.length > 3500) {
    const alternate = denseHash(points, bytes.subarray(0, header));
    if (alternate && alternate.length < url.hash.length - 1) url.hash = alternate;
  }
  return url.href;
}

export function readLink(link) {
  const hash = new URL(link).hash.slice(1);
  if (hash[0] !== '3') return readMessage(hash);
  const cut = hash.indexOf('.');
  check(cut > 1 && cut <= 650 && hash.length <= 3500);
  const bytes = from64(hash.slice(1,cut));
  const drawing = Array.from(bytes.slice(0,-4)), body = hash.slice(cut + 1);
  check(drawing.length && validInk(drawing));
  check(new DataView(bytes.buffer).getUint32(drawing.length) === checksum([...drawing,...new TextEncoder().encode(body)]));
  return { ...readMessage(body), drawing };
}

function readMessage(hash) {
  check(hash.length <= 8040);
  if (hash[0] === '2') return readDense(hash);
  const bytes = from64(hash);
  const view = new DataView(bytes.buffer);
  check(bytes.length > 14 && (bytes[0] === 1 ? bytes[1] < 8 : [3,4].includes(bytes[0])));
  check(view.getUint32(bytes.length - 4) === checksum(bytes.subarray(0, -4)));
  const letter = { ...attributes(bytes[0] === 1 ? bytes[1] & 3 : bytes[1]), until: view.getFloat64(2) };
  if (letter.key === 'place') letter.place = [view.getFloat64(10), view.getFloat64(18)];
  const body = bytes.subarray(letter.place ? 26 : 10, -4);
  const raw = bytes[0] === 1 ? bytes[1] & 4 : bytes[0] === 4;
  letter.text = raw ? new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(body) : unpack(body);
  validate(letter);
  return letter;
}
