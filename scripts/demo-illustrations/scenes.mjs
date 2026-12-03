/**
 * Flat SVG scenes, one per complaint category, used as the synthetic
 * "photos" for the demo data. 1200x900 (4:3, like a phone photo). Each one
 * carries a small "Illustration · demo data" label so nobody mistakes it
 * for a real report.
 */
const W = 1200;
const H = 900;

const label = `
  <g transform="translate(36 ${H - 76})">
    <rect width="300" height="44" rx="22" fill="#0b1530" fill-opacity="0.78"/>
    <circle cx="26" cy="22" r="7" fill="#2dd4bf"/>
    <text x="44" y="29" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="19" font-weight="600" fill="#e2e8f0">Illustration · demo data</text>
  </g>`;

const svg = (
  defs,
  body,
) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <defs>${defs}</defs>${body}${label}</svg>`;

const daySky = `
  <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#bfe3f5"/><stop offset="1" stop-color="#eaf6fb"/>
  </linearGradient>
  <linearGradient id="asphalt" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#4b5563"/><stop offset="1" stop-color="#2f3640"/>
  </linearGradient>`;

/** Low-rise buildings along the horizon. */
function skyline(y, tint = '#c7d2e0') {
  const blocks = [
    [0, 150, 140],
    [150, 110, 190],
    [270, 170, 120],
    [450, 130, 210],
    [590, 160, 150],
    [760, 120, 230],
    [890, 180, 140],
    [1080, 120, 200],
  ];
  return blocks
    .map(([x, w, h], i) => {
      const windows = [];
      for (let wx = x + 18; wx < x + w - 20; wx += 34) {
        for (let wy = y - h + 22; wy < y - 24; wy += 38) {
          windows.push(
            `<rect x="${wx}" y="${wy}" width="16" height="20" rx="2" fill="#f8fafc" fill-opacity="${0.55 + ((wx + wy + i) % 3) * 0.12}"/>`,
          );
        }
      }
      return `<rect x="${x}" y="${y - h}" width="${w}" height="${h}" fill="${tint}" fill-opacity="${0.85 - (i % 3) * 0.12}"/>${windows.join('')}`;
    })
    .join('');
}

function tree(x, y, s = 1, leaf = '#5fb37e') {
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <rect x="-9" y="-10" width="18" height="90" rx="6" fill="#7c5a3c"/>
    <circle cx="0" cy="-40" r="58" fill="${leaf}"/>
    <circle cx="-42" cy="-12" r="40" fill="${leaf}" fill-opacity="0.92"/>
    <circle cx="44" cy="-14" r="42" fill="${leaf}" fill-opacity="0.88"/>
  </g>`;
}

