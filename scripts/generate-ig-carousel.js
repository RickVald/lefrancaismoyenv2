/**
 * Génère les visuels d'un carrousel Instagram (1080×1080, format 1:1) à partir
 * d'une liste de slides définies en JS. Un slide = un objet { kind, ... }.
 * Toutes les slides d'un même carrousel doivent partager le même ratio (contrainte Instagram).
 *
 * Usage : node scripts/generate-ig-carousel.js <post_id>
 * Les données de chaque post sont définies dans POSTS ci-dessous (une entrée
 * par post_id, dans l'ordre où les fichiers content/posts/*.md sont créés).
 *
 * Sortie : instagram/content/posts/exports/<post_id>/slide-N.png
 */
const fs = require('fs');
const path = require('path');
const { Resvg } = require('@resvg/resvg-js');

const W = 1080;
const H = 1080; // Instagram 1:1 — all slides in one carousel must share one ratio.
const PAD = 84;

// Real photos supplied for reaction/meme slides, keyed by name. Add new
// entries here (and drop the file in assets/img/people/) to use elsewhere.
const PHOTO_DIR = path.join(__dirname, '..', 'assets', 'img', 'people');
const PHOTOS = {
  macron: 'macron-lunettes-sourire.jpg',
  'macron-rigole': 'macron-rigole-oreillette.jpg',
};
const _photoCache = {};
function photoDataUri(key) {
  if (_photoCache[key]) return _photoCache[key];
  const file = PHOTOS[key];
  if (!file) throw new Error(`Photo inconnue : ${key}`);
  const ext = path.extname(file).slice(1).toLowerCase();
  const mime = ext === 'png' ? 'image/png' : 'image/jpeg';
  const data = fs.readFileSync(path.join(PHOTO_DIR, file)).toString('base64');
  const uri = `data:${mime};base64,${data}`;
  _photoCache[key] = uri;
  return uri;
}

// "object-fit: cover" style embed — fills (x,y,w,h) cropping overflow, optional rounded corners.
function photoCover({ photo, x, y, w, h, rx }) {
  const href = photoDataUri(photo);
  const clipId = `photoClip-${Math.round(x)}-${Math.round(y)}-${Math.round(w)}-${Math.round(h)}`;
  return `
  <defs><clipPath id="${clipId}"><rect x="${x}" y="${y}" width="${w}" height="${h}" ${rx ? `rx="${rx}"` : ''}/></clipPath></defs>
  <g clip-path="url(#${clipId})">
    <image href="${href}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice"/>
  </g>`;
}

const COLORS = {
  bg: '#0a0a0a',
  white: '#f0f0f0',
  grey: '#8a8a8a',
  dim: '#4a4a4a',
  faint: '#2a2a2a',
  blue: '#3b82f6',
  red: '#ef4444',
  amber: '#f59e0b',
};

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// Wrap `text` into lines no longer than `maxLen` chars (word-based).
function wrap(text, maxLen) {
  const words = String(text).split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    const candidate = (cur + ' ' + w).trim();
    if (candidate.length > maxLen && cur) {
      lines.push(cur.trim());
      cur = w;
    } else {
      cur = candidate;
    }
  }
  if (cur) lines.push(cur.trim());
  return lines;
}

// Circular photo badge (real photo, cover-fit) used as a recurring brand mascot in corners.
function presidentBadge({ x, y, size = 92, photo = 'macron' }) {
  const r = size / 2;
  return `
  <circle cx="${x}" cy="${y}" r="${r + 8}" fill="${COLORS.bg}" stroke="${COLORS.faint}" stroke-width="2"/>
  ${photoCover({ photo, x: x - r, y: y - r, w: size, h: size, rx: r })}`;
}

