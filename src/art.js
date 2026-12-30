const glyphs = {
  warm: '<circle cx="16" cy="16" r="7"/><path d="M16 1v4m0 22v4M1 16h4m22 0h4M5 5l3 3m16 16 3 3M5 27l3-3M24 8l3-3"/>',
  clear: '<path d="M15 3a13 13 0 1 0 14 17A12 12 0 0 1 15 3ZM24 3v8m-4-4h8"/>',
  sunset: '<path d="M2 20h28M6 24h20M11 28h10M8 20a8 8 0 0 1 16 0M16 3v4M3 9l3 3m20 0 3-3"/>',
  rain: '<path d="M9 18a5 5 0 1 1 .8-10A7.2 7.2 0 0 1 23 10a4 4 0 0 1 1 8H9ZM11 22l-2 4m8-4-2 6m8-6-2 4"/>',
  snow: '<path d="M16 2v28M4 9l24 14M4 23 28 9M12 5l4 4 4-4M12 27l4-4 4 4M5 14l5-2-1-5m14 18-1-5 5-2M5 18l5 2-1 5M23 7l-1 5 5 2"/>',
  moon: '<circle cx="16" cy="16" r="12"/><path d="M15 8a8.5 8.5 0 0 0-7 8M18 21h1m2-4h1"/>',
  place: '<path d="M26 13c0 7-10 16-10 16S6 20 6 13a10 10 0 0 1 20 0Z"/><circle cx="16" cy="13" r="3.8"/>',
};
export function symbol(key) {
  return '<svg aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8">' + glyphs[key] + '</svg>';
}

