import manifest from '../../assets/manifest.json';
import { DEFAULT_ART_CHOICE, resolveArtSet, type ArtChoice } from './artSets';
import { baseGeneralId, isKingdomWarsGeneralId } from './generalIds';
import skins from '../../assets/generals/skins/skins.json';
import previews from '../../assets/preview/index.json';
import sheetManifest from '../../assets/effects/sheets/sheets.json';
import recipes from '../../asset-recipes.json';
import { packCardData } from './packs';

interface AssetManifestEntry {
  localPath: string;
}

const ASSET_MANIFEST: Record<string, AssetManifestEntry> = manifest;

const RECIPES: Record<string, { op: string; ext?: string }> = recipes;

// A reference to a shipped file is stored without its extension, so a change of format is one edit in
// asset-recipes.json. This adds the extension the recipe with the longest matching folder ships;
// a path whose recipe names none (the logo, the music) is returned as it is.
export function assetFile(path: string): string {
  let key: string | undefined;
  for (const candidate of Object.keys(RECIPES)) {
    if ((path === candidate || path.startsWith(`${candidate}/`)) && (key === undefined || candidate.length > key.length)) key = candidate;
  }
  const ext = key === undefined ? undefined : RECIPES[key].ext;
  return ext ? `${path}.${ext}` : path;
}

// The manifest's entry for a card; a pack card may use another card's picture.
const artEntry = (id: string): AssetManifestEntry | undefined => ASSET_MANIFEST[packCardData(id)?.art ?? id];

export function cardArtUrl(id: string): string | null {
  const entry = artEntry(id);
  return entry ? `/images/${assetFile(entry.localPath)}` : null;
}

// A card's art alone, without the card frame, name or rules text: what the Play
// screen shows, since it draws its own suit, number and name over the art.
export function croppedCardArtUrl(id: string): string | null {
  const entry = artEntry(id);
  return entry ? `/images/${assetFile(entry.localPath.replace(/^playing-cards\/full\//, 'playing-cards/cropped/'))}` : null;
}

const GENERAL_SKINS: Record<string, string> = skins;

// A portrait lives at generals/skins/<art set>/<force>/<pinyin>, a face at generals/faces/<art set>/....
const skinFile = (set: string, skin: string): string => `generals/skins/${set}/${skin}`;
const faceFile = (set: string, skin: string): string => `generals/faces/${set}/${skin}`;

// A General's skin: the portrait used on the Play screen. A General with no
// skin falls back to its crawled card art (the one the Wiki always shows).
// A Kingdom Wars General uses its base General's art; one with none gets the placeholder.
// The art set comes from the viewer's choice (`classic` when none is given).
export function generalSkinUrl(id: string, choice: ArtChoice = DEFAULT_ART_CHOICE): string | null {
  if (isKingdomWarsGeneralId(id)) {
    const base = baseGeneralId(id);
    return generalSkinUrl(base, choice) ?? GENERAL_PLACEHOLDER_ART_URL;
  }
  const skin = GENERAL_SKINS[id];
  return skin ? `/images/${assetFile(skinFile(resolveArtSet(id, choice), skin))}` : cardArtUrl(id);
}

export type GeneralForce = 'Wei' | 'Shu' | 'Wu' | 'Qun' | 'God';

// The force a General's skin is filed under (the folder before the slash in skins.json), which is also where its death
// voice normally lives; null for a General with no skin.
export function generalSkinForce(id: string): GeneralForce | null {
  const folder = GENERAL_SKINS[isKingdomWarsGeneralId(id) ? baseGeneralId(id) : id]?.split('/')[0];
  return folder ? ((folder.charAt(0).toUpperCase() + folder.slice(1)) as GeneralForce) : null;
}

