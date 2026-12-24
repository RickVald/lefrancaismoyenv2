/**
 * update-debt-t3-2026.js
 * Base dette : T2 2026 → T3 2026
 *   INSEE, Informations rapides n° 312 du 18 décembre 2026 (insee.fr/fr/statistiques/9203481) :
 *   dette Maastricht fin septembre 2026 = 3 631,2 Md€, 119,6 % du PIB (+37,4 Md€ sur le trimestre)
 *   T2 2026 révisé : 3 593,8 Md€, 118,9 % (publié initialement 3 595,5 Md€, 119,0 %)
 *
 * Seules les pages « evergreen » sont modifiées ; les articles datés gardent leurs chiffres.
 * Les lignes d'historique (<tr> commençant par T1/T2 2026) sont protégées, puis une ligne T3 est ajoutée.
 *
 * Usage : node scripts/update-debt-t3-2026.js [--dry-run]
 */
const fs = require('fs'), path = require('path');
const DRY = process.argv.includes('--dry-run');
const ROOT = path.join(__dirname, '..');
const TODAY = { fr: '24 décembre 2026', iso: '2026-12-24' };

const q = s => `questions/${s}.html`;
const FILES = [
  'index.html', 'a-propos/index.html', 'dette/index.html', 'dette/widget.html', 'fiscalite/index.html',
  'widget-dette-publique-france/index.html', 'weekly/latest.html', 'questions/index.html',
  'programmes/le-pen-2027/index.html', 'programmes/melenchon-2027/index.html', 'programmes/lisnard-2027/index.html',
  ...['combien-coute-l-etat', 'combien-coutent-les-interets-de-la-dette', 'comment-est-calculee-la-dette-publique',
    'comment-reduire-la-dette-francaise', 'creanciers-dette-france-qui-finance', 'dette-france-allemagne',
    'dette-france-italie-grece', 'dette-france-par-habitant', 'dette-publique-depuis-1974', 'dette-publique-france-2026',
    'effet-boule-de-neige-dette-france', 'la-france-peut-elle-faire-faillite', 'nombre-de-taxes-en-france',
    'pourquoi-la-dette-augmente', 'pourquoi-la-france-est-endettee', 'pourquoi-la-france-ne-rembourse-pas-sa-dette',
    'quel-est-le-deficit-de-la-france', 'quelle-est-la-dette-de-la-france',
    'quelle-est-la-difference-entre-la-dette-et-le-deficit', 'qui-detient-la-dette-francaise',
    'sources-dette-publique-france'].map(q),
];

const RULES = [
  [/3_595_500_000_000/g, '3_631_200_000_000'], [/3595500000000/g, '3631200000000'], [/3595\.5(?!\d)/g, '3631.2'],
  [/2026-07-01T00:00:00Z/g, '2026-10-01T00:00:00Z'],
  [/3( |&nbsp;| | )595,5/g, '3$1631,2'], [/3( |&nbsp;| | )59[56](?=(<\/strong>)?( |&nbsp;| | )?(Md€|milliards))/g, '3$1631'],
  [/3,595\.5/g, '3,631.2'], [/€3,596/g, '€3,631'],
  [/€3\.536 trillion/g, '€3.631 trillion'], [/€51,700/g, '€52,500'], [/€52,000/g, '€52,500'],
  [/119,0/g, '119,6'], [/119\.0/g, '119.6'],
  [/52( |&nbsp;| | )000(?=( |&nbsp;| | )?(€|euros))/g, '52$1500'], [/~52 000/g, '~52 500'],
  [/3 021 Md€/g, '3 036 Md€'],
  [/29 septembre 2026/g, '18 décembre 2026'], [/29 September 2026/g, '18 December 2026'], [/29\/09\/2026/g, '18/12/2026'],
  [/(?<!Croissance France )(?<!PIB )(?<!chômage, )T2 2026/g, 'T3 2026'], [/Q[12] 2026/g, 'Q3 2026'],
  [/([Ff])in juin 2026 \(T2\)/g, '$1in septembre 2026 (T3)'], [/([Ff])in juin 2026/g, '$1in septembre 2026'],
  [/30 juin 2026/g, '30 septembre 2026'], [/30\/06\/2026/g, '30/09/2026'],
  [/25\/06\/2026/g, '18/12/2026'],
  [/T3 2026 \(27 mars 2026\)/g, 'T3 2026 (18 décembre 2026)'],
  [/La prochaine publication \(T3 2026\) est attendue en décembre 2026/g, 'La prochaine publication (T4 2026) est attendue fin mars 2027'],
  [/Mis à jour le 15 décembre 2026/g, `Mis à jour le ${TODAY.fr}`],
  [/("dateModified": ?")\d{4}-\d{2}-\d{2}/g, `$1${TODAY.iso}`],
  [/(modified_time" content=")\d{4}-\d{2}-\d{2}/g, `$1${TODAY.iso}`],
];

// Lignes d'historique : conservées telles quelles, T3 ajouté derrière T2
const HIST = /<tr[^>]*><td>(?:<strong>)?T[12] 2026(?:<\/strong>)?<\/td>.*?<\/tr>/g;
const T3_ROWS = {
  [q('dette-france-par-habitant')]:
    `<tr><td>T2 2026</td><td>3 595,5 Md€</td><td>69,1 M</td><td>52 000 €</td><td>119,0 %</td></tr>
        <tr><td>T3 2026</td><td class="td-hl">3 631,2 Md€</td><td>69,1 M</td><td class="td-hl">52 500 €</td><td class="td-hl">119,6 %</td></tr>`,
  [q('dette-publique-depuis-1974')]:
    `<tr><td>T2 2026</td><td>3 595,5</td><td>119,0 %</td><td>T2 2026 — INSEE (29/09/2026)</td></tr>
        <tr class="td-hl"><td><strong>T3 2026</strong></td><td><strong>3 631,2</strong></td><td><strong>119,6 %</strong></td><td><strong>T3 2026 — INSEE (18/12/2026)</strong></td></tr>`,
  [q('dette-publique-france-2026')]:
    `<tr><td>T2 2026</td><td>3 595,5</td><td>119,0 %</td><td>INSEE, 29 septembre 2026 (révisé depuis à 3 593,8 Md€ et 118,9 %)</td></tr>
            <tr class="highlight"><td>T3 2026</td><td><strong>3 631,2</strong></td><td><strong>119,6 %</strong></td><td>Dernier chiffre officiel (INSEE, 18 décembre 2026)</td></tr>`,
};

let files = 0, total = 0;
for (const rel of FILES) {
  const p = path.join(ROOT, rel), orig = fs.readFileSync(p, 'utf8');
  if (/631,2|3631200000000/.test(orig)) { console.log('  (déjà à jour)', rel); continue; }
  const kept = [];
  let s = orig.replace(HIST, m => { kept.push(m); return `@@HIST${kept.length - 1}@@`; }), n = 0;
  for (const [re, to] of RULES) s = s.replace(re, (...a) => { n++; return to.replace(/\$(\d)/g, (_, i) => a[i] ?? ''); });
  s = s.replace(/@@HIST(\d+)@@/g, (_, i) => /T2 2026/.test(kept[i].slice(0, 60)) && T3_ROWS[rel] ? T3_ROWS[rel] : kept[i]);
  if (!DRY && s !== orig) fs.writeFileSync(p, s);
  console.log(`${DRY ? '[DRY] ' : '✓ '}${rel} — ${n}`); files++; total += n;
}
console.log(`${files} fichiers, ${total} remplacements`);
