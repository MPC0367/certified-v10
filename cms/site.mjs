// Certified's part of the kit: where each text of this website is kept, and how new words reach every page.
//
//   index.html        the homepage, kept by hand: its English in the markup, its Thai in the CV_TH list of its first
//                     script, the few lines its script writes itself further down
//   data/*.json       the DJs' bios and roles, the shows' subtitles and descriptions, set titles, merch names
//   tools/build.mjs   every other page's words, in code. That code is never rewritten: new words for it are kept in
//   tools/site-src.js data/texts.json and laid over what the code says (cms/kit/overlay.mjs)
//
// After a change node tools/build.mjs makes every page again. The kit (cms/kit/) is the same for every website.
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { attr, classes, decode, escText, parse, walk } from './kit/html.mjs';
import { TAGS_INSIDE, attrRange, jsonStrings, keyed, noTags, pairs, quote, setKeyed, splice } from './kit/keyed.mjs';
import { byHand, keepWords, over, readWords, saveWords, tidyWords } from './kit/overlay.mjs';
import { fileOf, originalFile, originalOf, pictureField, pictureProblem, uploadedIn } from './kit/pictures.mjs';
import { pageShape } from './kit/shape.mjs';
import { limitOf } from './kit/words.mjs';

export const BASE = '/certified-v10/';
export const OVERLAY = 'data/texts.json';
const NOTE = 'Words typed in SPINE. texts: for texts that live in tools/build.mjs and tools/site-src.js, laid over what the code says; "was" is what it said when they were typed, so change the code and the code wins again. typed: for texts written into index.html and data/ themselves; it only remembers what a person had written there. Written by cms/, not by hand.';
const read = (root, f) => readFileSync(path.join(root, f), 'utf8');
const json = (root, f) => JSON.parse(read(root, f));

// ---------------------------------------------------------------- the lines the page scripts write themselves
/** tools/site-src.js: S = { next: ["Next set", "งานถัดไป"], ... }. Map name -> [{ words, start, end } en, th] */
export function runLines(src) {
  const from = src.indexOf('var S = {'), to = src.indexOf('\n  };', from), out = new Map();
  if (from < 0 || to < 0) throw new Error('the list of lines in tools/site-src.js is not where it was');
  const STR = '"((?:[^"\\\\\\n]|\\\\.)*)"', re = new RegExp(`\\b([a-zA-Z]+): \\[${STR}, ${STR}\\]`, 'g');
  re.lastIndex = from;
  for (let m; (m = re.exec(src)) && m.index < to;) {
    const end = m.index + m[0].length - 1, th = end - m[3].length - 2, en = th - 2 - m[2].length - 2;
    out.set(m[1], [{ words: JSON.parse(`"${m[2]}"`), start: en, end: en + m[2].length + 2 }, { words: JSON.parse(`"${m[3]}"`), start: th, end }]);
  }
  return out;
}
/** t("bk.name", "Your name"): the English a script falls back to. [{ key, words, start, end }] */
function fallbacks(src) {
  const re = /\bt\("([A-Za-z0-9._-]+)", ("(?:[^"\\\n]|\\.)*")\)/g, out = [];
  for (let m; (m = re.exec(src));) { const end = m.index + m[0].length - 1; out.push({ key: m[1], words: JSON.parse(m[2]), start: end - m[2].length, end }); }
  return out;
}
/** tools/site-src.js with the words from SPINE laid over it. */
export function withWords(src, overlay) {
  const edits = [], lay = (r, key, lang) => { const v = over(overlay, key, lang, r.words); if (v !== r.words) edits.push([r.start, r.end, quote(v)]); };
  for (const [name, [en, th]] of runLines(src)) { lay(en, `run.${name}`, 'en'); lay(th, `run.${name}`, 'th'); }
  for (const f of fallbacks(src)) lay(f, f.key, 'en');
  return splice(src, edits);
}