// A General's face, cut square from its portrait for the phone board's small tiles (asset-crops-faces.json), filed like
// the portrait. Null for a General with no portrait, so the tile falls back to whatever art it has.
// The face comes only from the set that supplies the portrait: a set with a portrait but no face crop gives
// none, so the tile shows that portrait and never another set's face.
export function generalFaceUrl(id: string, choice: ArtChoice = DEFAULT_ART_CHOICE): string | null {
  const base = isKingdomWarsGeneralId(id) ? baseGeneralId(id) : id;
  const skin = GENERAL_SKINS[base];
  if (!skin) return null;
  const set = resolveArtSet(base, choice);
  return choice.catalog.sets[set]?.faces.includes(base) ? `/images/${assetFile(faceFile(set, skin))}` : null;
}

// Generals whose skin has no death voice file yet.
// The OKF Generals but Xu Sheng play their Kingdom's cry: they have a skin but no recording, except Ma Dai, whose file
// (shu/madai) ships unused.
// Jiang Wan & Fei Yi and Lord Liu Bei have neither a skin nor a voice; the Lord never uses Liu Bei's.
// The two Hulao Gate entries are pictures of Lü Bu's forms, not Generals.
const NO_DEATH_VOICE = new Set([
  'zuo-ci', 'god-zhao-yun', 'god-cao-cao', 'god-lu-meng', 'god-zhou-yu', 'god-zhuge-liang', 'god-guan-yu', 'god-lu-bu', 'god-sima-yi',
  'cao-zhi', 'yu-jin', 'zhang-chunhua', 'fa-zheng', 'ma-su', 'xu-shu', 'ling-tong', 'wu-guotai', 'chen-gong', 'gao-shun',
  'cao-zhang', 'xun-you', 'wang-yi', 'ma-dai', 'liao-hua', 'guan-xing-and-zhang-bao', 'bu-lianshi', 'cheng-pu', 'han-dang', 'hua-xiong', 'liu-biao', 'zhong-hui',
  'cao-chong', 'guo-huai', 'man-chong', 'guan-ping', 'liu-feng', 'jian-yong', 'pan-zhang-and-ma-zhong', 'zhu-ran', 'yu-fan', 'empress-fu', 'li-ru',
  'gu-yong', 'wu-yi', 'lady-cai', 'han-hao-shi-huan', 'sun-luban', 'cao-zhen', 'chen-qun', 'zhang-song', 'zhou-cang', 'zhu-huan', 'ju-shou',
  'zhu-zhi', 'guo-tu-and-pang-ji', 'zhong-yao', 'cao-xiu', 'quan-cong', 'sun-xiu', 'cao-rui', 'liu-chen', 'gongsun-yuan', 'lady-xiahou', 'zhang-yi',
  'hulao-lu-bu', 'hulao-lu-bu-enraged', 'jiang-wan-and-fei-yi', 'lord-liu-bei',
]);

// Generals with a death voice and no skin: the voice file's <force>/<pinyin>. A General with a skin needs no entry here.
const VOICES_WITHOUT_SKIN: Record<string, string> = {
  'cao-hong': 'wei/caohong',
  'jiang-qin': 'wu/jiangqin',
  'empress-he': 'qun/hetaihou',
};

// A General's death voice: /audio/death/generals/<force>/<pinyin>.ogg, named like its skin
// (Cao Cao: wei/caocao.ogg). Null for a General with no recording.
export function generalDeathVoiceUrl(id: string): string | null {
  const base = baseGeneralId(id);
  const file = GENERAL_SKINS[base] ?? VOICES_WITHOUT_SKIN[base];
  if (!file || NO_DEATH_VOICE.has(base)) return null;
  return `/${assetFile(`audio/death/generals/${file}`)}`;
}

// A skill's id in file names: its English name in lower-case words joined by hyphens ("Refuting Death" is
// refuting-death), the same key the Vietnamese locale uses.
export const skillFileId = (skillName: string): string =>
  skillName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

// The languages each skill preview exists in, by `<General id>_<skill id>`. A preview is a file
// `preview/<force>/<General id>_<skill id>_<language>.mp4` (the force is the General's, in lower case), and is
// listed here when it is added, so the Wiki offers a video only for a skill that has one.
const SKILL_PREVIEWS: Record<string, string[]> = previews;

