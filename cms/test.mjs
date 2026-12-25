// node cms/test.mjs: the kit's checks (cms/kit/test-site.mjs), and Certified's own. 1/3, 2/3, 3/3: a third of them.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TAGS_INSIDE } from './kit/keyed.mjs';
import { publish } from './kit/publish.mjs';
import { writeAll } from './kit/store.mjs';
import { testKeyed } from './kit/test-keyed.mjs';
import { testOverlay } from './kit/test-overlay.mjs';
import { check, copyOf, pagesOf, pub, sameFiles, testSite } from './kit/test-site.mjs';
import { OVERLAY, site } from './site.mjs';

const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
testSite(ROOT, site);
testOverlay();
testKeyed(ROOT, site);

const r = site.read(ROOT), field = (k) => r.fields.find((f) => f.key === k);
const using = (say, fn) => check(say, () => { const dir = copyOf(ROOT); try { fn(dir, (f) => readFileSync(path.join(dir, f), 'utf8')); } finally { rmSync(dir, { recursive: true, force: true }); } });
const go = (dir, changes) => { const x = publish(dir, site, pub(changes)); assert.equal(x.status, 'built', JSON.stringify(x)); return x; };

/** These run on GitHub after every change by hand, whatever was typed in SPINE before. So this copy is as if SPINE had never published:
 *  every text says what a person wrote. needs: [file, words] the check changes by hand; once somebody rewrote them it has nothing to
 *  say and is skipped. fn(dir, file, w): w is the words of that copy. */