/** The homepage's two scripts: the Thai list (the first plain one) and the page's own (the last). */
function homeScripts(html) {
  const a = html.indexOf('<script>\n') + 9, b = html.indexOf('\n</script>', a), c = html.lastIndexOf('<script>\n') + 9, d = html.indexOf('\n</script>', c);
  if (!html.slice(a, b).includes('window.CV_TH') || c <= a) throw new Error('the homepage’s scripts are not where they were');
  return { dict: [a, b], run: [c, d] };
}
/** Every line the homepage's script writes: its English places. Map key -> [{ words, start, end }] */
function homeLines(html) {
  const { run: [c, d] } = homeScripts(html), out = pairs(html, c, d);
  for (const f of fallbacks(html.slice(c, d))) { if (!out.has(f.key)) out.set(f.key, []); out.get(f.key).push({ words: f.words, start: f.start + c, end: f.end + c }); }
  return out;
}
// the same lines, written in the homepage's markup for the moment before its script runs
const TWINS = [
  ['more.more', (el) => el.name === 'span' && classes(el.parent).includes('more__btn')],
  ['rooms.more', (el) => classes(el).includes('rooms__toggle-label')],
  ['shows.pre', (el) => attr(el, 'id') === 'cd-status'],
  ['jobs.closed', (el) => attr(el, 'id') === 'jobs-status'],
];
// and in the other pages' markup (tools/build.mjs writes them there from the script's own list)
const isTwin = (el) => TWINS.some(([, t]) => t(el)) || ['intake-state', 'intake-d', 'lead-pause'].includes(attr(el, 'id')) || attr(el, 'data-state') != null || classes(el).includes('sched__empty') || classes(el).includes('tag--red');

// ---------------------------------------------------------------- texts kept in data/*.json
function dataPlaces(root) {
  const out = new Map(), put = (key, file, at, langs = ['en', 'th']) => out.set(key, { file, at, langs });
  json(root, 'data/artists.json').artists.forEach((a, i) => { put(`ar.bio.${a.id}`, 'data/artists.json', `artists.${i}.bio`); put(`ar.role.${a.id}`, 'data/artists.json', `artists.${i}.role`); });
  json(root, 'data/sets.json').sets.forEach((s, i) => { put(`st.t.${s.id}`, 'data/sets.json', `sets.${i}.title`); if (s.by) put(`st.by.${s.id}`, 'data/sets.json', `sets.${i}.by`); });
  json(root, 'data/events.json').events.forEach((e, i) => { put(`ev.sub.${e.slug}`, 'data/events.json', `events.${i}.subtitle`); put(`ev.about.${e.slug}`, 'data/events.json', `events.${i}.about`); if (e.tickets?.text) put(`ev.tk.${e.slug}`, 'data/events.json', `events.${i}.tickets.text`); });
  json(root, 'data/merch.json').items.forEach((m, i) => { put(`mc.n.${m.id}`, 'data/merch.json', `items.${i}.name`); put(`mc.k.${m.id}`, 'data/merch.json', `items.${i}.kind`); put(`mc.o.${m.id}`, 'data/merch.json', `items.${i}.options`); });
  return out;
}

