#!/usr/bin/env node
/**
 * Scrape Wikipedia 2027 presidential polls and update data/sondages-2027.json
 * Run: node _scrape_sondages.js            (fetches Wikipedia)
 *      node _scrape_sondages.js page.json  (parses a saved API response, for tests)
 * Called by: .github/workflows/sondages-refresh.yml
 *
 * Columns are mapped from each table's header row (candidate names), not from a
 * fixed position: Wikipedia adds/removes candidate columns as the race evolves
 * (e.g. Lisnard added in 2026), which silently broke the former fixed mapping.
 */

const https = require('https');
const fs    = require('fs');
const path  = require('path');

const OUT_FILE = path.join(__dirname, 'data', 'sondages-2027.json');
const WIKI_TITLE = "Liste de sondages sur l'élection présidentielle française de 2027";
// Wikimedia refuses requests without a descriptive User-Agent (HTTP 403).
const USER_AGENT = 'LeFrancaisMoyenBot/1.1 (https://le-francais-moyen.com/a-propos/)';

// Header label (normalised, lowercase, no accents) → key in JSON
const NAME_KEYS = {
  'arthaud': 'arthaud', 'poutou': 'poutou', 'melenchon': 'melenchon', 'roussel': 'roussel',
  'tondelier': 'tondelier', 'glucksmann': 'glucksmann', 'faure': 'faure', 'attal': 'attal',
  'philippe': 'philippe', 'villepin': 'villepin', 'retailleau': 'retailleau', 'lisnard': 'lisnard',
  'wauquiez': 'wauquiez', 'lassalle': 'lassalle', 'dupont-aignan': 'dupont_aignan',
  'le pen': 'le_pen', 'bardella': 'bardella', 'zemmour': 'zemmour', 'ruffin': 'ruffin',
  'hollande': 'hollande', 'darmanin': 'darmanin', 'knafo': 'knafo',
};

const MONTHS = {
  'janvier': '01', 'fevrier': '02', 'mars': '03', 'avril': '04', 'mai': '05', 'juin': '06',
  'juillet': '07', 'aout': '08', 'septembre': '09', 'octobre': '10', 'novembre': '11', 'decembre': '12',
};

function fetch(url) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { 'User-Agent': USER_AGENT } }, res => {
      if (res.statusCode !== 200) {
        reject(new Error(`HTTP ${res.statusCode} for ${url}`));
        res.resume();
        return;
      }
      let data = '';
      res.setEncoding('utf8');
      res.on('data', c => data += c);
      res.on('end', () => resolve(data));
    }).on('error', reject);
  });
}

const deaccent = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '');

function parseNum(s) {
  if (!s) return null;
  const m = s.trim().match(/^<?\s*(\d+(?:[,.]\d+)?)/);
  if (!m) return null;
  return parseFloat(m[1].replace(',', '.'));
}

// "36Bardella" / "14,5 Glucksmann" → key of the named candidate, if known
function keyFromCell(raw) {
  const m = (raw || '').match(/^\s*\d+(?:[,.]\d+)?\s*(.+)$/);
  if (!m) return null;
  return keyFromLabel(m[1]);
}

function keyFromLabel(label) {
  const l = deaccent(label.toLowerCase());
  for (const [name, key] of Object.entries(NAME_KEYS)) {
    if (l.includes(name)) return key;
  }
  return null;
}