function chrome({ index, total, kicker, badge, light }) {
  return `
  <!-- tricolor bar -->
  <rect x="0" y="0" width="${W / 3}" height="6" fill="#002395"/>
  <rect x="${W / 3}" y="0" width="${W / 3}" height="6" fill="#ededed"/>
  <rect x="${2 * W / 3}" y="0" width="${W / 3}" height="6" fill="#ED2939"/>

  <!-- subtle grid -->
  <defs>
    <pattern id="grid" width="44" height="44" patternUnits="userSpaceOnUse">
      <path d="M 44 0 L 0 0 0 44" fill="none" stroke="#ffffff" stroke-opacity="0.025" stroke-width="1"/>
    </pattern>
    <radialGradient id="glowBlue" cx="15%" cy="8%" r="45%">
      <stop offset="0%" stop-color="#001a50" stop-opacity="0.55"/>
      <stop offset="100%" stop-color="#001a50" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glowRed" cx="88%" cy="92%" r="42%">
      <stop offset="0%" stop-color="#3a0505" stop-opacity="0.5"/>
      <stop offset="100%" stop-color="#3a0505" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#grid)"/>
  <rect width="${W}" height="${H}" fill="url(#glowBlue)"/>
  <rect width="${W}" height="${H}" fill="url(#glowRed)"/>

  <!-- header: brand + kicker -->
  <text x="${PAD}" y="64" font-family="Segoe UI, system-ui, sans-serif" font-weight="700" font-size="17" letter-spacing="0.5">
    <tspan fill="${COLORS.grey}">Le </tspan><tspan fill="${COLORS.blue}">FRANÇAIS</tspan><tspan fill="${COLORS.grey}"> MOYEN</tspan>
  </text>
  ${kicker ? `<text x="${W - PAD - (badge ? 64 : 0)}" y="64" font-family="Segoe UI, system-ui, sans-serif" font-weight="600" font-size="13" letter-spacing="1" fill="${COLORS.dim}" text-anchor="end">${esc(kicker).toUpperCase()}</text>` : ''}
  ${badge ? presidentBadge({ x: W - PAD - 26, y: 100, size: 64 }) : ''}

  <!-- footer: progress dots + page count -->
  ${progressDots(index, total, light)}
  `;
}

function progressDots(index, total, light) {
  const dotR = 4;
  const gap = 16;
  const totalWidth = (total - 1) * gap;
  const startX = W / 2 - totalWidth / 2;
  const y = H - 56;
  const dotOn = light ? '#111111' : COLORS.white;
  const dotOff = light ? '#cfcfcf' : COLORS.faint;
  const textColor = light ? '#555555' : COLORS.dim;
  let dots = '';
  for (let i = 0; i < total; i++) {
    const x = startX + i * gap;
    const active = i === index;
    dots += `<circle cx="${x}" cy="${y}" r="${active ? dotR + 1 : dotR}" fill="${active ? dotOn : dotOff}"/>`;
  }
  return `${dots}
  <text x="${W - PAD}" y="${y + 5}" font-family="Segoe UI, system-ui, sans-serif" font-size="14" font-weight="600" fill="${textColor}" text-anchor="end">${index + 1}/${total}</text>
  <text x="${PAD}" y="${y + 5}" font-family="Segoe UI, system-ui, sans-serif" font-size="14" fill="${textColor}">le-francais-moyen.com</text>`;
}

function sourceLine(source) {
  if (!source) return '';
  return `<text x="${PAD}" y="${H - 96}" font-family="Segoe UI, system-ui, sans-serif" font-size="14" fill="${COLORS.dim}">Source : ${esc(source)}</text>`;
}

// ── Slide builders ──────────────────────────────────────────────────────

// Kitsch/artisanal meme format: thick colored frame, photo, centered bubbly
// pink caption on a plain cream band. No logo, no chrome — deliberately dumb.
const MEME_BORDER = '#b98cf2';
const MEME_PINK = '#ff2f9e';
const MEME_CREAM = '#fdf7ee';
const MEME_FONT = "'Comic Sans MS', 'Comic Sans', 'Segoe UI', sans-serif";

function memeSlide({ text, photo, index, total }) {
  const border = 16;
  // Longer captions get a taller band, smaller font, and a wider wrap so they still fit.
  let lines = wrap(text, 32);
  let fontSize = 44;
  let bannerY = 760;
  if (lines.length > 5) {
    lines = wrap(text, 30);
    fontSize = 32;
    bannerY = 560;
  } else if (lines.length > 3) {
    lines = wrap(text, 36);
    fontSize = 34;
    bannerY = 660;
  }
  const bannerH = H - bannerY;
  const lineH = fontSize * 1.28;
  const textBlockH = lines.length * lineH;
  const textStartY = bannerY + (bannerH - textBlockH) / 2 + fontSize * 0.75;
  const tspans = lines
    .map((l, i) => `<tspan x="${W / 2}" y="${textStartY + i * lineH}" text-anchor="middle">${esc(l)}</tspan>`)
    .join('');

  return `
  <rect x="0" y="0" width="${W}" height="${H}" fill="${MEME_BORDER}"/>
  ${photoCover({ photo: photo || 'macron', x: border, y: border, w: W - border * 2, h: bannerY - border })}
  <rect x="0" y="${bannerY}" width="${W}" height="${bannerH}" fill="${MEME_CREAM}"/>
  <rect x="0" y="${bannerY}" width="${border}" height="${bannerH}" fill="${MEME_BORDER}"/>
  <rect x="${W - border}" y="${bannerY}" width="${border}" height="${bannerH}" fill="${MEME_BORDER}"/>
  <rect x="0" y="${H - border}" width="${W}" height="${border}" fill="${MEME_BORDER}"/>
  <text font-family="${MEME_FONT}" font-weight="700" font-size="${fontSize}" fill="${MEME_PINK}">${tspans}</text>
  `;
}

