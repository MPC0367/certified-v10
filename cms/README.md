# The website's texts and pictures in SPINE

SPINE (O2's back office) has a **Website** page where the texts and photographs of this website are changed. Nobody
edits code for that. This folder is the website's side of it.

## What happens when somebody presses Publish

1. SPINE puts the changes on the `cms-inbox` branch of this repository.
2. The workflow there runs `cms/build.mjs` on `main`. It refuses a change if the words on the website moved since it was
   typed, if a language is missing, or if a mark such as `{t}` was dropped.
3. It puts the new words where they belong, makes every page again, and reads every page back. If anything but the asked
   words moved, everything goes back to what it was and SPINE is told.
4. The new revision is committed to `main` and GitHub Pages is asked to publish it, as after any push. If that fails, the
   website stays as it was, and Pages is asked once more.
5. SPINE is answered last, when the website itself shows the words: usually after two or three minutes. If GitHub fails or a
   run is stopped, the run is red, nothing is answered and the publication stays in the queue. When the cause is gone, press
   Re-run on "Publish texts from SPINE" and it carries on from there; so does the next publication. A publication that
   already arrived is not made twice.

Every revision is kept in `content/r<N>.json`.

## For whoever edits this website by hand

Carry on as before: edit `index.html`, `data/*.json`, `tools/build.mjs` or `tools/site-src.js`, run
`node tools/build.mjs`, then:

    node cms/extract.mjs --write     the list SPINE reads, and a new revision if words changed
    git add -A, git commit           all of it, in one commit
    node cms/test.mjs                the checks, on copies: of this folder, and of the commit as it would be pushed

Then push. The "Website texts" workflow does the same after it, so SPINE never shows old words.

- **What you write wins.** Words from SPINE for `index.html` and `data/` are written into those files: edit them there. Words
  for texts that live in code are kept in `data/texts.json`, with what the code said when they were typed. Change that text in
  the code and the code's words are used. If a page does not say what the code says, look in `data/texts.json`.
- A new text needs its key in the page (`data-i18n="..."`) and its Thai, as always. SPINE then lists it by itself.
- A text may have a link or italics inside. SPINE then shows it without them and does not change it; every other text goes on.
- One key says one thing. The same key with other words elsewhere is locked in SPINE until that is put right.
- **A list is known by its numbers** (`bk.s1`, `bk.s2`). Put a line in front and give the others new numbers, and SPINE's words
  follow their sentence as soon as the list is read again; until then the page shows the code's own sentence. So run
  `extract.mjs` before you push. A sentence you changed and moved at once is not found again.
- Words from SPINE whose sentence you changed are forgotten. The workflow's page on GitHub says which, as a warning.
- The room a text has to grow is counted from what a person wrote, never from SPINE's words. A menu word, a button and a form's
  field have a limit measured on the pages (`SHORT` in `site.mjs`): when the menu gets one word more, measure again.
- Pull before you edit: SPINE may have published since.
- Commit everything together. The checks say so when a commit holds only a part of the website: pages without their words, a page
  that was not made again, a picture that is only on your computer.
- The workflow writes the list first and judges it after. If its last step, "Check", is red, SPINE already has your words, but
  something needs a look: pages that were not made again after a change in `tools/` or `data/`, for example.
- Nobody's name goes into this repository with a publication. Who pressed Publish is kept in SPINE.

## The way back

Take the smallest one that does it.

**Words or a photograph chosen in SPINE.** SPINE goes back to any earlier version itself (Website > Versions). Or write over them
by hand, as above.

**No more changes from SPINE, and the website as it is today.** Have the website disconnected in SPINE. Look in `inbox/queue` on
the `cms-inbox` branch: what waits there will not be published any more. Then delete that branch, and
`.github/workflows/cms-refresh.yml` on `main`. Leave `cms/` and `data/texts.json`: the pages are made with them.

**The website as it was on an earlier day**, whatever SPINE and people changed since. `git log` has the days. Everything after
that day goes, also what was changed by hand (`git log <commit>..` lists it): write in again what should stay.

A day on which the editor was there already:

    git restore --source=<commit> --staged --worktree -- . ':!cms' ':!content' ':!.github'
    node tools/build.mjs
    node cms/extract.mjs --write

The revisions go on counting, so SPINE reads the older words as the newest ones, and goes on publishing.

Before the editor came in: first the way above, no more changes from SPINE. Then, with the last commit that has no `cms/` folder:

    git restore --source=<commit> --staged --worktree -- .

Then give it a new build tag, as at every publish, look at the pages, commit and push.

Not `git revert`: it works only while nothing was published and nothing changed by hand since. After that it stops halfway, in
conflicts, because every revision writes the same lists.

## The files

| | |
|---|---|
| `kit/` | The same for every website: reading pages, checking words, publishing, proving, the preview. Knows nothing about this one. |
| `site.mjs` | This website's part: where each text is kept, what is locked and why, which photographs may be replaced. |
| `spine-preview.js` | What the preview needs to know about this website. |
| `extract.mjs`, `build.mjs`, `test.mjs` | The three commands. They need Node 24 and nothing installed. |
| `cms-inbox/` | What the `cms-inbox` branch holds. Copy it there once. |
| `registry.json` | Written by `extract.mjs`: every text, where it is, whether it may change. It is public: nothing private belongs in a label or a reason. |

## Another website

Copy `kit/`, the three commands, `cms-inbox/` and `.github/workflows/cms-refresh.yml` as they are. Both workflows are for a website
that GitHub Pages serves straight from `main`; one with a build of its own (`pages.yml`) needs that started instead. Write its
`site.mjs`:

- `schema`, `forbid`, and `url`: the address a visitor uses, with a slash at the end
- `files(root)`: its pages. `build(root)`: how its pages are made (nothing to do for hand-made pages).
- `read(root)`: `{ pages, files, source, fields, content, facts }`, every text as it is on the pages now. With `kit/overlay.mjs`
  also `places` and `own` (see there); `maxLen` is counted from `own`.
- `write(root, words, pictures, was)`: put new words into its own files and make the pages again. `was`: what `read` gave before.
- `tidy(root)`: after a change by hand, let SPINE's words follow or go (`tidyWords` in `kit/overlay.mjs`).
- `shape(root, file, source)`: a page with its words taken out (`kit/shape.mjs` does most of it).
- `pictureProblem(root, key, value)`: `kit/pictures.mjs` does it for photographs of one size.

Then `testSite(root, site)`, `testKeyed(root, site)` and `testOverlay()` run every check on a copy: each text changed, read back and put back byte for byte. A
website whose texts carry keys (`data-i18n`) with the other language in a list can use `kit/keyed.mjs` for nearly all of
it. The preview needs a `spine-preview.js` and the one-line loader in each page's head.
