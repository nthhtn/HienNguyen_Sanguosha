import skins from '../../assets/generals/skins/skins.json';
import { existsSync, readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import previewIndex from '../../assets/preview/index.json';
import { wikiKingdomWarsGenerals } from './wikiKingdomWarsGenerals';
import { wikiGenerals } from './wiki';
import { libraryAddOnPackIds } from './modes/registry';
import { generalsData } from '../../data/generals';
import { kingdomWarsGeneralRecords } from './kingdomWarsGenerals';
import { kingdomWarsGeneralId } from './generalIds';
import { ART_SET_CATALOG, ArtChoice, ArtSetCatalog } from './artSets';
import { AMBITIONIST_ICON_URL, assetFile, SPRITE_IDS, CARD_BACK_ART_URL, kingdomBannerUrl, spriteSheet, cardArtUrl, croppedCardArtUrl, GENERAL_PLACEHOLDER_ART_URL, generalDeathVoiceUrl, generalFaceUrl, generalSkinForce, generalSkinUrl, HIDDEN_GENERAL_ART_URL, hpIconUrls, skillFileId, skillPreviewUrl } from './assets';
import { OKF_GENERAL_IDS } from './generals';
import { packCardIds } from './packs';

describe('cardArtUrl', () => {
  it('returns the /images/ URL for a crawled id', () => {
    expect(cardArtUrl('cao-cao')).toBe('/images/generals/cards/wei/cao-cao.webp');
  });

  it('serves Tool art from the tool folder', () => {
    expect(cardArtUrl('duel')).toBe('/images/playing-cards/full/tool/duel.webp');
  });

  it('returns null for an id with no crawled art', () => {
    expect(cardArtUrl('does-not-exist')).toBeNull();
  });

  it('returns null for the "hidden" redaction sentinel', () => {
    expect(cardArtUrl('hidden')).toBeNull();
  });
});

describe('CARD_BACK_ART_URL', () => {
  it('points at the playing-card back that ships with the content assets', () => {
    expect(CARD_BACK_ART_URL).toBe('/images/playing-cards/back.jpg');
  });
});

describe('HIDDEN_GENERAL_ART_URL', () => {
  it('points at the General card back that ships with the content assets', () => {
    expect(HIDDEN_GENERAL_ART_URL).toBe('/images/generals/special/hidden.jpg');
  });
});

describe('AMBITIONIST_ICON_URL', () => {
  it('points at the Ambitionist icon that ships with the content assets', () => {
    expect(AMBITIONIST_ICON_URL).toBe('/images/generals/special/ambitionist-icon.png');
  });
});

describe('kingdomBannerUrl', () => {
  it('points each kingdom at its banner in the content assets', () => {
    expect(kingdomBannerUrl('Wei')).toBe('/images/ui/banners/wei.png');
    expect(kingdomBannerUrl('Shu')).toBe('/images/ui/banners/shu.png');
    expect(kingdomBannerUrl('Wu')).toBe('/images/ui/banners/wu.png');
    expect(kingdomBannerUrl('Qun')).toBe('/images/ui/banners/qun.png');
  });

  it('has none for a hidden kingdom', () => {
    expect(kingdomBannerUrl('hidden')).toBeNull();
    expect(kingdomBannerUrl(undefined)).toBeNull();
  });
});

describe('hpIconUrls', () => {
  const icon = (n: number) => `/images/ui/hp-ramp/${n}.png`;
  it('shows one icon per HP, from 1 up to the current HP', () => {
    expect(hpIconUrls(1)).toEqual([icon(1)]);
    expect(hpIconUrls(2)).toEqual([icon(1), icon(2)]);
    expect(hpIconUrls(4)).toEqual([1, 2, 3, 4].map(icon));
    expect(hpIconUrls(8)).toEqual([1, 2, 3, 4, 5, 6, 7, 8].map(icon));
  });
  it('stops at the 8 icons above 8 HP', () => {
    expect(hpIconUrls(9)).toEqual([1, 2, 3, 4, 5, 6, 7, 8].map(icon));
  });
  it('shows none at 0 HP or below', () => {
    expect(hpIconUrls(0)).toEqual([]);
    expect(hpIconUrls(-2)).toEqual([]);
  });
});

describe('generalDeathVoiceUrl', () => {
  it('is named by the General’s skin file', () => {
    expect(generalDeathVoiceUrl('cao-cao')).toBe('/audio/death/generals/wei/caocao.ogg');
    expect(generalDeathVoiceUrl('fire-zhuge-liang')).toBe('/audio/death/generals/shu/wolong.ogg');
  });

  it('is null for a General with no skin or no recording', () => {
    expect(generalDeathVoiceUrl('does-not-exist')).toBeNull();
    expect(generalDeathVoiceUrl('zuo-ci')).toBeNull();
  });

  it('is null for every OKF General but Xu Sheng: no recordings yet', () => {
    expect(OKF_GENERAL_IDS).toContain('xu-sheng');
    for (const id of OKF_GENERAL_IDS) expect(generalDeathVoiceUrl(id)).toBe(id === 'xu-sheng' ? '/audio/death/generals/wu/xusheng.ogg' : null);
  });

  it.each([
    ['cao-hong', 'wei/caohong'],
    ['jiang-qin', 'wu/jiangqin'],
    ['empress-he', 'qun/hetaihou'],
  ])('finds the portrait and the voice of %s under one name', (id, file) => {
    expect(generalSkinUrl(kingdomWarsGeneralId(id))).toBe(`/images/generals/skins/classic/${file}.webp`);
    expect(generalDeathVoiceUrl(kingdomWarsGeneralId(id))).toBe(`/audio/death/generals/${file}.ogg`);
  });

  it('names a file that ships for every General it finds a voice for', () => {
    const ids = [...new Set([...Object.keys(skins), ...Object.keys(generalsData), ...kingdomWarsGeneralRecords().map((g) => g.id)])];
    const voices = ids.map((id) => generalDeathVoiceUrl(id)).filter((url) => url !== null);
    expect(voices).toEqual(expect.arrayContaining(['wei/caohong', 'wu/jiangqin', 'qun/hetaihou', 'wu/xusheng'].map((file) => `/audio/death/generals/${file}.ogg`)));
    expect(voices.filter((url) => !existsSync(join(__dirname, '../../assets', url.slice(1))))).toEqual([]);
  });
});

describe('skillFileId', () => {
  it('joins the lower-case words of a skill name with hyphens', () => {
    expect(skillFileId('Refuting Death')).toBe('refuting-death');
    expect(skillFileId('  Eight Trigrams! ')).toBe('eight-trigrams');
  });
});

describe('skillPreviewUrl', () => {
  const index = { 'zhou-tai_refuting-death': ['en', 'vi'], 'cao-cao_villainous-hero': ['en'] };

  it('files each video under its General\'s force, named by General, skill and language', () => {
    expect(skillPreviewUrl('zhou-tai', 'Refuting Death', 'vi', 'Wu', index)).toBe('/preview/wu/zhou-tai_refuting-death_vi.mp4');
    expect(skillPreviewUrl('zhou-tai', 'Refuting Death', 'en', 'Wu', index)).toBe('/preview/wu/zhou-tai_refuting-death_en.mp4');
  });

  it('writes the force in lower case, whichever way it is given', () => {
    expect(skillPreviewUrl('cao-cao', 'Villainous Hero', 'en', 'Wei', index)).toBe('/preview/wei/cao-cao_villainous-hero_en.mp4');
    expect(skillPreviewUrl('cao-cao', 'Villainous Hero', 'en', 'wei', index)).toBe('/preview/wei/cao-cao_villainous-hero_en.mp4');
  });

  it('falls back to English when the language has no video', () => {
    expect(skillPreviewUrl('cao-cao', 'Villainous Hero', 'vi', 'Wei', index)).toBe('/preview/wei/cao-cao_villainous-hero_en.mp4');
  });

  it('gives a Kingdom Wars id and its base id the same video', () => {
    expect(skillPreviewUrl('kingdomWars:zhou-tai', 'Refuting Death', 'en', 'Wu', index)).toBe(skillPreviewUrl('zhou-tai', 'Refuting Death', 'en', 'Wu', index));
  });

  it('is null for a skill with no video', () => {
    expect(skillPreviewUrl('zhou-tai', 'Roar', 'en', 'Wu', index)).toBeNull();
    expect(skillPreviewUrl('zhou-tai', 'Refuting Death', 'en', 'Wu', {})).toBeNull();
  });
});

describe('the preview videos', () => {
  const previewRoot = join(__dirname, '../../assets/preview');
  const index = previewIndex as Record<string, string[]>;
  const entries = Object.entries(index);
  // A video belongs to a skill of a Kingdom Wars General, of an add-on pack's General (OKF) or, for a Lord skill (Identity only), of a base General.
  const generals: { id: string; kingdom: string; skills: { name: string }[] }[] = [...wikiKingdomWarsGenerals(libraryAddOnPackIds(false)), ...wikiGenerals(libraryAddOnPackIds(false))];
  const skillOf = (key: string) => {
    for (const g of generals) {
      const skill = g.skills.find((s) => key === `${g.id}_${skillFileId(s.name)}`);
      if (skill) return { general: g, skill };
    }
    return undefined;
  };
  // A video lives in the folder of its General's force.
  const folderOf = (key: string): string => {
    const found = skillOf(key);
    if (!found) throw new Error(`No General has the skill of the preview ${key}`);
    return found.general.kingdom.toLowerCase();
  };

  it.each(entries)('%s lists only videos that are on disk, in its General\'s force folder', (key, languages) => {
    expect(languages.length).toBeGreaterThan(0);
    for (const language of languages) expect(existsSync(join(previewRoot, folderOf(key), `${key}_${language}.mp4`))).toBe(true);
  });

  it.each(entries)('%s is a skill of a General', (key) => {
    expect(skillOf(key)).toBeDefined();
  });

  it('has no video file the index leaves out, and none outside a force folder', () => {
    const listed = entries.flatMap(([key, languages]) => languages.map((language) => `${folderOf(key)}/${key}_${language}.mp4`));
    const onDisk = ['wei', 'shu', 'wu', 'qun', 'god'].flatMap((force) =>
      existsSync(join(previewRoot, force)) ? readdirSync(join(previewRoot, force)).filter((f) => f.endsWith('.mp4')).map((f) => `${force}/${f}`) : [],
    );
    expect(onDisk.sort()).toEqual([...listed].sort());
    expect(readdirSync(previewRoot).filter((name) => name.endsWith('.mp4'))).toEqual([]);
  });

  it('gives each listed skill a URL that points at a file', () => {
    for (const key of Object.keys(index)) {
      const { general, skill } = skillOf(key)!;
      expect(existsSync(join(previewRoot, '..', skillPreviewUrl(general.id, skill.name, 'en', general.kingdom)!))).toBe(true);
    }
  });
});

describe('Kingdom Wars General art', () => {
  it('uses the base General skin and death voice', () => {
    expect(generalSkinUrl('kingdomWars:zhang-fei')).toBe(generalSkinUrl('zhang-fei'));
    expect(generalDeathVoiceUrl('kingdomWars:zhang-fei')).toBe(generalDeathVoiceUrl('zhang-fei'));
  });

  it('gives each new General of the base deck its own skin and its own death voice, whose file ships', () => {
    const fresh = kingdomWarsGeneralRecords().filter((g) => !g.pack).map((g) => g.id).filter((id) => !Object.prototype.hasOwnProperty.call(generalsData, id));
    expect(fresh).toHaveLength(9);
    for (const id of fresh) {
      expect(generalSkinUrl(kingdomWarsGeneralId(id))).toMatch(/^\/images\/generals\/skins\/classic\/\w+\/\w+\.webp$/);
      const voice = generalDeathVoiceUrl(kingdomWarsGeneralId(id));
      expect(voice).toMatch(/^\/audio\/death\/generals\/\w+\/\w+\.ogg$/);
      expect(existsSync(join(__dirname, '../../assets', voice!.replace('/audio/', 'audio/')))).toBe(true);
    }
  });

  it('gives Lord Liu Bei a portrait of his own, not Liu Bei’s', () => {
    expect(generalSkinUrl(kingdomWarsGeneralId('lord-liu-bei'))).toBe('/images/generals/skins/classic/shu/lordliubei.webp');
    expect(generalSkinUrl(kingdomWarsGeneralId('liu-bei'))).toBe('/images/generals/skins/classic/shu/liubei.webp');
  });

  // Pack Generals still waiting for a picture and a voice: they show the placeholder and are silent.
  const WITHOUT_ART = ['mi-fu-ren', 'li-dian', 'zang-ba', 'chen-wu-and-dong-xi', 'zhang-ren'];

  it('ships the picture and the death voice every pack General has an entry for; without a voice it is silent', () => {
    const pack = kingdomWarsGeneralRecords().filter((g) => g.pack).map((g) => g.id);
    const drawn = pack.filter((id) => generalSkinUrl(kingdomWarsGeneralId(id)) !== GENERAL_PLACEHOLDER_ART_URL);
    expect(pack.filter((id) => !drawn.includes(id))).toEqual(WITHOUT_ART);
    const missing = drawn.flatMap((id) => {
      const voice = generalDeathVoiceUrl(kingdomWarsGeneralId(id));
      return [generalSkinUrl(kingdomWarsGeneralId(id))!.replace('/images/', ''), ...(voice ? [voice.slice(1)] : [])].filter((file) => !existsSync(join(__dirname, '../../assets', file)));
    });
    expect(missing).toEqual([]);
    expect(pack.filter((id) => generalDeathVoiceUrl(kingdomWarsGeneralId(id)) === null).sort()).toEqual(['jiang-wan-and-fei-yi', 'lord-liu-bei', 'ma-dai', ...WITHOUT_ART].sort());
  });

  it('falls back to the placeholder for a General with no art', () => {
    expect(GENERAL_PLACEHOLDER_ART_URL).toBe('/images/generals/special/placeholder.svg');
    expect(generalSkinUrl('kingdomWars:nobody')).toBe(GENERAL_PLACEHOLDER_ART_URL);
  });
});

describe('placeholder portrait shipping', () => {
  it('exists and is copied to images by the app build assets', () => {
    const root = join(__dirname, '../../../..');
    expect(existsSync(join(root, 'projects/content/assets/generals/special/placeholder.svg'))).toBe(true);
    const angular = JSON.parse(readFileSync(join(root, 'angular.json'), 'utf8'));
    const assets: { glob: string; input: string; output?: string }[] = angular.projects.app.architect.build.options.assets;
    const url = GENERAL_PLACEHOLDER_ART_URL.replace('/images/', '');
    expect(assets.some((a) => a.input === 'projects/content/assets' && a.output === 'images' && a.glob === url)).toBe(true);
  });
});

describe('SPRITE_IDS', () => {
  it('lists every sheet of the sheet data, so nothing keeps its own copy', () => {
    const sheetData = JSON.parse(readFileSync(join(__dirname, '../../assets/effects/sheets/sheets.json'), 'utf8')) as Record<string, unknown>;
    expect([...SPRITE_IDS].sort()).toEqual(Object.keys(sheetData).sort());
    expect(SPRITE_IDS).toHaveLength(7);
  });
});

describe('spriteSheet', () => {
  const ids = ['slash', 'slash-fire', 'slash-lightning', 'damage', 'fire', 'lightning', 'chain'] as const;

  it('points each effect at its sheet in the content assets', () => {
    expect(spriteSheet('slash-fire').url).toBe('/images/effects/sheets/slash-fire.webp');
    expect(spriteSheet('chain').url).toBe('/images/effects/sheets/chain.webp');
  });

  it('describes a grid that holds every frame, with a burst and a peak inside it', () => {
    for (const id of ids) {
      const sheet = spriteSheet(id);
      expect(sheet.cols * sheet.rows).toBeGreaterThanOrEqual(sheet.frames);
      expect(sheet.lead).toBeLessThan(sheet.burstEnd);
      expect(sheet.burstEnd).toBeLessThanOrEqual(sheet.frames);
      expect(sheet.peak).toBeLessThan(sheet.frames);
    }
  });
});

// The size of a JPEG file, read from its start-of-frame marker.
function jpegSize(path: string): { width: number; height: number } {
  const data = readFileSync(path);
  let i = 2;
  while (i < data.length) {
    if (data[i] !== 0xff) { i++; continue; }
    const marker = data[i + 1];
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { height: data.readUInt16BE(i + 5), width: data.readUInt16BE(i + 7) };
    i += 2 + data.readUInt16BE(i + 2);
  }
  throw new Error(`No JPEG frame in ${path}`);
}

describe('Starvation art', () => {
  // The full-size facts live in the masters and the crop boxes: the shipped cards are shrunk to 320 px.
  const content = join(__dirname, '../..');
  const masters = join(content, 'assets-src');
  const boxes = JSON.parse(readFileSync(join(content, 'asset-crops.json'), 'utf8')) as Record<string, [number, number, number, number]>;
  const cropSize = (card: string) => ({ width: boxes[card][2], height: boxes[card][3] });

  it('the full card is the landscape scan, laid out like Capture, and the manifest says so', () => {
    const full = jpegSize(join(masters, 'playing-cards/full/tool/starvation.jpg'));
    expect(full).toEqual({ width: 969, height: 651 });
    const capture = jpegSize(join(masters, 'playing-cards/full/tool/capture.jpg'));
    expect(capture.width).toBeGreaterThan(capture.height);
    const entry = JSON.parse(readFileSync(join(masters, 'manifest.json'), 'utf8')).starvation;
    expect({ width: entry.width, height: entry.height }).toEqual(full);
    expect(entry.note).toBeUndefined();
  });

  it('the cropped art is the whole illustration cut from that landscape card, framed as Capture\'s is', () => {
    // Capture's crop is 526 x 536 from a 974 x 654 card; Starvation's card is the same layout, a hair smaller.
    expect(cropSize('tool/capture')).toEqual({ width: 526, height: 536 });
    expect(cropSize('tool/starvation')).toEqual({ width: 523, height: 534 });
  });
});

describe('assetFile', () => {
  it('adds the extension its recipe ships to a reference without one', () => {
    expect(assetFile('effects/sheets/slash')).toBe('effects/sheets/slash.webp');
    expect(assetFile('generals/skins/classic/wei/caocao')).toBe('generals/skins/classic/wei/caocao.webp');
    expect(assetFile('generals/cards/wei/cao-cao')).toBe('generals/cards/wei/cao-cao.webp');
    expect(assetFile('playing-cards/full/tool/duel')).toBe('playing-cards/full/tool/duel.webp');
    expect(assetFile('playing-cards/cropped/tool/duel')).toBe('playing-cards/cropped/tool/duel.webp');
    expect(assetFile('audio/death/generals/wei/caocao')).toBe('audio/death/generals/wei/caocao.ogg');
  });

  it('leaves a path whose recipe names no extension as it is', () => {
    expect(assetFile('ui/brand/logo.png')).toBe('ui/brand/logo.png');
    expect(assetFile('generals/skins/skins.json')).toBe('generals/skins/skins.json');
    expect(assetFile('audio/music/background.ogg')).toBe('audio/music/background.ogg');
  });

  it('matches whole folder names, so a look-alike folder gets nothing', () => {
    expect(assetFile('generals/skins-extra/wei/a')).toBe('generals/skins-extra/wei/a');
  });
});

describe('shipped files', () => {
  const assets = join(__dirname, '../../assets');
  const read = (path: string) => JSON.parse(readFileSync(join(assets, path), 'utf8')) as Record<string, unknown>;
  const localPaths = () => Object.values(read('manifest.json')).map((e) => (e as { localPath: string }).localPath);

  it('has a file for every manifest entry', () => {
    const missing = localPaths().filter((p) => !existsSync(join(assets, assetFile(p))));
    expect(missing).toEqual([]);
  });

  it('has a cropped counterpart for every full playing card', () => {
    const cards = localPaths().filter((p) => p.startsWith('playing-cards/full/'));
    expect(cards.length).toBeGreaterThan(40);
    expect(cards.filter((p) => !existsSync(join(assets, assetFile(p.replace('playing-cards/full/', 'playing-cards/cropped/')))))).toEqual([]);
  });

  it('has a picture for every card the add-on packs bring', () => {
    expect(packCardIds()).toContain('dragon-phoenix');
    expect(packCardIds().filter((id) => !cardArtUrl(id) || !croppedCardArtUrl(id))).toEqual([]);
    expect(croppedCardArtUrl('jade-seal')).toBe('/images/playing-cards/cropped/equipment/treasure/jade-seal.webp');
  });

  it('has a file for every skin', () => {
    const missing = Object.entries(read('generals/skins/skins.json')).filter(([, skin]) => !existsSync(join(assets, assetFile(`generals/skins/classic/${skin as string}`))));
    expect(missing.map(([id]) => id)).toEqual([]);
  });

  it('has a sheet for every sprite effect', () => {
    for (const id of Object.keys(read('effects/sheets/sheets.json'))) expect(existsSync(join(assets, assetFile(`effects/sheets/${id}`)))).toBe(true);
  });

  it('keeps manifest and skin references free of file extensions', () => {
    expect(localPaths().filter((p) => /\.[a-z]+$/.test(p))).toEqual([]);
    expect(Object.values(read('generals/skins/skins.json')).filter((p) => /\.[a-z]+$/.test(p as string))).toEqual([]);
  });
});

describe('generalFaceUrl', () => {
  it("gives the General's face crop, filed like its portrait", () => {
    expect(generalFaceUrl('cao-cao')).toBe('/images/generals/faces/classic/wei/caocao.webp');
  });

  it('maps a Kingdom Wars General through its base General', () => {
    expect(generalFaceUrl('kingdomWars:zhang-fei')).toBe(generalFaceUrl('zhang-fei'));
  });

  it('gives null for a General with no portrait, so the tile can fall back', () => {
    expect(generalFaceUrl('kingdomWars:nobody')).toBeNull();
    expect(generalFaceUrl('nobody')).toBeNull();
  });
});


describe('portraits and faces by art set', () => {
  const entry = (portraits: string[], faces: string[]) => ({ names: { en: 'x', vi: 'x' }, provenance: { en: 'test', vi: 'thử' }, portraits, faces });
  const catalog: ArtSetCatalog = {
    order: ['classic', 'ink'],
    sets: { classic: entry(['cao-cao', 'guan-yu', 'zhang-fei'], ['cao-cao', 'guan-yu', 'zhang-fei']), ink: entry(['cao-cao', 'guan-yu'], ['cao-cao']) },
  };
  const choice = (global: string, overrides: Record<string, string> = {}): ArtChoice => ({ global, overrides, catalog });

  it('serves the chosen set for a General it covers and classic for one it does not', () => {
    expect(generalSkinUrl('guan-yu', choice('ink'))).toBe('/images/generals/skins/ink/shu/guanyu.webp');
    expect(generalSkinUrl('zhang-fei', choice('ink'))).toBe('/images/generals/skins/classic/shu/zhangfei.webp');
  });

  it('uses the override of the base General for a Kingdom Wars id', () => {
    expect(generalSkinUrl('kingdomWars:guan-yu', choice('classic', { 'guan-yu': 'ink' }))).toBe('/images/generals/skins/ink/shu/guanyu.webp');
  });

  it('gives the face of the set that supplied the portrait', () => {
    expect(generalFaceUrl('cao-cao', choice('ink'))).toBe('/images/generals/faces/ink/wei/caocao.webp');
  });

  it('gives no face for a classic General that has no face crop, without an error', () => {
    const noFace: ArtSetCatalog = { order: ['classic'], sets: { classic: entry(['zhang-fei'], []) } };
    expect(generalFaceUrl('zhang-fei', { global: 'classic', overrides: {}, catalog: noFace })).toBeNull();
  });

  it('gives no face when the set that supplied the portrait has none, so no other set\'s face is borrowed', () => {
    expect(generalFaceUrl('guan-yu', choice('ink'))).toBeNull();
  });
});

describe('the shipped art set catalog', () => {
  const assets = join(__dirname, '../../assets');

  it('starts with classic', () => {
    expect(ART_SET_CATALOG.order[0]).toBe('classic');
  });

  it('has a portrait file, and a face file where listed, for every General of every set', () => {
    const missing: string[] = [];
    for (const [set, entry] of Object.entries(ART_SET_CATALOG.sets)) {
      for (const id of entry.portraits) {
        const skin = (skins as Record<string, string>)[id];
        if (!existsSync(join(assets, assetFile(`generals/skins/${set}/${skin}`)))) missing.push(`${set}/${id} portrait`);
        if (entry.faces.includes(id) && !existsSync(join(assets, assetFile(`generals/faces/${set}/${skin}`)))) missing.push(`${set}/${id} face`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('describes every set in English and Vietnamese, without a pointer to the README', () => {
    for (const entry of Object.values(ART_SET_CATALOG.sets)) {
      for (const text of [entry.provenance.en, entry.provenance.vi, entry.names.en, entry.names.vi]) {
        expect(text.trim()).not.toBe('');
        expect(text).not.toMatch(/README/);
      }
    }
  });

  it('gives classic a portrait for every General with a skin; a face crop is optional', () => {
    expect([...ART_SET_CATALOG.sets['classic'].portraits].sort()).toEqual(Object.keys(skins).sort());
  });
});

describe('generalSkinForce', () => {
  it('gives the force folder of the General\'s skin', () => {
    expect(generalSkinForce('cao-cao')).toBe('Wei');
    expect(generalSkinForce('guan-yu')).toBe('Shu');
    expect(generalSkinForce('kingdomWars:diao-chan')).toBe('Qun');
  });

  it('gives null for a General with no skin', () => {
    expect(generalSkinForce('nobody')).toBeNull();
  });
});