function slideBigNumber({ kicker, value, unit, delta, deltaColor, note, source, index, total }) {
  const valueY = 460;
  return `
  ${chrome({ index, total, kicker, badge: true })}
  <text x="${PAD}" y="340" font-family="Segoe UI, system-ui, sans-serif" font-weight="600" font-size="16" letter-spacing="1.5" fill="${COLORS.grey}">${esc((kicker || '').toUpperCase())}</text>
  <text x="${PAD}" y="${valueY}" font-family="Segoe UI, system-ui, sans-serif" font-weight="900" font-size="108" letter-spacing="-3" fill="${COLORS.white}">${esc(value)}</text>
  ${unit ? `<text x="${PAD}" y="${valueY + 48}" font-family="Segoe UI, system-ui, sans-serif" font-weight="700" font-size="24" fill="${COLORS.grey}">${esc(unit)}</text>` : ''}
  ${delta ? `<rect x="${PAD}" y="${valueY + 78}" width="${28 + esc(delta).length * 13}" height="40" rx="10" fill="${(deltaColor || COLORS.red)}22" stroke="${deltaColor || COLORS.red}" stroke-opacity="0.4"/>
  <text x="${PAD + 16}" y="${valueY + 104}" font-family="Segoe UI, system-ui, sans-serif" font-weight="700" font-size="17" fill="${deltaColor || COLORS.red}">${esc(delta)}</text>` : ''}
  ${note ? wrapParagraph(note, PAD, valueY + 155, 34, 18, COLORS.grey) : ''}
  ${sourceLine(source)}
  `;
}

function wrapParagraph(text, x, y, maxLen, fontSize, color, lineH) {
  const lines = wrap(text, maxLen);
  const lh = lineH || fontSize * 1.5;
  return `<text x="${x}" y="${y}" font-family="Segoe UI, system-ui, sans-serif" font-size="${fontSize}" fill="${color}">${lines
    .map((l, i) => `<tspan x="${x}" y="${y + i * lh}">${esc(l)}</tspan>`)
    .join('')}</text>`;
}

function slideComparisonBars({ kicker, intro, bars, note, source, index, total }) {
  const maxVal = Math.max(...bars.map((b) => b.value));
  const barMaxW = W - PAD * 2;
  const barH = 56;
  const gap = 38;
  let y = 420;
  if (intro) y = 440;
  let barsSvg = '';
  bars.forEach((b, i) => {
    const by = y + i * (barH + gap);
    const bw = Math.max(40, (b.value / maxVal) * barMaxW);
    barsSvg += `
    <text x="${PAD}" y="${by - 12}" font-family="Segoe UI, system-ui, sans-serif" font-size="14" font-weight="600" letter-spacing="0.5" fill="${COLORS.grey}">${esc((b.label || '').toUpperCase())}</text>
    <rect x="${PAD}" y="${by}" width="${barMaxW}" height="${barH}" rx="10" fill="${COLORS.faint}" opacity="0.5"/>
    <rect x="${PAD}" y="${by}" width="${bw}" height="${barH}" rx="10" fill="${b.color || COLORS.blue}"/>
    <text x="${PAD + 24}" y="${by + barH / 2 + 8}" font-family="Segoe UI, system-ui, sans-serif" font-weight="800" font-size="23" fill="${COLORS.white}">${esc(b.display)}</text>
    `;
  });
  return `
  ${chrome({ index, total, kicker, badge: true })}
  ${intro ? wrapParagraph(intro, PAD, 300, 30, 30, COLORS.white, 38) : ''}
  ${barsSvg}
  ${note ? wrapParagraph(note, PAD, y + bars.length * (barH + gap) + 32, 40, 16, COLORS.grey) : ''}
  ${sourceLine(source)}
  `;
}