function cleanText(inner) {
  return inner
    .replace(/<sup[\s\S]*?<\/sup>/gi, '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/\[.*?\]/g, '')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function htmlToRows(html) {
  const rows = [];
  const rowRe = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
  let rowMatch;
  while ((rowMatch = rowRe.exec(html)) !== null) {
    const cellRe = /<t([dh])([^>]*)>([\s\S]*?)<\/t[dh]>/gi;
    const cells = [];
    let cellMatch;
    while ((cellMatch = cellRe.exec(rowMatch[1])) !== null) {
      const attrs = cellMatch[2];
      const colspanM = attrs.match(/colspan="?(\d+)"?/);
      const rowspanM = attrs.match(/rowspan="?(\d+)"?/);
      cells.push({
        header: cellMatch[1] === 'h',
        text: cleanText(cellMatch[3]),
        colspan: colspanM ? parseInt(colspanM[1], 10) : 1,
        rowspan: rowspanM ? parseInt(rowspanM[1], 10) : 1,
      });
    }
    if (cells.length > 0) rows.push(cells);
  }
  return rows;
}

// Expand rowspan/colspan into a rectangular grid; also flags the first grid row
// of each poll (the row that carries its own "Sondeur" cell).
function toGrid(rows) {
  const grid = [];
  const pending = {};
  for (const row of rows) {
    const out = [];
    let ci = 0, k = 0;
    let ownsFirstCell = false;
    while (ci < 40) {
      if (pending[ci] && pending[ci].rem > 0) {
        out.push(pending[ci].val);
        pending[ci].rem--;
        ci++;
        continue;
      }
      if (k >= row.length) break;
      const cell = row[k++];
      if (ci === 0) ownsFirstCell = true;
      for (let s = 0; s < cell.colspan; s++) {
        out.push(cell.text);
        if (cell.rowspan > 1) pending[ci + s] = { val: cell.text, rem: cell.rowspan - 1 };
      }
      ci += cell.colspan;
    }
    grid.push({ cells: out, header: row.every(c => c.header), ownsFirstCell, single: row.length === 1 });
  }
  return grid;
}

function parseDate(rawDate) {
  const d = deaccent(rawDate.toLowerCase());
  // Use the LAST month named ("26 novembre-3 decembre" → decembre) and the number before it
  let best = null;
  for (const [name, num] of Object.entries(MONTHS)) {
    const re = new RegExp(`(\\d{1,2})\\s*(?:er)?\\s*${name}`, 'g');
    let m;
    while ((m = re.exec(d)) !== null) {
      if (!best || m.index > best.index) best = { index: m.index, month: num, day: m[1].padStart(2, '0') };
    }
  }
  if (!best) return null;
  const y = d.match(/(20\d\d)/);
  return { month: best.month, day: best.day, year: y ? parseInt(y[1], 10) : null };
}

function parseTable(rows) {
  const grid = toGrid(rows);
  const headerRow = grid.find(r => r.header && r.cells.some(c => /sondeur/i.test(c)));
  if (!headerRow) return [];
  const colKeys = headerRow.cells.map((label, i) => {
    if (i < 3) return null;
    if (/^autres?/i.test(label)) return null;
    if (/^candidat/i.test(label)) return 'dynamic';   // "CandidatRN", "CandidatEPR"…
    return keyFromLabel(label);
  });
  if (!colKeys.includes('melenchon')) return [];     // not a 1st-round table

  const polls = [];
  for (const row of grid) {
    if (row.header || row.single || !row.ownsFirstCell) continue; // main hypothesis only
    const [institut, rawDate, rawN] = row.cells;
    if (!institut || !rawDate || /sondeur/i.test(institut)) continue;
    const date = parseDate(rawDate);
    if (!date) continue;
    const scores = {};
    colKeys.forEach((key, i) => {
      if (!key) return;
      const val = row.cells[i];
      const num = parseNum(val);
      if (num === null) return;
      const k = key === 'dynamic' ? keyFromCell(val) : key;
      if (k) scores[k] = num;
    });
    if (Object.keys(scores).length < 4) continue;
    polls.push({
      _date: date,
      institute: institut.replace(/\s*pour\s.*$/i, '').trim() || institut,
      client: (institut.match(/pour\s(.*)$/i) || [])[1] || undefined,
      n: parseNum((rawN || '').replace(/\s/g, '')),
      scores,
    });
  }
  return polls;
}

// Tables are ordered newest → oldest; infer the year when a row omits it.
function assignYears(polls, startYear) {
  let year = startYear;
  let lastMonth = 13;
  return polls.map(p => {
    const month = parseInt(p._date.month, 10);
    if (p._date.year) year = p._date.year;
    else if (month > lastMonth + 1) year--;
    lastMonth = month;
    const { _date, ...rest } = p;
    return { date: `${year}-${_date.month}-${_date.day}`, ...rest };
  });
}

async function main() {
  let raw;
  if (process.argv[2]) {
    raw = fs.readFileSync(process.argv[2], 'utf8');
  } else {
    console.log('Fetching Wikipedia…');
    const apiUrl = `https://fr.wikipedia.org/w/api.php?action=parse&page=${encodeURIComponent(WIKI_TITLE)}&prop=text&format=json&formatversion=2`;
    raw = await fetch(apiUrl);
  }
  const json = JSON.parse(raw);
  const html = typeof json.parse?.text === 'string' ? json.parse.text : (json.parse?.text?.['*'] || '');
  if (!html) throw new Error('Empty Wikipedia response');

  const tableRe = /<table[^>]*class="[^"]*wikitable[^"]*"[^>]*>([\s\S]*?)<\/table>/gi;
  const parsed = [];
  let m;
  while ((m = tableRe.exec(html)) !== null) {
    parsed.push(...parseTable(htmlToRows(m[1])));
  }
  if (parsed.length < 10) throw new Error(`Only ${parsed.length} polls parsed — table layout changed?`);

  const today = new Date();
  const withYears = assignYears(parsed, today.getUTCFullYear())
    .filter(p => p.date <= today.toISOString().slice(0, 10));

  // Dedupe (same institute + date + client): keep first occurrence (newest table)
  const seen = new Set();
  const fresh = withYears.filter(p => {
    const key = `${p.date}|${p.institute}|${p.client || ''}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  let existing = { polls: [] };
  if (fs.existsSync(OUT_FILE)) existing = JSON.parse(fs.readFileSync(OUT_FILE, 'utf8'));

  // Wikipedia is the source of truth; keep older manual entries it no longer lists
  const oldest = fresh.reduce((a, p) => (p.date < a ? p.date : a), '9999');
  const kept = (existing.polls || []).filter(p => p.date < oldest);
  const merged = [...fresh, ...kept].sort((a, b) => b.date.localeCompare(a.date));

  const out = { ...existing, updated: today.toISOString().slice(0, 10), polls: merged };
  fs.writeFileSync(OUT_FILE, JSON.stringify(out, null, 2) + '\n');
  console.log(`✓ Saved ${merged.length} polls (${fresh.length} from Wikipedia) — latest ${merged[0].date} ${merged[0].institute}`);
}

main().catch(e => { console.error(e); process.exit(1); });