// ---------------------------------------------------------------- photographs
const HOME = { where: 'Home page', paths: { en: BASE, th: BASE } };
const DJ = [['mawon', 'MAWON'], ['ossy', 'OSSY'], ['tew', 'TEW'], ['wichaya', 'WICHAYA'], ['maxlerr', 'MAXLERR']];
/** home: shown on the homepage (data-pic marks it). data: [file, place, what it says while the original shows]. */
export const PICTURES = [
  { id: 'hero', w: 1920, h: 1080, label: 'Photo: the opening of the home page', home: true, link: BASE + '#top', tab: 'Home' },
  { id: 'unit', w: 1800, h: 1503, label: 'Photo: the whole unit', home: true, link: BASE + '#lineup', tab: 'Home', altKey: 'lineup.unitAlt' },
  { id: 'mc', w: 960, h: 1280, label: 'Photo: the MC beside “Commission the unit”', home: true, link: BASE + '#book', tab: 'Home', altKey: 'book.mcAlt' },
  ...DJ.map(([id, name], i) => ({ id, w: 900, h: 1125, label: `Photo: ${name}`, home: true, link: BASE + '#lineup', tab: 'DJs', ...(i < 4 ? { data: ['data/artists.json', `artists.${i}.photo`, `assets/img/photo-${id}.jpg`], page: `artists/${id}/` } : {}) })),
  { id: 'poster-wicked-sessions', w: 800, h: 1000, label: 'Poster: Wicked Sessions', home: true, link: BASE + '#shows', tab: 'Events', altKey: 'shows.posterAlt', data: ['data/events.json', 'events.wicked-sessions-2026.poster.src', 'assets/img/poster-wicked-sessions-2026.jpg'], page: 'events/wicked-sessions-2026/' },
  { id: 'poster-wingstop-vol-2', w: 640, h: 800, label: 'Poster: Certified x Wingstop Vol. 2', home: false, tab: 'Events', data: ['data/events.json', 'events.certified-x-wingstop-vol-2.poster.src', 'assets/img/poster-wingstop-vol-2.jpg'], page: 'events/certified-x-wingstop-vol-2/' },
].map((p) => {
  const on = p.home ? HOME : { where: 'Event page', paths: { en: BASE + p.page, th: BASE + p.page } };
  return { folder: 'certified', link: BASE + (p.page ?? ''), ...on, ...p };
});
const picOf = (key) => PICTURES.find((p) => `pic.${p.id}` === key);
/** "events.<slug>.poster.src" -> "events.2.poster.src" */
const placeIn = (root, [file, at]) => at.replace(/^events\.([a-z][a-z0-9-]*)\./, (m, slug) => `events.${json(root, file).events.findIndex((e) => e.slug === slug)}.`);
const homeImages = (html, id) => [...walk(parse(html))].filter((el) => el.name === 'img' && attr(el, 'data-pic') === `pic.${id}`);

// ---------------------------------------------------------------- where a text is, in words
const PAGES = [
  [/^$/, 'home', 'Home', 'Home page'], [/^artists\/([a-z0-9-]+)\/$/, 'dj-$1', 'DJs', '$1’s page'], [/^sets\/$/, 'sets', 'DJ sets', 'DJ sets page'],
  [/^events\/$/, 'events', 'Events', 'Events page'], [/^events\/([a-z0-9-]+)\/$/, 'event-$1', 'Events', 'Event page'], [/^booking\/$/, 'booking', 'Booking', 'Booking page'],
  [/^merch\/$/, 'merch', 'Merch', 'Merch page'], [/^merch\/([a-z0-9-]+)\/$/, 'merch-$1', 'Merch', 'Merch item page'], [/^internships\/$/, 'internships', 'Jobs', 'Internships page'],
];
function pageOf(root, file) {
  const at = file === '404.html' ? '404.html' : file.replace(/index\.html$/, '');
  for (const [re, id, tab, where] of PAGES) {
    const m = re.exec(at);
    if (!m) continue;
    const names = { DJs: () => json(root, 'data/artists.json').artists.find((a) => a.id === m[1])?.name, Events: () => json(root, 'data/events.json').events.find((e) => e.slug === m[1])?.title, Merch: () => json(root, 'data/merch.json').items.find((x) => x.id === m[1])?.name.en };
    const name = m[1] ? names[tab]?.() ?? m[1] : '';
    return { id: id.replace('$1', m[1] ?? ''), file, at, tab, where: tab === 'DJs' ? where.replace('$1', name) : m[1] ? `${where}: ${name}` : where };
  }
  return { id: at === '404.html' ? 'not-found' : at.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, ''), file, at, tab: 'Other pages', where: at === '404.html' ? 'Page not found' : at };
}
const SECTIONS = { top: 'Opening', spec: 'Spec sheet', lineup: 'The lineup', rooms: 'Rooms', shows: 'Next shift', book: 'Book the unit', jobs: 'Jobs' };
const up = (el, test) => { for (let x = el; x && x.name !== '#root'; x = x.parent) if (test(x)) return x; return null; };
const shared = (el) => { const x = up(el, (e) => ['skip', 'nav', 'sheet', 'footer', 'hud'].some((c) => classes(e).includes(c))); return x ? { skip: 'Top menu', nav: 'Top menu', sheet: 'Phone menu', footer: 'Footer', hud: 'Footer' }[classes(x).find((c) => ['skip', 'nav', 'sheet', 'footer', 'hud'].includes(c))] : null; };
function labelOf(u) {
  if (/^ar\.bio\./.test(u.key)) return 'Quote';
  if (u.kind === 'alt') return 'Photo description';
  if (u.kind === 'aria') return 'Read aloud by screen readers';
  if (u.kind === 'ph') return 'Hint in an empty box';
  if (up(u.el, (e) => /^h[1-6]$/.test(e.name) || classes(e).some((c) => /^(display|sec-head__label|setlead__title)$/.test(c)))) return 'Heading';
  if (up(u.el, (e) => e.name === 'a' || e.name === 'button')) return 'Button or link';
  if (up(u.el, (e) => e.name === 'p' || e.name === 'blockquote' || e.name === 'figcaption')) return 'Paragraph';
  if (up(u.el, (e) => e.name === 'li')) return 'List item';
  return 'Words';
}
/** A text SPINE shows but does not change, and why. */
const LOCKED = [
  [/^(ev\.(date|mon|time)|st\.rec)\.|^ar\.upd$/, 'This is written from the date in the website’s own list, so it changes with the date. O2 changes it.'],
  [/^shows\.(pre|v1)$/, 'The date, the door time and the countdown change together, so O2 changes them.'],
  [/^footer\.(d1|d2|count)$|^bk\.privacy$/, 'This line tells visitors what this website is and what it keeps, so O2 changes it.'],
  [/^o2\.label$/, 'O2’s credit is the same on every website O2 builds.'],
];
/** Where there is little room: how many letters fit, measured on the pages in both languages from 1440 down to 360 wide, one text at a
 *  time and all of them at once. The first line that matches counts. Every other text has room to grow (kit/words.mjs limitOf). */