function slideQuote({ kicker, quote, attribution, value, source, index, total }) {
  const lines = wrap(quote, 26);
  const fontSize = 34;
  const lineH = fontSize * 1.3;
  let y = 370;
  return `
  ${chrome({ index, total, kicker, badge: true })}
  <text x="${PAD}" y="320" font-family="Georgia, serif" font-weight="700" font-size="90" fill="${COLORS.blue}" opacity="0.35">&#8220;</text>
  <text font-family="Segoe UI, system-ui, sans-serif" font-weight="700" font-size="${fontSize}" fill="${COLORS.white}" letter-spacing="-0.5">${lines
    .map((l, i) => `<tspan x="${PAD}" y="${y + i * lineH}">${esc(l)}</tspan>`)
    .join('')}</text>
  ${value ? `<text x="${PAD}" y="${y + lines.length * lineH + 56}" font-family="Segoe UI, system-ui, sans-serif" font-weight="900" font-size="52" fill="${COLORS.red}">${esc(value)}</text>` : ''}
  <text x="${PAD}" y="${H - 120}" font-family="Segoe UI, system-ui, sans-serif" font-size="16" font-weight="600" fill="${COLORS.grey}">— ${esc(attribution)}</text>
  ${sourceLine(source)}
  `;
}

function slideNested({ kicker, intro, outer, inner, note, source, index, total }) {
  const cx = W / 2;
  const rOuter = 175;
  const rInner = 103;

  const introLines = intro ? wrap(intro, 34) : [];
  const introTop = 300;
  const introLineH = 32;
  const introBottom = introTop + Math.max(0, introLines.length - 1) * introLineH + 12;

  const labelY = introBottom + 46;
  const cy = labelY + rOuter + 32;
  const noteY = cy + rOuter + 56;

  return `
  ${chrome({ index, total, kicker, badge: true })}
  ${intro ? wrapParagraph(intro, PAD, introTop, 34, 24, COLORS.white, introLineH) : ''}
  <circle cx="${cx}" cy="${cy}" r="${rOuter}" fill="${COLORS.blue}22" stroke="${COLORS.blue}" stroke-width="2"/>
  <circle cx="${cx}" cy="${cy - 27}" r="${rInner}" fill="${COLORS.red}22" stroke="${COLORS.red}" stroke-width="2"/>
  <text x="${cx}" y="${labelY}" text-anchor="middle" font-family="Segoe UI, system-ui, sans-serif" font-weight="700" font-size="13" letter-spacing="1" fill="${COLORS.blue}">${esc(outer.label.toUpperCase())}</text>
  <text x="${cx}" y="${cy + rOuter - 20}" text-anchor="middle" font-family="Segoe UI, system-ui, sans-serif" font-weight="900" font-size="26" fill="${COLORS.blue}">${esc(outer.value)}</text>
  <text x="${cx}" y="${cy - 90}" text-anchor="middle" font-family="Segoe UI, system-ui, sans-serif" font-weight="700" font-size="11" letter-spacing="1" fill="${COLORS.red}">${esc(inner.label.toUpperCase())}</text>
  <text x="${cx}" y="${cy - 52}" text-anchor="middle" font-family="Segoe UI, system-ui, sans-serif" font-weight="900" font-size="22" fill="${COLORS.red}">${esc(inner.value)}</text>
  ${note ? wrapParagraph(note, PAD, noteY, 44, 16, COLORS.grey) : ''}
  ${sourceLine(source)}
  `;
}

function slideProjection({ kicker, intro, value, note, source, index, total }) {
  return `
  ${chrome({ index, total, kicker, badge: true })}
  ${intro ? wrapParagraph(intro, PAD, 320, 30, 28, COLORS.white, 36) : ''}
  <text x="${PAD}" y="540" font-family="Segoe UI, system-ui, sans-serif" font-weight="900" font-size="88" letter-spacing="-2" fill="${COLORS.amber}">${esc(value)}</text>
  <path d="M ${PAD} 590 Q ${W / 2} 540 ${W - PAD} 470" fill="none" stroke="${COLORS.amber}" stroke-width="3" stroke-dasharray="10 10" opacity="0.6"/>
  ${note ? wrapParagraph(note, PAD, 660, 40, 16, COLORS.grey) : ''}
  ${sourceLine(source)}
  `;
}

function slideCta({ text, index, total }) {
  return memeSlide({ text, index, total });
}

const BUILDERS = {
  meme: memeSlide,
  big_number: slideBigNumber,
  comparison_bars: slideComparisonBars,
  quote: slideQuote,
  nested: slideNested,
  projection: slideProjection,
  cta: slideCta,
};