const asWritten = (say, needs, fn) => check(say, (t) => {
  const dir = copyOf(ROOT), file = (f) => readFileSync(path.join(dir, f), 'utf8');
  try {
    const now = site.read(dir), back = [...now.own].filter(([k, own]) => Object.entries(own).some(([l, w]) => w !== now.content[k][l])).map(([key, own]) => ({ key, ...own }));
    for (let i = 0; i < back.length; i += 300) assert.deepEqual(go(dir, back.slice(i, i + 300)).refused, []);
    assert.ok(!existsSync(path.join(dir, OVERLAY)), 'no words from SPINE are left');
    const gone = needs.find(([f, words]) => file(f).split(words).length !== 2);
    if (gone) return t.skip(`${gone[0]} no longer says: ${gone[1]}`);
    fn(dir, file, site.read(dir).content);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

check('every text SPINE does not change is one of the five kinds O2 keeps', () => {
  for (const f of r.fields) if (f.editable === false && f.protectReason !== TAGS_INSIDE) assert.match(f.key, /^(ev\.(date|mon|time)\.|st\.rec\.|ar\.upd$|shows\.(pre|v1)$|footer\.(d1|d2|count)$|bk\.privacy$|o2\.label$)/, f.key);
});
using('a DJ’s bio reaches the profile page, the words Google reads and the shared Thai list, and no other page', (dir, file) => {
  const x = go(dir, [{ key: 'ar.bio.ossy', en: 'OSSY plays loud & late.', th: 'OSSY เล่นดังและดึก' }]);
  assert.deepEqual(x.pages, ['artists/ossy/index.html', 'assets/site.js']);
  const page = file('artists/ossy/index.html');
  assert.equal(page.split('OSSY plays loud &amp; late.').length - 1, 3, 'the page, its description and its shared description');
  assert.ok(page.includes('"description":"OSSY plays loud & late."'), 'JSON-LD');
  assert.ok(!/plays loud/.test(file('index.html')));
});
using('a text of the homepage changes the homepage alone; one shared with the other pages changes them all', (dir, file) => {
  assert.deepEqual(go(dir, [{ key: 'hero.sub', en: 'One unit. One job.', th: 'ยูนิตเดียว งานเดียว' }]).pages, ['index.html', 'assets/site.js']);
  assert.ok(file('index.html').includes('data-i18n="hero.sub">One unit. One job.</p>'));
  assert.equal(go(dir, [{ key: 'footer.tag', en: 'Bangkok — all night.', th: 'กรุงเทพฯ — ทั้งคืน' }]).pages.filter((f) => f.endsWith('.html')).length, 21);
});
using('a line the page script writes, and the same line in the page before the script runs', (dir, file) => {
  go(dir, [{ key: 'run.intakeClosed', en: 'Not taking interns now', th: 'ยังไม่เปิดรับ' }]);
  assert.ok(file('internships/index.html').includes('id="intake-state">Not taking interns now</p>'));
  assert.ok(file('assets/site.js').includes('intakeClosed: ["Not taking interns now", "ยังไม่เปิดรับ"]'));
  assert.ok(!file('tools/site-src.js').includes('Not taking interns now'), 'the code is never rewritten');
  go(dir, [{ key: 'more.more', en: 'More', th: 'เพิ่ม' }]);
  assert.equal(file('index.html').split('<span>More</span><em').length - 1, 6);
});
asWritten('the page builder’s own code wins once somebody changes it', [['tools/build.mjs', '"st.t1", "Hear the"']], (dir, file) => {
  go(dir, [{ key: 'st.t1', en: 'Listen to the', th: 'ฟัง' }]);
  assert.ok(file('sets/index.html').includes('data-i18n="st.t1">Listen to the</span>') && file(OVERLAY).includes('"was": "Hear the"'));
  writeFileSync(path.join(dir, 'tools/build.mjs'), file('tools/build.mjs').replace('"st.t1", "Hear the"', '"st.t1", "Meet the"'));
  site.build(dir);
  assert.ok(file('sets/index.html').includes('data-i18n="st.t1">Meet the</span>'));
  go(dir, [{ key: 'st.t1', en: 'Play the', th: 'ฟัง' }]);
  assert.ok(file('sets/index.html').includes('data-i18n="st.t1">Play the</span>') && file(OVERLAY).includes('"was": "Meet the"'));
});
// ---------------------------------------------------------------- SPINE first, then somebody by hand
const hand = (dir, f, ...pairs) => { let s = readFileSync(path.join(dir, f), 'utf8'); for (const [a, b] of pairs) { assert.equal(s.split(a).length, 2, `${f} says once: ${a}`); s = s.replace(a, () => b); } writeFileSync(path.join(dir, f), s); };
/** what the re-reading workflow does: SPINE's words are settled, then the list is written */
const reread = (dir) => { const t = site.tidy(dir); writeAll(dir, site, site.read(dir)); return t; };
const NOTE_EN = 'Ordering opens when the drop is announced. Nothing can be bought or paid for on this site yet.';
asWritten('a text changed by hand after SPINE keeps the hand’s words, and SPINE’s do not come back with the old sentence', [['tools/build.mjs', NOTE_EN]], (dir, file, w) => {
  const first = pagesOf(dir), was = w['mc.buyNote'].en, code = file('tools/build.mjs');
  go(dir, [{ key: 'mc.buyNote', en: 'Typed in SPINE.', th: w['mc.buyNote'].th }]);
  hand(dir, 'tools/build.mjs', [was, 'Changed by hand.']); site.build(dir);
  assert.deepEqual(reread(dir), { moved: [], gone: ['mc.buyNote (en): “Typed in SPINE.”'] });
  assert.equal(site.read(dir).content['mc.buyNote'].en, 'Changed by hand.');
  assert.ok(!existsSync(path.join(dir, OVERLAY)), 'nothing is kept that no longer counts');
  assert.deepEqual(reread(dir), { moved: [], gone: [] });
  writeFileSync(path.join(dir, 'tools/build.mjs'), code); site.build(dir); reread(dir);
  assert.equal(site.read(dir).content['mc.buyNote'].en, was);
  sameFiles(first, pagesOf(dir), 'the old sentence put back');
});
asWritten('the same for a text of the homepage and one of data/: they are in the files themselves', [], (dir, file, w) => {
  const first = pagesOf(dir), home = file('index.html'), list = file('data/artists.json'), bio = w['ar.bio.ossy'].en, a1 = w['jobs.a1'].en;
  go(dir, [{ key: 'jobs.a1', en: 'From SPINE', th: w['jobs.a1'].th }, { key: 'ar.bio.ossy', en: 'Bio from SPINE', th: w['ar.bio.ossy'].th }]);
  hand(dir, 'index.html', ['From SPINE', 'By hand']); hand(dir, 'data/artists.json', ['Bio from SPINE', 'Bio by hand']); site.build(dir);
  assert.deepEqual(reread(dir).gone.sort(), ['ar.bio.ossy (en): “Bio from SPINE”', 'jobs.a1 (en): “From SPINE”']);
  assert.ok(!existsSync(path.join(dir, OVERLAY)));
  writeFileSync(path.join(dir, 'index.html'), home); writeFileSync(path.join(dir, 'data/artists.json'), list); site.build(dir); reread(dir);
  assert.equal(site.read(dir).content['ar.bio.ossy'].en, bio); assert.equal(site.read(dir).content['jobs.a1'].en, a1);
  sameFiles(first, pagesOf(dir), 'the old sentences put back');
});
/** the booking form's steps, in the code: a new first one, and every step after it one number up */
const STEPS = [
  ['"bk.s1": "ใคร", "bk.s2": "งาน", "bk.s3": "ติดต่อ"', '"bk.s1": "เริ่ม", "bk.s2": "ใคร", "bk.s3": "งาน", "bk.s4": "ติดต่อ"'],
  ['data-i18n="bk.s3">Contact', 'data-i18n="bk.s4">Contact'], ['data-i18n="bk.s2">The event', 'data-i18n="bk.s3">The event'], ['data-i18n="bk.s1">Who</span>', 'data-i18n="bk.s1">Start</span> <span data-i18n="bk.s2">Who</span>'],
];
const STEPS_NOW = STEPS.map(([a]) => ['tools/build.mjs', a]);
asWritten('a line put into a list by hand: SPINE’s words go with their sentence, in the code and on the homepage', [...STEPS_NOW, ['index.html', '<li data-i18n="jobs.a2">'], ['index.html', '  "jobs.a2": ']], (dir, file, w) => {
  const th = (k) => w[k].th;
  go(dir, [{ key: 'bk.s2', en: 'Your party', th: 'ปาร์ตี้ของคุณ' }, { key: 'jobs.a2', en: 'Learn to plan a night', th: th('jobs.a2') }]);
  hand(dir, 'tools/build.mjs', ...STEPS);
  // the homepage's list, by hand: a new first line, and every line after it one number up
  let home = file('index.html');
  for (const n of [5, 4, 3, 2, 1]) home = home.replaceAll(`jobs.a${n}"`, `jobs.a${n + 1}"`);
  home = home.replace('<li data-i18n="jobs.a2">', '<li data-i18n="jobs.a1">New line</li>\n        <li data-i18n="jobs.a2">').replace('  "jobs.a2": ', '  "jobs.a1": "บรรทัดใหม่",\n  "jobs.a2": ');
  writeFileSync(path.join(dir, 'index.html'), home); site.build(dir);
  assert.equal(site.read(dir).content['bk.s3'].en, 'The event', 'until the list is read again the page has the code’s words');
  assert.deepEqual(reread(dir), { moved: ['bk.s2 is bk.s3 (en)', 'bk.s2 is bk.s3 (th)', 'jobs.a2 is jobs.a3 (en)'], gone: [] });
  const now = site.read(dir).content;
  assert.deepEqual([now['bk.s1'], now['bk.s2'], now['bk.s3'], now['bk.s4']], [{ en: 'Start', th: 'เริ่ม' }, w['bk.s1'], { en: 'Your party', th: 'ปาร์ตี้ของคุณ' }, w['bk.s3']]);
  assert.deepEqual([now['jobs.a1'].en, now['jobs.a3'].en], ['New line', 'Learn to plan a night']);
  assert.ok(file('booking/index.html').includes('data-i18n="bk.s3">Your party</span>'));
  assert.deepEqual(reread(dir), { moved: [], gone: [] });
  // and SPINE publishes on it as on any other text
  go(dir, [{ key: 'bk.s3', en: 'Your night', th: 'คืนของคุณ', expect: now['bk.s3'] }]);
});
asWritten('a line put into a list by hand and not read again yet: the next publication brings SPINE’s words along', STEPS_NOW, (dir) => {
  go(dir, [{ key: 'bk.s2', en: 'Your party', th: 'ปาร์ตี้ของคุณ' }]);
  hand(dir, 'tools/build.mjs', ...STEPS); site.build(dir);
  go(dir, [{ key: 'hero.sub', en: 'One unit. One job.', th: 'ยูนิตเดียว งานเดียว' }]);
  assert.equal(site.read(dir).content['bk.s3'].en, 'Your party');
});
asWritten('the room a text has to grow is the same after every publication, wherever it is kept, and counts the hand’s words', [], (dir) => {
  const keys = ['hero.sub', 'ar.bio.ossy', 'mc.lede', 'footer.tag', 'seo.home.title', 'seo.events.description', 'run.next'], room = (k) => site.read(dir).fields.find((f) => f.key === k).maxLen;
  const full = (n, i) => String.fromCharCode(97 + i).repeat(n);
  for (let i = 0; i < 3; i++) { go(dir, keys.map((key) => ({ key, en: full(field(key).maxLen, i), ...(field(key).langs.includes('th') ? { th: 'ก'.repeat(field(key).maxLen - i) } : {}) }))); writeAll(dir, site, site.read(dir)); for (const k of keys) assert.equal(room(k), field(k).maxLen, `${k}, publication ${i + 1}`); }
  hand(dir, 'index.html', [full(field('hero.sub').maxLen, 2), 'Short.']);
  const h = readFileSync(path.join(dir, 'index.html'), 'utf8'), th = 'ก'.repeat(field('hero.sub').maxLen - 2); assert.equal(h.split(th).length, 2); writeFileSync(path.join(dir, 'index.html'), h.replace(th, 'สั้น')); site.build(dir); reread(dir);
  assert.equal(room('hero.sub'), 80);
});
using('reading the list again leaves every page as it was when nothing moved, also when the builder breaks', (dir) => {
  go(dir, [{ key: 'mc.lede', en: 'From SPINE.', th: 'จาก SPINE' }, { key: 'hero.sub', en: 'One unit.', th: 'ยูนิตเดียว' }]);
  const was = pagesOf(dir);
  assert.deepEqual(site.tidy(dir), { moved: [], gone: [] });
  sameFiles(was, pagesOf(dir), 'nothing moved');
  let n = 0;
  for (const at of [1, 2]) { n = 0; assert.deepEqual(site.tidy.call({ ...site, build(d) { if (++n === at) { writeFileSync(path.join(d, 'index.html'), 'half'); throw new Error('no room left'); } site.build(d); } }, dir), { moved: [], gone: [] }); assert.equal(n, at); sameFiles(was, pagesOf(dir), `the builder broke at ${at}`); }
});

check('a menu word, a button and a form’s field have a limit that fits their place', () => {
  const own = (k) => Math.max(...Object.values(r.own.get(k)).map((w) => [...w].length)), most = (re, n) => { for (const f of r.fields) if (re.test(f.key) && f.type !== 'picture') assert.ok(f.maxLen <= Math.max(n, own(f.key)), `${f.key}: ${f.maxLen}`); };
  most(/^nav\./, 7); most(/^(sheet|sm)\./, 24); most(/^bk\.(opt|time|venue|phone|name)$/, 28);
  for (const f of r.fields) if (f.label === 'Button or link' && own(f.key) <= 30) assert.ok(f.maxLen <= 40, `${f.key}: ${f.maxLen}`);
});
check('a publication is called by its neutral name, and the list says so', () => {
  assert.equal(JSON.parse(readFileSync(path.join(ROOT, 'cms/registry.json'), 'utf8')).publish, 'spine.publish/1');
  assert.equal(pub([]).schema, 'spine.publish/1');
});
check('every page loads the preview only inside SPINE, and nothing else of the kit', () => {
  for (const f of r.files) if (f.endsWith('.html')) {
    assert.equal(r.source[f].split('data-spine-loader').length - 1, 1, f);
    assert.ok(!/<(script|link)[^>]+(cms|content)\//.test(r.source[f].replace(/<script data-spine-loader>.*\n/, '')), f);
  }
});