const SHORT = [
  [/^nav\./, 7],                                                            // the top menu: one line
  [/^(sheet|sm)\./, 24],                                                    // the phone menu
  [/^bk\.opt$/, 10], [/^bk\.(type|time|setlen|venue|audience|budget|phone|web|contact|name|date|city|email|line|notes?)$/, 28],   // the booking form
  [/^ev\.bkk$/, 8], [/^ev\.thai$/, 9], [/^ev\.tz$/, 20],                   // the facts beside an event's name
  [/^mc\.notify$/, 16], [/^lineup\.go$/, 28],
];
const BUTTON = 40;   // any other button, on two lines at most
const roomOf = (key, label, mine) => SHORT.find(([re]) => re.test(key))?.[1] ?? (label === 'Button or link' && longest(mine) <= 30 ? BUTTON : limitOf(...Object.values(mine)));
const RUN_WHERE = { d: 'Countdown', h: 'Countdown', m: 'Countdown', s: 'Countdown' };

export const site = {
  name: 'certified', schema: 'certified.content/1',
  // where a visitor finds it, with a slash at the end: a publication counts as done once this address serves it
  url: `https://mpc0367.github.io${BASE}`,
  forbid: [],

  files(root) {
    const out = [];
    (function rec(dir) {
      for (const f of readdirSync(path.join(root, dir || '.')).sort()) {
        const p = dir ? `${dir}/${f}` : f;
        if (statSync(path.join(root, p)).isDirectory()) { if (!/^(\.git|\.github|node_modules|media|img|assets|content|cms|data|tools)$/.test(p)) rec(p); }
        else if (f.endsWith('.html')) out.push(p);
      }
    })('');
    return out.sort((a, b) => (b === 'index.html') - (a === 'index.html') || order(a) - order(b) || a.localeCompare(b));
  },

  build(root) { execFileSync(process.execPath, [path.join(root, 'tools', 'build.mjs')], { cwd: root, stdio: ['ignore', 'ignore', 'pipe'], timeout: 120000 }); },

  /** The website as it is: every text with its words now, every photograph with what it shows. places: every wording
   *  each text has anywhere (more than one: the pages do not agree, so the text is locked). own: what a person wrote for
   *  each text, SPINE's words not counted: its room to grow is counted from that, so no publication changes it. */
  read(root) {
    const files = this.files(root), source = Object.fromEntries([...files, 'assets/site.js', 'assets/site.css', 'sitemap.xml'].map((f) => [f, read(root, f)]));
    const fields = new Map(), content = {}, places = new Map(), own = new Map(), tagged = new Set(), words = readWords(path.join(root, OVERLAY));
    const see = (key, lang, v) => { if (!places.has(key)) places.set(key, { en: new Set(), th: new Set() }); places.get(key)[lang].add(v); };
    const pages = files.map((f) => { const p = pageOf(root, f); return { id: p.id, en: f, th: f }; });
    const thai = { home: pairs(source['index.html'], ...homeScripts(source['index.html']).dict), rest: new Map() };
    const js = source['assets/site.js'], cut = js.indexOf('window.CV_LEVELS');
    for (const [k, list] of pairs(js, 0, cut)) thai.rest.set(k, list.at(-1).words);
    const add = (key, meta, en, th) => {
      if (fields.has(key)) return;
      content[key] = th === undefined ? { en } : { en, th };
      const mine = Object.fromEntries(Object.entries(content[key]).map(([l, now]) => [l, byHand(words, key, l, now)]));
      own.set(key, mine);
      const lock = LOCKED.find(([re]) => re.test(key));
      const tokens = [...new Set((en.match(/\{[a-z]\}/g) ?? []))];
      fields.set(key, { key, kind: 'text', langs: th === undefined ? ['en'] : ['en', 'th'], type: 'line', ...meta, maxLen: Math.max(roomOf(key, meta.label, mine), longest(mine), longest(content[key])), required: true, ...(tokens.length ? { tokens } : {}), ...(lock ? { editable: false, protectReason: lock[1] } : {}) });
    };
    for (const file of files) {
      const p = pageOf(root, file), paths = { en: BASE + p.at, th: BASE + p.at };
      if (p.id !== 'not-found' && /^(home|sets|events|booking|merch|internships)$/.test(p.id)) this.seo(source[file], p, paths, add, see);
      for (const u of keyed(source[file])) {
        see(u.key, 'en', u.words);
        const said = (file === 'index.html' ? thai.home.get(u.key)?.at(-1).words : thai.rest.get(u.key)), th = said?.includes('<') ? noTags(said) : said;
        if (!u.plain || th !== said) tagged.add(u.key);
        if (th !== undefined) see(u.key, 'th', th);
        const chrome = shared(u.el), sec = up(u.el, (e) => e.name === 'section' && SECTIONS[attr(e, 'id')]), id = up(u.el, (e) => attr(e, 'id'));
        const meta = chrome ? { tab: 'Shared', section: chrome, where: file === 'index.html' ? 'Home page' : 'Every other page' } : { tab: p.tab, section: file === 'index.html' ? SECTIONS[attr(sec ?? {}, 'id')] ?? 'Home page' : p.where, where: p.where };
        add(u.key, { ...meta, label: labelOf(u), link: BASE + p.at + (id ? `#${attr(id, 'id')}` : ''), paths, ...(u.kind === 'text' ? {} : { type: 'alt' }) }, u.words, th);
      }
      if (file === 'index.html') {
        for (const [key, list] of homeLines(source[file])) {
          const th = thai.home.get(key)?.at(-1).words;
          for (const x of list) see(key, 'en', x.words);
          if (th === undefined) continue;
          see(key, 'th', th);
          add(key, { tab: 'Home', section: 'Lines the page writes itself', where: 'Home page', label: 'Words', link: BASE + '#' + ({ shows: 'shows', hero: 'top', set: 'lineup', jobs: 'jobs', rooms: 'rooms', more: 'spec' }[key.split('.')[0]] ?? 'top'), paths }, list[0].words, th);
        }
        const tree = parse(source[file]);
        for (const [key, is] of TWINS) for (const el of walk(tree)) if (el.name && is(el)) see(key, 'en', decode(source[file].slice(el.openEnd, el.closeStart)));
      }
    }
    const run = js.slice(cut);
    for (const f of fallbacks(run)) if (places.has(f.key)) see(f.key, 'en', f.words);
    const RUN_ON = { booking: /^(copied|copyFail|lineOpened|err|required|email|pickOne|dateNeeded|pastDate)/, internships: /^intake/, events: /^(tonight|upcoming|past|doorsIn|doorsOpen|onToday|over|tba|doors)$/, sets: /^(play|playing|pause|resume)$/ };
    for (const [name, [en, th]] of runLines(run)) {
      const at = Object.keys(RUN_ON).find((x) => RUN_ON[x].test(name)) ?? 'artists/mawon', file = `${at}/index.html`, p = pageOf(root, file);
      see(`run.${name}`, 'en', en.words); see(`run.${name}`, 'th', th.words);
      add(`run.${name}`, { tab: p.tab, section: 'Lines the page writes itself', where: at === 'artists/mawon' ? 'Every DJ’s page' : p.where, label: RUN_WHERE[name] ?? 'Words', link: BASE + p.at, paths: { en: BASE + p.at, th: BASE + p.at } }, en.words, th.words);
    }
    const list = [...fields.values()];
    for (const f of list) { const x = places.get(f.key); if ((x.en.size > 1 || x.th.size > 1) && f.editable !== false) Object.assign(f, { editable: false, protectReason: 'The pages do not all say the same thing here, so O2 changes it.' }); }
    for (const f of list) if (tagged.has(f.key)) Object.assign(f, { editable: false, protectReason: TAGS_INSIDE });
    const facts = {};
    for (const p of PICTURES) {
      const v = this.shown(root, p, source['index.html']);
      list.push({ ...pictureField({ ...p, places: v.places }), ...(v.values.size > 1 ? { editable: false, protectReason: 'The pages do not all show the same picture here, so O2 changes it.' } : {}) });
      facts[`pic.${p.id}`] = [...v.values][0];
    }
    return { pages, files: Object.keys(source), source, fields: list, content, facts, places, own };
  },

  /** The title and the description search engines show, for the pages that have their own. */
  seo(html, p, paths, add, see) {
    for (const [name, type, label, words] of headTexts(html)) {
      if (p.id !== 'home' && name.startsWith('share-')) continue;            // the other pages repeat their title and description
      const key = `seo.${p.id}.${name}`;
      see(key, 'en', words);
      add(key, { kind: 'seo', tab: 'SEO', section: p.where, type, label, where: p.where, link: BASE + p.at, paths }, words);
    }
  },

  shown(root, p, home) {
    const values = new Set();
    let places = 0;
    if (p.home) for (const el of homeImages(home, p.id)) { places++; values.add(uploadedIn(p, attr(el, 'src')) ?? originalOf(p)); }
    if (p.data) { places++; values.add(uploadedIn(p, jsonStrings(read(root, p.data[0])).get(placeIn(root, p.data)).words) ?? originalOf(p)); }
    if (!places) throw new Error(`pic.${p.id} is on no page`);
    return { values, places };
  },
  pictureProblem(root, key, v) { const p = picOf(key); return p ? pictureProblem(root, p, v) : 'not a photograph of this website'; },

  /** Put new words and photographs into the website's own files, and make every page again. was: what read() gave before. */
  write(root, words, pictures, was = this.read(root)) {
    const w = (key, lang) => words.get(key)?.[lang];
    // 1. the homepage: its markup, its Thai list, its script's lines and its head
    let home = setKeyed(read(root, 'index.html'), (key) => w(key, 'en'));
    const { dict } = homeScripts(home), edits = [];
    for (const [key, list] of pairs(home, ...dict)) if (w(key, 'th') !== undefined) for (const x of list) edits.push([x.start, x.end, quote(w(key, 'th'))]);
    for (const [key, list] of homeLines(home)) if (w(key, 'en') !== undefined) for (const x of list) edits.push([x.start, x.end, quote(w(key, 'en'))]);
    const tree = parse(home);
    for (const [key, is] of TWINS) if (w(key, 'en') !== undefined) for (const el of walk(tree)) if (el.name && is(el)) edits.push([el.openEnd, el.closeStart, escText(w(key, 'en'))]);
    for (const [name, , , , a, b, enc] of headTexts(home)) { const v = w(`seo.home.${name}`, 'en'); if (v !== undefined) edits.push([a, b, enc(v)]); }
    for (const [key, v] of pictures) {
      const p = picOf(key);
      const src = v === originalOf(p) ? `data:image/jpeg;base64,${readFileSync(path.join(root, originalFile(p))).toString('base64')}` : fileOf(p, v);
      if (p.home) for (const el of homeImages(home, p.id)) edits.push([...attrRange(home, el, 'src'), src]);
    }
    home = splice(home, edits);
    writeFileSync(path.join(root, 'index.html'), home);
    // 2. the lists in data/
    const files = new Map(), at = (file, place, v) => { if (!files.has(file)) files.set(file, []); files.get(file).push([place, v]); };
    for (const [key, d] of dataPlaces(root)) for (const l of d.langs) if (w(key, l) !== undefined) at(d.file, `${d.at}.${l}`, w(key, l));
    for (const [key, v] of pictures) { const p = picOf(key); if (p.data) at(p.data[0], placeIn(root, p.data), v === originalOf(p) ? p.data[2] : fileOf(p, v)); }
    for (const [file, list] of files) { const src = read(root, file), map = jsonStrings(src); writeFileSync(path.join(root, file), splice(src, list.map(([place, v]) => { const x = map.get(place); return [x.start, x.end, quote(v)]; }))); }
    // 3. what the pages still say in the old words comes from the builder's code: lay the new words over it
    const file = path.join(root, OVERLAY), kept = readWords(file);
    for (const key of words.keys()) { delete kept.texts[key]; delete kept.typed[key]; }
    saveWords(file, kept, NOTE);
    this.build(root);
    const laid = keepWords(kept, words, was.own, this.read(root).places);
    saveWords(file, kept, NOTE);
    if (!laid) return;
    this.build(root);
    const left = this.read(root).places;
    for (const [key, v] of words) for (const [lang, now] of Object.entries(v)) if ([...left.get(key)[lang]].some((x) => x !== now)) throw new Error(`${key} does not say the new words everywhere`);
  },
  /** After somebody changed the website by hand: SPINE's words go with their sentences, and those that no longer count go. */
  tidy(root) { return tidyWords(root, this, path.join(root, OVERLAY), NOTE); },

  /** A page or a shared script with its words taken out (kit/shape.mjs). */
  shape(root, file, src) {
    if (file === 'assets/site.js') {
      const cut = src.indexOf('window.CV_LEVELS'), edits = [];
      for (const list of pairs(src, 0, cut).values()) for (const x of list) edits.push([x.start, x.end, '""']);
      const run = src.slice(cut);
      for (const two of runLines(run).values()) for (const x of two) edits.push([x.start + cut, x.end + cut, '""']);
      for (const x of fallbacks(run)) edits.push([x.start + cut, x.end + cut, '""']);
      return splice(src, edits);
    }
    if (!file.endsWith('.html')) return src;
    const html = splice(src, file === 'index.html' ? [...homeLines(src)].filter(([k]) => /^(more|rooms|hero|lineup)\./.test(k)).flatMap(([, l]) => l.map((x) => [x.start, x.end, '""'])) : []);
    return pageShape(html, { keys: this.keys(src), twin: isTwin, attrs: { 'aria-label': (v) => v.startsWith('Play: '), 'data-title': () => true, 'data-name': () => true, href: (v) => v.includes('line.me/R/oaMessage'), src: (v) => /content\/media\/|assets\/img\/(photo|poster)-/.test(v) } });
  },
  keys(home) { try { return new Set([...pairs(home, ...homeScripts(home).dict).keys()]); } catch { return new Set(); } },
};

function order(f) { return ['index.html', 'artists', 'sets', 'events', 'booking', 'merch', 'internships', '404.html'].findIndex((x) => f === x || f.startsWith(x + '/')); }
const longest = (w) => Math.max(0, ...Object.values(w).map((x) => [...x].length));
/** The head's words: [name, type, label, words, start, end, how to write them]. */
export function headTexts(html) {
  const head = html.slice(0, html.indexOf('</head>')), out = [], a = (s) => escText(s).replace(/"/g, '&quot;');
  const t = /<title>([\s\S]*?)<\/title>/.exec(head);
  if (t) out.push(['title', 'title', 'Title in search results', decode(t[1]), t.index + 7, t.index + 7 + t[1].length, escText]);
  for (const [name, type, label, re] of [['description', 'description', 'Description in search results', /<meta name="description" content="([^"]*)"/], ['share-title', 'title', 'Title when the link is shared', /<meta property="og:title" content="([^"]*)"/], ['share-description', 'description', 'Description when the link is shared', /<meta property="og:description" content="([^"]*)"/]]) {
    const m = re.exec(head);
    if (m) { const end = m.index + m[0].length - 1; out.push([name, type, label, decode(m[1]), end - m[1].length, end, a]); }
  }
  return out;
}