// The preview video for one of a General's skills, in the language asked for, else in English. `kingdom` is the
// General's force, which names the folder. Null when the skill has none. A Kingdom Wars id and its base id give
// the same video.
export function skillPreviewUrl(generalId: string, skillName: string, language: string, kingdom: string, index: Record<string, string[]> = SKILL_PREVIEWS): string | null {
  const key = `${baseGeneralId(generalId)}_${skillFileId(skillName)}`;
  const languages = index[key] ?? [];
  const chosen = languages.includes(language) ? language : languages.includes('en') ? 'en' : null;
  return chosen ? `/preview/${kingdom.toLowerCase()}/${key}_${chosen}.mp4` : null;
}

// The back of a playing card, shown for a card whose face is hidden.
export const CARD_BACK_ART_URL = '/images/playing-cards/back.jpg';

// The face-down General card, shown for a General another seat hasn't revealed.
// Not in the manifest (it isn't a crawled item), but it ships with the assets.
export const HIDDEN_GENERAL_ART_URL = '/images/generals/special/hidden.jpg';

// The portrait for a General with no skin or card art of its own. Ships with the assets, like the above.
export const GENERAL_PLACEHOLDER_ART_URL = '/images/generals/special/placeholder.svg';

// The mark overlaid on an Ambitionist's seat. Ships with the assets, like the above.
export const AMBITIONIST_ICON_URL = '/images/generals/special/ambitionist-icon.png';

// The banner for a revealed kingdom, hung on the left of its seats; none while the kingdom is hidden.
const KINGDOM_BANNERS: Record<string, string> = { Wei: 'wei', Shu: 'shu', Wu: 'wu', Qun: 'qun' };
export function kingdomBannerUrl(kingdom: string | undefined): string | null {
  const file = kingdom ? KINGDOM_BANNERS[kingdom] : undefined;
  return file ? `/images/ui/banners/${file}.png` : null;
}

// The frame animations played over a seat: a hit's picture and the chain. Each is one PNG grid of
// frames (built by scripts/build-assets.py from assets-src/effects/frames/<folder>), with the numbers its timing needs.
export type SpriteId = 'slash' | 'slash-fire' | 'slash-lightning' | 'damage' | 'fire' | 'lightning' | 'chain';

export interface SpriteSheet {
  url: string;
  frames: number;
  cols: number;
  rows: number;
  // One frame, in px.
  width: number;
  height: number;
  // The frames before the burst: the first large frame (index `lead`) is where a pop-in goes.
  lead: number;
  // The frame the burst ends at, exclusive; frames from here on are the tail.
  burstEnd: number;
  pop: boolean;
  // The frame to show still (reduced motion).
  peak: number;
}

type SheetMeta = Omit<SpriteSheet, 'url'>;
const SHEET_META: Record<SpriteId, SheetMeta> = sheetManifest;

// Every sheet, from the sheet data itself, for whatever needs to act on all of them (the preload).
export const SPRITE_IDS = Object.keys(SHEET_META) as SpriteId[];

export function spriteSheet(id: SpriteId): SpriteSheet {
  return { url: `/images/${assetFile(`effects/sheets/${id}`)}`, ...SHEET_META[id] };
}

// The highest HP with its own icon (ui/hp-ramp/1.png … 8.png): a ramp from red
// through yellow and blue to green, one colour per HP.
const MAX_HP_ICONS = 8;

// The icons for a seat's current HP, shown alongside its number: 1 up to
// N for N HP, stopping at the 8 icons above 8; none at 0 or below (dying).
export function hpIconUrls(hp: number): string[] {
  const count = Math.max(0, Math.min(hp, MAX_HP_ICONS));
  return Array.from({ length: count }, (_, i) => `/images/ui/hp-ramp/${i + 1}.png`);
}

// The badge on a chained seat (the Game screen's chain image).
export const CHAIN_ICON_URL = '/images/ui/chain/chain.png';
// The two halves of a chained seat's chain: one hangs from the top left corner of the General holder, one from the top right.
export const CHAIN_LEFT_URL = '/images/ui/chain/chain-left.png';
export const CHAIN_RIGHT_URL = '/images/ui/chain/chain-right.png';
