# Content assets: the masters

This folder holds the **masters**: the original images and audio. Nobody ships from
here. `npm run assets:build` generates the files the game serves into `../assets/`,
which is committed but never edited by hand (`npm run assets:check` fails when it is
out of date, and CI runs it). A copy of this README is generated into `../assets/` too.
The design is in `docs/superpowers/specs/2026-11-06-assets-src-pipeline-design.md`.

Most images were originally crawled from the same source site used by
`projects/content/data/` (see `docs/superpowers/specs/2026-09-24-content-asset-crawl-design.md`).
They are committed, and the crawler scripts have been removed from the repo (they remain
in git history), so a deployment never needs to crawl.

## Provenance and use

- Most images come from open-source references.
- Some are scans of official Sanguosha cards (© 2008 Yoka Games, illustration
  by KayaK). They are mostly not visible to users in the app anymore.
- This project is not used for any commercial purpose.
- If a rights holder asks for an asset to be removed, remove it or replace it
  with an open-source alternative.

`manifest.json` records source URLs, crawl dates and dimensions for each asset. Its
`localPath` values, and the values in `generals/skins/skins.json`, carry no file
extension: `assets.ts` adds the one `../asset-recipes.json` ships for that folder.

`preview/<force>/` (`wei`, `shu`, `wu`, `qun`) holds the short skill preview videos, `<general-id>_<skill-id>_en.mp4`
and `<general-id>_<skill-id>_vi.mp4`, filed under the General's Kingdom Wars force. `preview/index.json` lists the
languages each skill has so the Wiki shows a player only for those. They are made for this project, not crawled, so they have
no manifest entry. The build ships a right-sized copy in `../assets/preview/` (at most 960 px wide, 60 fps, silent H.264;
the Wiki shows them at most 480 CSS px), and copies `index.json` as it is. Building videos needs `ffmpeg`.

## Layout

One folder per kind of thing, kebab-case names throughout (the rules are in
`docs/superpowers/specs/2026-11-06-assets-restructure-design.md`). The same paths appear
under `../assets/`, except where noted.

- `generals/` holds `skins/<art set>/<force>/` (Play-screen portraits, in the art set `classic` for now, mapped by `skins/skins.json`, which stays set-less; the masters are PNG and ship as WebP, per `../asset-recipes.json`),
  `originals/` (full-size pictures a skin was cropped from, never shipped: `hulao-lu-bu-full.png` and `hulao-lu-bu-enraged-full.png`, cropped to bust framing for the seat tiles),
  `cards/<force>/` (full card art, shipped as WebP at most 320 px wide) and `special/` (face-down, placeholder and Ambitionist art).
- `playing-cards/full/<card-type>/` holds the full card art, plus `back.jpg` beside it. There is
  no `cropped/` here: the Play-screen art in `../assets/playing-cards/cropped/` is cut from the
  full-size cards by the boxes in `../asset-crops.json` (pixels of the master). Both ship as WebP at
  most 320 px wide, which is 2x the widest the app shows them (160 CSS px).
- `playing-cards/art/<card-type>/` holds the art of a card whose full card is too small to cut it from (the 12 Strategic
  Advantage cards, 200 px wide). The Play-screen art is cut from this picture instead, and its box is in this picture's
  pixels. Never shipped as it is. The Armor, Mount and Jade Seal pictures here had a white background, which was
  tinted to the cards' parchment colour (243, 232, 208). The Breastplate picture was also given a margin.
- `effects/` holds `stills/` and `frames/` (the frames of each sprite effect, never shipped).
  `../assets/effects/sheets/` is generated from the frames and ships as lossy WebP (the app fetches all
  seven when a game board opens, so the first hit already has its picture).
- `ui/` holds `banners/`, `hp/`, `chain/`, `battlefield/` and `brand/` (logo, landing page, favicon).
- `audio/` holds `music/`, `effects/`, `death/forces/`, `death/generals/<force>/` and `voice/{male,female}/`.

Images are served under `/images/` and audio under `/audio/`, mirroring the folders of `../assets/`.

## Working with the masters

Run everything from the repository root. `npm run assets:build` rewrites only the files
whose master or recipe changed, so it is quick; commit the masters, the changed files in
`assets/` and `assets/asset-lock.json` together.

**Add a General.** Put the full-size skin at `generals/skins/classic/<force>/<pinyin>.png` (the classic portrait is required; other art sets are optional) and the
death voice at `audio/death/generals/<force>/<pinyin>.ogg`, add the skin to
`generals/skins/skins.json` (`"<general-id>": "<force>/<pinyin>"`) and a record to
`manifest.json`, then build. The face crop on the phone board is optional: add
`"classic/<force>/<pinyin>": [x, y, width, height]` to `../asset-crops-faces.json` to give the General one. The `add-general` skill does these steps.

**Add an art set.** An art set is a named collection of alternate General portraits (the spec is
`docs/superpowers/specs/2026-11-25-art-sets-design.md`).

- **Masters:** Put the portraits at `generals/skins/<set>/<force>/<pinyin>.png`, using the same `<force>/<pinyin>` paths as `classic`. A set may cover only some Generals.
- **Registry:** Add the set to `generals/skins/sets.json` with its names and its provenance (a short description of where the artwork came from), each in English and Vietnamese: `{ "en": ..., "vi": ... }`. The build stops if either language is missing. The order of the file is the order in the picker.
- **Faces:** Optionally add `"<set>/<force>/<pinyin>": [x, y, width, height]` to `../asset-crops-faces.json` for each portrait that should have a face crop on the phone board. A portrait with no box simply has no face.
- **Build:** Run `npm run assets:build`. It writes `assets/generals/skins/art-sets.json`, the coverage index the app reads, and stops if a folder and its registry entry disagree, a portrait is not in `skins.json`, or `classic` lacks a General.
- **Commit:** The masters, the registry, the boxes, the changed files in `assets/` and `assets/asset-lock.json` go in together. The picker appears once a second set ships.

**Add a playing card.** Put the full art in `playing-cards/full/<card-type>/<id>.jpg`, add its
crop box `"<card-type>/<id>": [x, y, width, height]` (pixels of the full image) to
`../asset-crops.json`, add the manifest record, then build. The build stops if a full card
has no box, or a box has no full card. When the full card is small and its art exists as a larger picture, put
that at `playing-cards/art/<card-type>/<id>.jpg` too, give the box in its pixels, and record where it came from as
`artSourceUrl` in the manifest.

**Replace a master.** Drop the new file over the old one and build. The recipes decide what
ships, so a larger or better original needs no other change.

**Change what ships.** Edit the folder's entry in `../asset-recipes.json` and build.
