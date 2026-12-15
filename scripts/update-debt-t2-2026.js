/**
 * update-debt-t2-2026.js
 * Mise à jour de la base dette : T1 2026 → T2 2026
 *   INSEE, Informations rapides n° 239 du 29 septembre 2026 :
 *   dette Maastricht fin juin 2026 = 3 595,5 Md€, 119,0 % du PIB (+59,6 Md€ sur le trimestre)
 *
 * Règles :
 *  - Seules les pages « evergreen » (chiffre courant) sont modifiées.
 *  - Les articles d'actualité datés (budget 2026, Cour des comptes, PIB T1, inflation juin…)
 *    restent dans leur contexte de publication.
 *  - Les séries historiques (tableaux, tableaux JS) ne sont pas touchées : on ne remplace que
 *    des formulations « valeur courante » (avec unité, libellé ou date de publication).
 *
 * Usage : node scripts/update-debt-t2-2026.js [--dry-run]
 */

const fs   = require('fs');
const path = require('path');

const DRY  = process.argv.includes('--dry-run');
const ROOT = path.join(__dirname, '..');

const FILES = [
  'index.html',
  'a-propos/index.html',
  'dette/index.html',
  'dette/widget.html',
  'fiscalite/index.html',
  'widget-dette-publique-france/index.html',
  'weekly/latest.html',
  'llms.txt',
  'questions/index.html',
  'questions/combien-coute-l-etat.html',
  'questions/combien-coutent-les-interets-de-la-dette.html',
  'questions/comment-est-calculee-la-dette-publique.html',
  'questions/comment-reduire-la-dette-francaise.html',
  'questions/creanciers-dette-france-qui-finance.html',
  'questions/dette-france-allemagne.html',
  'questions/dette-france-italie-grece.html',
  'questions/dette-france-par-habitant.html',
  'questions/dette-publique-depuis-1974.html',
  'questions/dette-publique-france-2026.html',
  'questions/effet-boule-de-neige-dette-france.html',
  'questions/la-france-peut-elle-faire-faillite.html',
  'questions/nombre-de-taxes-en-france.html',
  'questions/pourquoi-la-dette-augmente.html',
  'questions/pourquoi-la-france-est-endettee.html',
  'questions/pourquoi-la-france-ne-rembourse-pas-sa-dette.html',
  'questions/quel-est-le-deficit-de-la-france.html',
  'questions/quelle-est-la-dette-de-la-france.html',
  'questions/quelle-est-la-difference-entre-la-dette-et-le-deficit.html',
  'questions/qui-detient-la-dette-francaise.html',
  'questions/sources-dette-publique-france.html',
];

