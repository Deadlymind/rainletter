// Fixed seed, shuffled primary CJK Unified Ideographs block.
// Fourteen distinct 1,500-character letters together cover all 20,992 points.
const points = Array.from({ length: 0xa000 - 0x4e00 }, (_, i) => String.fromCharCode(0x4e00 + i));
let state = 228140;
export function sample(n) {
  state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
  return Math.floor(n * state / 2 ** 32);
}
for (let last = points.length - 1; last > 0; last--) {
  const index = sample(last + 1);
  [points[index], points[last]] = [points[last], points[index]];
}
export const shuffled = Array.from({ length: 14 }, (_, row) =>
  Array.from({ length: 1500 }, (_, i) => points[(row * 1500 + i) % points.length]).join(''));
