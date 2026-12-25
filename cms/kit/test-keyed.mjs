// The checks of kit/keyed.mjs: what happens when somebody writes a link or italics into a text by hand. A website whose pages
// carry keys runs them from its own cms/test.mjs: testKeyed(root, site).
import assert from 'node:assert/strict';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { TAGS_INSIDE, keyed, noTags, setKeyed } from './keyed.mjs';
import { publish } from './publish.mjs';
import { writeAll } from './store.mjs';
import { check, copyOf, newWords, pub } from './test-site.mjs';

export function testKeyed(root, site) {
  check('a text with tags inside is read without them, and is not one that can be changed; nor is a text inside it', () => {
    const page = '<p data-i18n="a">One <i>two</i><br>three &amp; <a href="/x">four</a></p><p data-i18n="b">Plain</p><p data-i18n="c">Out <b data-i18n="d">in</b><img data-i18n-alt="e" alt="photo"></p>';
    assert.deepEqual(keyed(page).map((u) => [u.key, u.words, u.plain]), [['a', 'One two three & four', false], ['b', 'Plain', true], ['c', 'Out in', false], ['d', 'in', false], ['e', 'photo', true]]);
    assert.equal(setKeyed(page, (k) => `new ${k}`), page.replace('Plain', 'new b').replace('alt="photo"', 'alt="new e"'));
    assert.equal(noTags('ดู <a href="/a">ที่นี่</a><br/>ได้เลย'), 'ดู ที่นี่ ได้เลย');
  });
  check('a link written into one text by hand locks that text alone; the list is read and every other text is still published', () => {
    const dir = copyOf(root);
    try {
      const was = site.read(dir), open = was.fields.filter((f) => f.type !== 'picture' && f.kind === 'text' && f.editable !== false && f.langs.length === 2 && !f.tokens);
      const pages = site.files(dir).filter((f) => f.endsWith('.html')).map((f) => [f, keyed(was.source[f] ?? readFileSync(path.join(dir, f), 'utf8'))]), at = pages[0][0];
      const once = (k) => pages.flatMap(([, l]) => l).filter((u) => u.key === k).length === 1, u = pages[0][1].find((x) => x.kind === 'text' && x.plain && x.words.includes(' ') && once(x.key) && open.some((f) => f.key === x.key));
      const other = open.find((f) => f.key !== u.key), html = readFileSync(path.join(dir, at), 'utf8');
      writeFileSync(path.join(dir, at), html.slice(0, u.start) + html.slice(u.start, u.end).replace(/(\S+)$/, '<a href="/x"><i>$1</i></a>') + html.slice(u.end));
      const now = site.read(dir), f = now.fields.find((x) => x.key === u.key);
      assert.deepEqual([f.editable, f.protectReason, now.content[u.key].en], [false, TAGS_INSIDE, was.content[u.key].en.replace(/\s+/g, ' ')]);
      assert.deepEqual(now.fields.filter((x) => x.editable === false).map((x) => x.key).filter((k) => was.fields.find((x) => x.key === k).editable !== false), [u.key], 'nothing else is locked');
      writeAll(dir, site, now);
      const r = publish(dir, site, pub([{ key: u.key, ...newWords(f, 1) }, { key: other.key, ...newWords(other, 2), expect: now.content[other.key] }]));
      assert.deepEqual([r.status, r.published, r.refused.map((x) => [x.key, x.reason, x.problems])], ['built', [other.key], [[u.key, 'locked', [TAGS_INSIDE]]]]);
      assert.ok(readFileSync(path.join(dir, at), 'utf8').includes('<a href="/x"><i>'), 'what the person wrote is still there');
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
}