// A deterministic little coast, from the distant headlands to the foreground spray.
export function landscape(key) {
  let seed = 4711;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pick = n => Math.floor(rand() * n);
  const snow = key === 'snow', moon = key === 'moon', rain = key === 'rain';
  const horizon = snow ? '#e1ebeb' : moon ? '#ada7c4' : '#ffb27d';
  const mist = snow ? '#93aebb' : moon ? '#475178' : '#729395';
  const sky = moon || key === 'clear' ? '#101637' : key === 'sunset' ? '#702851' : key === 'warm' ? '#125f79' : '#0e3040';
  let air = '', coast = '', sea = '';
  for (let i = 0; i < 320; i++) {
    const x = pick(680), y = pick(484);
    const colour = (1 + pick(5)) / 10;
    air += rain ? `<path d="M${x} ${y}l-6 17" stroke="#c7eef8" opacity="${colour / 1.7}"/>`
      : `<circle cx="${x}" cy="${y}" r="${snow ? pick(3)+1 : 1}" opacity="${colour}"/>`;
  }
  if (moon) air += '<circle cx="509" cy="171" r="77" opacity=".1"/><circle cx="509" cy="171" r="59" opacity=".12"/><circle cx="509" cy="171" r="43"/>';
  if (key === 'sunset' || key === 'warm') air += '<circle cx="365" cy="425" r="41" fill="#ffe2a2"/>';
  if (key === 'clear') air += '<path d="M530 114a40 40 0 1 0 25 63 36 36 0 0 1-25-63Z"/>';
  for (let i = 0; i < 290; i++) {
    const y = pick(206), x = pick(660);
    const glint = Math.abs(x - 355) < 40 + rand() * (110 - y/2);
    sea += `<path stroke="${glint ? horizon : '#a6d6d4'}" opacity="${(pick(5)+1) * (glint ? .17 : .047)}" stroke-width="${1+pick(3)}" d="M${x} ${y + 470}l${-4-pick(40)} ${pick(3)-1}"/>`;
  }
  for (let i = 0; i < 180; i++) {
    const x = pick(710)-15, h = pick(47)+6;
    if (x > 63 && x < 468) continue;
    const y = x < 63 ? 449 + x/2 : 477 - (x - 468) * .46;
    coast += `<path transform="translate(${x} ${Math.round(y)}) scale(${h/30})" d="M0-30l-3 10h1l-3 6h2l-4 9h3l-4 8H7l-4-9h3l-4-9h2l-3-7h1Z"/>`;
  }
  return `<svg viewBox="0 0 640 670" preserveAspectRatio="none" width="100%" height="100%">
    <defs>
      <linearGradient id="sky" x2="0" y2="1">
        <stop stop-color="${sky}"/><stop offset=".66" stop-color="${mist}"/>
        <stop offset=".95" stop-color="${horizon}"/><stop offset="1" stop-color="#ffdfac"/>
      </linearGradient>
      <linearGradient id="ocean" x2="0" y2="1">
        <stop stop-color="${mist}"/><stop offset=".19" stop-color="#336276"/><stop offset="1" stop-color="#0a2634"/>
      </linearGradient>
      <linearGradient id="beam"><stop stop-color="#ffdd8a" stop-opacity=".82"/><stop offset="1" stop-color="#ffe5b2" stop-opacity="0"/></linearGradient>
      <radialGradient id="lamp"><stop stop-color="#fff8bc"/><stop offset=".15" stop-color="#ffc967" stop-opacity=".8"/><stop offset="1" stop-color="#ff9b36" stop-opacity="0"/></radialGradient>
      <filter id="coastGrain"><feTurbulence type="fractalNoise" baseFrequency=".55" numOctaves="3" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter>
    </defs>
    <path fill="url(#sky)" d="M0 0H640V480H0Z"/>
    <g fill="#10334c" opacity=".26">
      <path d="M0 297q49-27 81-6 20-12 47-1l117-6-148-27q-21-28-55-23L0 209Zm640-43-47 13q-52-17-78 13l-171 19 296 6Z"/>
      <path d="M0 346l137-19-82-6q-17-12-55-12Zm640-197q-61-11-111 24l-163 28 274-20Z"/>
    </g>
    <path fill="#405b72" opacity=".57" d="M0 428 53 407 98 427 124 423 175 433 213 431 261 446 286 450 312 466 363 462 407 443 446 440 498 405 530 414 574 375 640 405V477H0Z"/>
    <path fill="#294b5b" d="M0 406 103 433 165 435 228 447 251 464 306 471H0ZM640 419 585 400 523 437 473 451 452 446 390 470H640Z"/>
    <path fill="url(#ocean)" d="M0 470H640V670H0Z"/>
    ${sea}
    <g fill="#143744">
      <path d="M640 394 588 423 552 441 501 463 474 465 445 479 402 484 640 485ZM0 428 68 457 96 458 141 469 179 478 194 492 0 496Z"/>
      ${coast}
    </g>
    <path fill="#0a2c39" d="M0 467 28 453 58 462 129 450 139 453 180 468 190 478 222 485 241 498 275 508 164 510 63 526 0 526Z"/>
    <path fill="#1e4650" d="M69 465 135 456 177 470 141 470 115 482ZM158 481 190 484 220 497 180 498Z"/>
    <g transform="translate(95 327)">
      <path d="M-14 124 -8 31H8L15 124Z" fill="#fff4ce"/>
      <path d="M-14 124 -8 31H0L-2 124Z" fill="#a4b5b8"/>
      <path d="M-9 44H9L11 63H-10ZM-12 82H12L13 101H-13Z" fill="#b3422b"/>
      <path d="M-15 30H15L11 36H-11ZM-14 15 0 3 14 15ZM-3 124v-14h6v14" fill="#112b38"/>
      <path d="M0 2v10M-10 15V30M10 15V30" stroke="#0d2633" stroke-width="3"/>
      <path d="M7 17 332-18 337 45 7 26Z" fill="url(#beam)"/>
      <circle cx="2" cy="22" r="41" fill="url(#lamp)"/>
      <path fill="#fff7b2" d="M-6 16H7V29H-6Z"/>
      <path d="M18 126V101L28 90 40 101V126Z" fill="#f3ddb2"/>
      <path d="M42 101H69V126H39Z" fill="#729193"/>
      <path d="M13 102 27 87H58L73 102H39L28 93 19 102Z" fill="#932813"/>
      <path d="M24 110h6v8h-6Zm21 0h7v8h-7Zm12 0h6v8h-6Z" fill="#ffc565"/>
    </g>
    <path fill="#072434" d="M640 472 568 489 536 501 549 505 514 542 462 554 446 570 382 577 640 585ZM0 517 84 530 109 552 90 557 150 573 164 588 0 597Z"/>
    <path fill="#234351" d="M640 477 575 494 552 501 598 499ZM578 536 505 550 473 564 519 560ZM0 522 43 530 54 546 0 536Z"/>
    <path fill="none" stroke="#cce8dc" opacity=".54" stroke-width="2" d="M0 596l145-3 41-5-30-1m271-12-42 4 66 3 98 1 27 4 72 3M196 514l80-6-17-4"/>
    <g fill="#fff6d8">${air}</g>
    <path fill="#082331" opacity=".95" d="M0 604Q47 652 122 643L186 670H0ZM640 585 539 639 463 658 414 670H640Z"/>
    <path d="M0 0H640V670H0Z" filter="url(#coastGrain)" opacity=".13"/>
  </svg>`;
}