// [regex | string, replacement] — appliqués dans l'ordre
const RULES = [
  // Constantes JS du compteur
  ['3_536_100_000_000', '3_595_500_000_000'],
  ['3536100000000',     '3595500000000'],
  ['3536.1e9',          '3595.5e9'],
  // Date de référence du compteur (fin T1 → fin T2)
  [/new Date\('2026-04-01T00:00:00Z'\)/g, "new Date('2026-07-01T00:00:00Z')"],

  // Montants
  ['3 536 100 000 000', '3 595 500 000 000'],
  ['3 536,1',           '3 595,5'],
  ['3&nbsp;536,1',      '3&nbsp;595,5'],
  [/3 536(?=\s?(Md€|milliards|Mds))/g, '3 596'],
  ['3,536.1 billion',   '3,595.5 billion'],
  [/€3,536(?=\s?bn| billion)/g, '€3,596'],

  // Ratio (formulations avec unité uniquement — jamais les nombres nus des séries)
  ['117,5 %',      '119,0 %'],
  ['117,5&nbsp;%', '119,0&nbsp;%'],
  ['117,5%',       '119,0%'],
  ['117.5% of GDP','119.0% of GDP'],
  ['117.5%',       '119.0%'],

  // Par habitant : 3 595,5 Md€ ÷ 69,1 M hab. (INSEE, 1er janvier 2026) ≈ 52 000 €
  [/51 ?700 ?€/g,  '52 000 €'],
  ['51 700 euros', '52 000 euros'],
  [/~51 ?700/g,    '~52 000'],
  [/51 200 ?€ par habitant/g, '52 000 € par habitant'],

  // Dates de publication et périodes de référence (contextes dette uniquement)
  [/(publi(?:é|ée|és|ées|cation)[^<]{0,6}le )25 juin 2026/g, '$129 septembre 2026'],
  [/(publi(?:é|ée|és|ées|cation)[^<]{0,6}le )25\/06\/2026/g, '$129/09/2026'],
  [/\(publication 25\/06\/2026\)/g, '(publication 29/09/2026)'],
  [/INSEE, 25 juin 2026/g,          'INSEE, 29 septembre 2026'],
  [/T1 2026 \(25 juin 2026\)/g,     'T2 2026 (29 septembre 2026)'],
  [/Mis à jour le 25 juin 2026/g,   'Mis à jour le 15 décembre 2026'],
  [/Mis à jour le 25\/06\/2026/g,   'Mis à jour le 15/12/2026'],
  [/T1 2026 \(31 mars 2026\)/g,     'T2 2026 (30 juin 2026)'],

  [/INSEE T1 2026/g,                       'INSEE T2 2026'],
  [/[Cc]omptes nationaux( trimestriels)? T1 2026/g, m => m.replace('T1 2026', 'T2 2026')],
  [/dette Maastricht T1 2026/g,            'dette Maastricht T2 2026'],
  [/[Dd]ette( publique)?( \/ PIB)? au T1 2026/g, m => m.replace('T1 2026', 'T2 2026')],
  [/[Dd]ette( publique)? T1 2026/g,        m => m.replace('T1 2026', 'T2 2026')],
  [/dette publique, T1 2026/g,             'dette publique, T2 2026'],
  [/dette actuelle T1 2026/g,              'dette actuelle T2 2026'],
  [/(Stock de référence|dette totale|par habitant|PIB estimé) \(T1 2026\)/g, '$1 (T2 2026)'],
  [/PIB estimé T1 2026/g,                  'PIB estimé T2 2026'],
  // Montant/ratio suivi de « au T1 2026 » ou « (T1 2026) » dans la même phrase
  [/((?:3 595,5|3 596|119,0|52 000)[^<.]{0,60}?)au T1 2026/g, '$1au T2 2026'],
  [/((?:3 595,5|3 596|119,0|52 000)[^<.]{0,60}?)\(T1 2026\)/g, '$1(T2 2026)'],
  [/au T1 2026([^<.]{0,40}?(?:3 595,5|3 596|119,0 %|52 000))/g, 'au T2 2026$1'],
  [/Au T1 2026, à 119,0 %/g,               'Au T2 2026, à 119,0 %'],
  [/at Q1 2026/g,                          'at Q2 2026'],

  // PIB nominal implicite : 3 595,5 / 1,19 ≈ 3 021 Md€
  ['~3 009 Md€', '~3 021 Md€'],

  // Variation trimestrielle
  [/\+75,6 Md€ (sur|en) un trimestre/g, '+59,6 Md€ $1 un trimestre'],
  ['La mise à jour T1 2026 a été réalisée le 25 juin 2026. La prochaine publication (T2 2026) est attendue fin septembre 2026.',
   'La mise à jour T2 2026 a été réalisée le 29 septembre 2026. La prochaine publication (T3 2026) est attendue en décembre 2026.'],
];

function apply(content) {
  let n = 0;
  for (const [from, to] of RULES) {
    if (typeof from === 'string') {
      if (content.includes(from)) { n += content.split(from).length - 1; content = content.split(from).join(to); }
    } else {
      const m = content.match(from);
      if (m) { n += m.length; content = content.replace(from, to); }
    }
  }
  return { content, n };
}

let files = 0, total = 0;
for (const rel of FILES) {
  const p = path.join(ROOT, rel);
  if (!fs.existsSync(p)) { console.warn('⚠ introuvable :', rel); continue; }
  const orig = fs.readFileSync(p, 'utf8');
  const { content, n } = apply(orig);
  if (!n) { console.log('  (aucun changement)', rel); continue; }
  if (!DRY) fs.writeFileSync(p, content, 'utf8');
  console.log(`${DRY ? '[DRY] ' : '✓ '}${rel} — ${n} remplacement(s)`);
  files++; total += n;
}
console.log(`\n${DRY ? '[DRY RUN]' : 'TERMINÉ'} — ${files} fichiers, ${total} remplacements.`);