function cone(x, y, s = 1) {
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <rect x="-44" y="-6" width="88" height="14" rx="4" fill="#ea580c"/>
    <path d="M-30 -6 L-10 -120 L10 -120 L30 -6 Z" fill="#f97316"/>
    <path d="M-23 -40 L23 -40 L19 -62 L-19 -62 Z" fill="#fff7ed"/>
    <path d="M-15 -82 L15 -82 L12 -98 L-12 -98 Z" fill="#fff7ed"/>
  </g>`;
}

/** Road receding to the horizon, with sidewalks. */
function street(horizon = 420) {
  return `
    <rect width="${W}" height="${horizon}" fill="url(#sky)"/>
    ${skyline(horizon, '#b6c4d6')}
    <rect y="${horizon}" width="${W}" height="${H - horizon}" fill="#d6d3cb"/>
    <path d="M520 ${horizon} L680 ${horizon} L1060 ${H} L140 ${H} Z" fill="url(#asphalt)"/>
    <path d="M592 ${horizon + 20} L608 ${horizon + 20} L614 ${horizon + 70} L586 ${horizon + 70} Z" fill="#f8fafc" fill-opacity="0.85"/>
    <path d="M582 ${horizon + 120} L618 ${horizon + 120} L628 ${horizon + 210} L572 ${horizon + 210} Z" fill="#f8fafc" fill-opacity="0.85"/>
    <path d="M565 ${horizon + 290} L635 ${horizon + 290} L652 ${H} L548 ${H} Z" fill="#f8fafc" fill-opacity="0.85"/>
    <path d="M520 ${horizon} L140 ${H} L0 ${H} L0 ${horizon + 40} Z" fill="#c9c4b8"/>
    <path d="M680 ${horizon} L1060 ${H} L${W} ${H} L${W} ${horizon + 40} Z" fill="#c9c4b8"/>`;
}

export const scenes = {
  pothole: svg(
    daySky +
      `
    <radialGradient id="hole" cx="0.5" cy="0.4" r="0.6">
      <stop offset="0" stop-color="#111827"/><stop offset="0.7" stop-color="#1f2937"/><stop offset="1" stop-color="#374151"/>
    </radialGradient>
    <linearGradient id="water" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#93c5fd" stop-opacity="0.75"/><stop offset="1" stop-color="#60a5fa" stop-opacity="0.35"/>
    </linearGradient>`,
    `
    ${street(400)}
    ${tree(70, 470, 1.1)} ${tree(1120, 470, 1.05, '#4fa06e')}
    <ellipse cx="590" cy="700" rx="230" ry="88" fill="#1f2937" fill-opacity="0.35"/>
    <path d="M378 690 C 400 618, 520 600, 600 606 C 700 612, 812 640, 806 700 C 800 760, 690 790, 590 788 C 470 786, 360 760, 378 690 Z" fill="url(#hole)"/>
    <path d="M430 712 C 470 676, 560 668, 630 672 C 700 676, 760 696, 748 724 C 734 754, 640 766, 580 764 C 500 762, 410 742, 430 712 Z" fill="url(#water)"/>
    <path d="M360 690 L322 672 M806 696 L850 676 M500 610 L478 580 M690 616 L716 590" stroke="#111827" stroke-width="5" stroke-linecap="round"/>
    ${cone(300, 760, 1)} ${cone(900, 790, 1.1)}`,
  ),

  garbage: svg(
    daySky +
      `
    <linearGradient id="bin" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#16a34a"/><stop offset="1" stop-color="#166534"/>
    </linearGradient>`,
    `
    <rect width="${W}" height="900" fill="url(#sky)"/>
    ${skyline(430, '#c3cede')}
    <rect y="430" width="${W}" height="140" fill="#e7d8c4"/>
    <rect y="430" width="${W}" height="10" fill="#cdbba3"/>
    <rect y="570" width="${W}" height="330" fill="#cfcac0"/>
    ${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<path d="M${i * 160} 570 L${i * 160 + 40} 900" stroke="#bab4a8" stroke-width="3"/>`).join('')}
    ${tree(120, 540, 1)}
    <g transform="translate(600 0)">
      <rect x="-150" y="420" width="300" height="320" rx="18" fill="url(#bin)"/>
      <rect x="-170" y="396" width="340" height="40" rx="12" fill="#15803d" transform="rotate(-8 0 416)"/>
      <rect x="-118" y="470" width="236" height="16" rx="8" fill="#14532d" fill-opacity="0.5"/>
      <circle cx="-110" cy="350" r="70" fill="#334155"/><circle cx="10" cy="330" r="80" fill="#1e293b"/>
      <circle cx="110" cy="360" r="62" fill="#475569"/>
      <path d="M-20 260 l18 -26 l18 26" stroke="#94a3b8" stroke-width="8" fill="none" stroke-linecap="round"/>
    </g>
    <ellipse cx="380" cy="760" rx="92" ry="62" fill="#1e293b"/><ellipse cx="350" cy="728" rx="28" ry="16" fill="#334155"/>
    <ellipse cx="830" cy="770" rx="104" ry="66" fill="#475569"/><ellipse cx="860" cy="735" rx="30" ry="16" fill="#64748b"/>
    <rect x="960" y="740" width="120" height="70" rx="6" fill="#d6a76c" transform="rotate(12 1020 775)"/>
    <rect x="250" y="810" width="70" height="34" rx="5" fill="#ef4444" transform="rotate(-18 285 827)"/>
    <circle cx="700" cy="820" r="18" fill="#f59e0b"/>
    <path d="M520 830 l60 -10 l-14 30 z" fill="#e2e8f0"/>`,
  ),

  streetlight: svg(
    `
    <linearGradient id="night" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#0b1530"/><stop offset="1" stop-color="#1e3a5f"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0" r="0.9">
      <stop offset="0" stop-color="#fde68a" stop-opacity="0.75"/><stop offset="1" stop-color="#fde68a" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="asphalt" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#1f2937"/><stop offset="1" stop-color="#111827"/>
    </linearGradient>`,
    `
    <rect width="${W}" height="${H}" fill="url(#night)"/>
    ${Array.from({ length: 40 }, (_, i) => `<circle cx="${(i * 137) % W}" cy="${(i * 89) % 380}" r="${1 + (i % 3)}" fill="#e2e8f0" fill-opacity="${0.3 + (i % 4) * 0.15}"/>`).join('')}
    <circle cx="1030" cy="130" r="46" fill="#f1f5f9" fill-opacity="0.9"/>
    ${skyline(560, '#16243f')}
    <rect y="560" width="${W}" height="340" fill="url(#asphalt)"/>
    <rect y="560" width="${W}" height="60" fill="#334155"/>
    ${[160, 1040]
      .map(
        (x) => `
      <path d="M${x - 170} 900 L${x - 60} 220 L${x + 60} 220 L${x + 170} 900 Z" fill="url(#glow)"/>
      <rect x="${x - 7}" y="220" width="14" height="400" fill="#64748b"/>
      <path d="M${x} 226 q 0 -40 60 -40" stroke="#64748b" stroke-width="12" fill="none"/>
      <rect x="${x + 40}" y="176" width="60" height="22" rx="8" fill="#fde68a"/>`,
      )
      .join('')}
    <g transform="translate(600 0)">
      <rect x="-9" y="200" width="18" height="420" fill="#475569"/>
      <path d="M0 206 q 0 -44 70 -44" stroke="#475569" stroke-width="14" fill="none"/>
      <rect x="48" y="150" width="70" height="26" rx="9" fill="#1e293b" stroke="#64748b" stroke-width="3"/>
      <path d="M70 200 l-10 22 l16 4 l-12 24" stroke="#94a3b8" stroke-width="4" fill="none"/>
      <circle cx="132" cy="140" r="30" fill="none" stroke="#f87171" stroke-width="5" stroke-dasharray="10 9"/>
    </g>
    <path d="M0 760 L${W} 760" stroke="#facc15" stroke-width="8" stroke-dasharray="60 50" stroke-opacity="0.7"/>`,
  ),

  water_leakage: svg(
    daySky +
      `
    <linearGradient id="pipe" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#94a3b8"/><stop offset="1" stop-color="#64748b"/>
    </linearGradient>
    <radialGradient id="puddle" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#60a5fa" stop-opacity="0.75"/><stop offset="1" stop-color="#93c5fd" stop-opacity="0.25"/>
    </radialGradient>`,
    `
    <rect width="${W}" height="${H}" fill="url(#sky)"/>
    ${skyline(420, '#c3cede')}
    <rect y="420" width="${W}" height="480" fill="#d8d3c8"/>
    ${[0, 1, 2, 3, 4, 5].map((r) => [0, 1, 2, 3, 4, 5, 6].map((c) => `<rect x="${c * 180 + (r % 2) * 90 - 40}" y="${430 + r * 82}" width="172" height="74" rx="6" fill="#cfc9bd"/>`).join('')).join('')}
    <ellipse cx="600" cy="740" rx="420" ry="120" fill="url(#puddle)"/>
    <rect x="0" y="560" width="${W}" height="70" fill="url(#pipe)"/>
    <rect x="560" y="548" width="90" height="94" rx="10" fill="#475569"/>
    <path d="M605 548 C 590 470, 540 400, 470 360 M605 548 C 612 460, 640 390, 700 340 M605 548 C 600 480, 600 420, 606 360" stroke="#60a5fa" stroke-width="12" fill="none" stroke-linecap="round" stroke-opacity="0.85"/>
    ${Array.from({ length: 22 }, (_, i) => `<circle cx="${430 + ((i * 53) % 340)}" cy="${330 + ((i * 41) % 200)}" r="${5 + (i % 4) * 2}" fill="#93c5fd" fill-opacity="0.8"/>`).join('')}
    ${cone(250, 760, 0.9)}
    <rect x="860" y="660" width="220" height="16" rx="8" fill="#f59e0b"/><rect x="880" y="676" width="12" height="90" fill="#78716c"/><rect x="1048" y="676" width="12" height="90" fill="#78716c"/>`,
  ),

  drainage: svg(
    daySky +
      `
    <linearGradient id="grate" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#374151"/><stop offset="1" stop-color="#1f2937"/>
    </linearGradient>
    <radialGradient id="flood" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#7c9cb8" stop-opacity="0.85"/><stop offset="1" stop-color="#9fb7cc" stop-opacity="0.3"/>
    </radialGradient>`,
    `
    ${street(380)}
    ${tree(80, 450, 1.15, '#6aa84f')} ${tree(1110, 450, 1.1)}
    <ellipse cx="420" cy="720" rx="360" ry="130" fill="url(#flood)"/>
    <g transform="translate(300 690) skewX(-18)">
      <rect width="250" height="120" rx="10" fill="url(#grate)"/>
      ${[0, 1, 2, 3, 4, 5, 6].map((i) => `<rect x="${18 + i * 33}" y="14" width="16" height="92" rx="4" fill="#111827"/>`).join('')}
    </g>
    ${Array.from({ length: 16 }, (_, i) => `<path d="M${300 + ((i * 47) % 280)} ${680 + ((i * 29) % 110)} q 18 -16 34 0 q -16 16 -34 0" fill="${['#b45309', '#d97706', '#65a30d', '#a16207'][i % 4]}"/>`).join('')}
    <rect x="360" y="660" width="70" height="40" rx="6" fill="#e2e8f0" transform="rotate(-14 395 680)"/>
    ${Array.from({ length: 8 }, (_, i) => `<ellipse cx="${200 + i * 70}" cy="${640 + (i % 3) * 40}" rx="20" ry="5" fill="none" stroke="#e0f2fe" stroke-width="3" stroke-opacity="0.8"/>`).join('')}`,
  ),

  road_damage: svg(
    daySky,
    `
    ${street(400)}
    ${tree(90, 470, 1)} ${tree(1100, 470, 1.1, '#56a874')}
    <path d="M330 900 L420 780 L380 720 L470 650 L450 590 L540 540 M420 780 L520 800 L600 740 M470 650 L560 680 L640 630 L700 660 M540 540 L620 520 M600 740 L720 790 L820 760 M700 660 L780 600 L850 640" stroke="#111827" stroke-width="7" fill="none" stroke-linejoin="round" stroke-linecap="round"/>
    <path d="M520 800 l40 30 l-30 30 l-46 -12 Z M640 630 l50 12 l-8 36 l-50 -6 Z" fill="#1f2937"/>
    <path d="M760 700 l70 -10 l34 40 l-60 30 Z" fill="#6b7280"/>
    <g transform="translate(860 610)">
      <rect x="0" y="0" width="260" height="34" rx="6" fill="#f8fafc"/>
      ${[0, 1, 2, 3, 4].map((i) => `<path d="M${10 + i * 52} 0 l26 0 l-20 34 l-26 0 Z" fill="#ef4444"/>`).join('')}
      <rect x="20" y="34" width="14" height="120" fill="#94a3b8"/><rect x="226" y="34" width="14" height="120" fill="#94a3b8"/>
    </g>
    ${cone(250, 800, 1)}`,
  ),

  other: svg(
    daySky +
      `
    <linearGradient id="grass" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#86c46d"/><stop offset="1" stop-color="#5a9e46"/>
    </linearGradient>`,
    `
    <rect width="${W}" height="${H}" fill="url(#sky)"/>
    ${skyline(430, '#c3cede')}
    <rect y="430" width="${W}" height="470" fill="url(#grass)"/>
    <path d="M0 640 C 300 600, 700 700, ${W} 620 L${W} 720 C 700 800, 300 700, 0 740 Z" fill="#d6c7a8"/>
    ${tree(160, 520, 1.25)} ${tree(1060, 500, 1.15, '#4f9a62')}
    <g transform="translate(560 640)">
      <rect x="-210" y="-30" width="420" height="26" rx="8" fill="#a16207"/>
      <rect x="-210" y="-72" width="420" height="22" rx="8" fill="#a16207"/>
      <rect x="-190" y="-4" width="20" height="80" fill="#57534e"/>
      <rect x="170" y="-4" width="20" height="80" fill="#57534e"/>
    </g>
    <g transform="rotate(16 640 520)">
      <rect x="300" y="500" width="560" height="44" rx="20" fill="#7c5a3c"/>
      <path d="M700 510 l80 -80 M760 520 l110 -40 M520 510 l-40 -70" stroke="#7c5a3c" stroke-width="20" stroke-linecap="round"/>
      <circle cx="780" cy="420" r="58" fill="#5fb37e"/><circle cx="880" cy="470" r="54" fill="#4f9a62"/><circle cx="470" cy="430" r="46" fill="#5fb37e"/>
    </g>
    <path d="M300 520 l-30 -20 M310 548 l-36 6" stroke="#7c5a3c" stroke-width="10" stroke-linecap="round"/>
    ${cone(900, 800, 0.95)}`,
  ),
};