function buildSlideSvg(slide, index, total) {
  const fn = BUILDERS[slide.kind];
  if (!fn) throw new Error(`Slide kind inconnu : ${slide.kind}`);
  const inner = fn({ ...slide, index, total });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="${COLORS.bg}"/>
  ${inner}
</svg>`;
}

function renderPost(postId, slides) {
  const outDir = path.join(__dirname, '..', 'instagram', 'content', 'posts', 'exports', postId);
  fs.mkdirSync(outDir, { recursive: true });
  slides.forEach((slide, i) => {
    const svg = buildSlideSvg(slide, i, slides.length);
    const resvg = new Resvg(svg, { fitTo: { mode: 'width', value: W }, font: { loadSystemFonts: true } });
    const png = resvg.render().asPng();
    const dst = path.join(outDir, `slide-${i + 1}.png`);
    fs.writeFileSync(dst, png);
    console.log(`  slide-${i + 1}.png (${Math.round(png.length / 1024)} KB)`);
  });
  console.log(`\n${slides.length} slides générées → instagram/content/posts/exports/${postId}/`);
}

// ── Données des posts ────────────────────────────────────────────────────
// Une entrée par post_id. Reprend le contenu des fichiers content/posts/*.md.

const POSTS = {
  '2026-09-22-cout-interets-dette-2026': [
    {
      kind: 'meme',
      tag: 'Réaction officielle',
      text: "Bonne nouvelle ! On a enfin trouvé un budget qui dépasse ses objectifs chaque année !!",
    },
    {
      kind: 'meme',
      photo: 'macron-rigole',
      text: "Et oui ! L'état socialiste vous a endetté de +2 788€ supplémentaires (hors intérêts évidemment) par rapport à l'année dernière !! et c'est pas fini hihi ! Alors ? Merci qui ?! :)",
    },
    {
      kind: 'big_number',
      kicker: 'Charge de la dette publique · 2026',
      value: '77,4',
      unit: 'milliards d’euros — rien que les intérêts',
      delta: '+12 Md€ vs 2025',
      deltaColor: COLORS.red,
      note: 'Sans rembourser un centime de capital.',
      source: 'Cour des comptes, rapport du 25/06/2026',
    },
    {
      kind: 'comparison_bars',
      kicker: 'Comparaison budgétaire',
      intro: 'Le budget de toute l’Éducation nationale pour 2026 ?',
      bars: [
        { label: 'Intérêts de la dette', value: 77.4, display: '77,4 Md€', color: COLORS.red },
        { label: 'Éducation nationale', value: 64.5, display: '64,5 Md€', color: COLORS.blue },
      ],
      note: 'Les intérêts de la dette coûtent plus cher que d’apprendre à lire à tout un pays.',
      source: 'PLF 2026, mission Enseignement scolaire — Sénat',
    },
    {
      kind: 'quote',
      kicker: 'Déclaration récente',
      quote: 'La charge de la dette dépassera 80 milliards d’euros en 2026.',
      attribution: 'Amélie de Montchalin, présidente de la Cour des comptes',
      source: 'Le Parisien, interview du 21/09/2026',
    },
    {
      kind: 'nested',
      kicker: 'Attention au périmètre',
      intro: 'Ces 77-80 Md€ concernent TOUTES les administrations publiques.',
      outer: { label: 'Toutes administrations (APU)', value: '77–80 Md€' },
      inner: { label: 'Budget de l’État seul', value: '59,3 Md€' },
      note: 'La seule charge portée par le budget de l’État est nettement plus basse. Le message reste vrai, mais le périmètre compte.',
      source: 'PLF 2026, mission Engagements financiers de l’État — Sénat',
    },
    {
      kind: 'projection',
      kicker: 'Et demain ?',
      intro: 'Si rien ne change, la Cour des comptes évoque déjà :',
      value: '~100 Md€',
      note: 'D’ici la fin de la décennie, à politique budgétaire inchangée (horizon non figé selon les sources).',
      source: 'Cour des comptes / PLF 2026',
    },
    {
      kind: 'cta',
      text: 'Enregistre ce chiffre pour le sortir au prochain débat sur le budget 2027.',
      sub: 'Sources complètes en légende · le-francais-moyen.com',
    },
  ],
};

if (require.main === module) {
  const postId = process.argv[2];
  if (!postId) {
    console.log('Posts disponibles :', Object.keys(POSTS).join(', '));
    console.log('Usage : node scripts/generate-ig-carousel.js <post_id>');
    process.exit(postId ? 1 : 0);
  }
  const slides = POSTS[postId];
  if (!slides) {
    console.error(`Post_id inconnu : ${postId}. Disponibles : ${Object.keys(POSTS).join(', ')}`);
    process.exit(1);
  }
  console.log(`Génération du carrousel pour ${postId}...`);
  renderPost(postId, slides);
}

module.exports = { renderPost, buildSlideSvg, POSTS };
