import qrcode from '../vendor/qrcode.mjs';

// Standard QR byte mode. URLs contain only ASCII. Preserve the exact link,
// including the fragment, and four modules of white space on all sides.
export function qr(link) {
  if (!link || link.length > 2953) return null;
  const code = qrcode(0,link.length <= 2331 ? 'M' : 'L');
  code.addData(link,'Byte');
  code.make();
  return code;
}
export function renderCard(link, title, deadline) {
  const card = document.querySelector('#card');
  card.hidden = true;
  const code = qr(link);
  if (!code) return false;
  const svg = card.querySelector('svg');
  const n = code.getModuleCount();
  let d = '';
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) if (code.isDark(y,x)) d += 'M'+(x+4)+' '+(y+4)+'h1v1h-1z';
  }
  svg.setAttribute('viewBox','0 0 '+(n+8)+' '+(n+8));
  svg.querySelector('path').setAttribute('d',d);
  card.querySelector('h2').textContent = title;
  card.querySelector('p').textContent = deadline;
  card.hidden = false;
  return true;
}
