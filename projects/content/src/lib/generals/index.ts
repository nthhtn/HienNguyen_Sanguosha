import type { SkillDefinition } from 'engine';
import type { GeneralSkillSet } from './types';
import { WEI_GENERALS } from './wei';
import { SHU_GENERALS } from './shu';
import { WU_GENERALS } from './wu';
import { QUN_GENERALS } from './qun';
import { WIND_GENERALS } from './wind';
import { FIRE_GENERALS } from './fire';
import { FOREST_GENERALS } from './forest';
import { MOUNTAIN_GENERALS } from './mountain';
import { OKF_2011_GENERALS } from './okf2011';
import { OKF_2012_GENERALS } from './okf2012';
import { OKF_2013_GENERALS } from './okf2013';
import { OKF_2014_GENERALS } from './okf2014';
import { OKF_2015_GENERALS } from './okf2015';

const HAND_CODED: GeneralSkillSet[] = [...WEI_GENERALS, ...SHU_GENERALS, ...WU_GENERALS, ...QUN_GENERALS, ...WIND_GENERALS, ...FIRE_GENERALS, ...FOREST_GENERALS, ...MOUNTAIN_GENERALS, ...OKF_2011_GENERALS, ...OKF_2012_GENERALS, ...OKF_2013_GENERALS, ...OKF_2014_GENERALS, ...OKF_2015_GENERALS];

// Skill logic keyed by general id. A general with data but no entry here is a
// playable vanilla general (skills: []).
export const GENERAL_SKILLS: ReadonlyMap<string, SkillDefinition[]> = new Map(HAND_CODED.map((g) => [g.id, g.skills]));

// The 25 base Generals (the standard edition), by force. Their skills are real;
// the expansions' wait for their own sub-projects.
export const BASE_GENERAL_IDS: readonly string[] = [
  'cao-cao', 'guo-jia', 'sima-yi', 'xiahou-dun', 'xu-chu', 'zhang-liao', 'zhen-ji',
  'guan-yu', 'huang-yueying', 'liu-bei', 'ma-chao', 'zhang-fei', 'zhao-yun', 'zhuge-liang',
  'da-qiao', 'gan-ning', 'huang-gai', 'lu-meng', 'lu-xun', 'sun-quan', 'sun-shangxiang', 'zhou-yu',
  'diao-chan', 'hua-tuo', 'lu-bu',
];

// The 8 Wind Generals (stage 8).
export const WIND_GENERAL_IDS: readonly string[] = ['cao-ren', 'xiahou-yuan', 'huang-zhong', 'wei-yan', 'xiao-qiao', 'zhou-tai', 'zhang-jiao', 'yu-ji', 'god-lu-meng', 'god-guan-yu'];

// The 8 Fire Generals (stage 9).
export const FIRE_GENERAL_IDS: readonly string[] = ['dian-wei', 'xun-yu', 'pang-tong', 'fire-zhuge-liang', 'taishi-ci', 'pang-de', 'yan-liang-and-wen-chou', 'yuan-shao', 'god-zhou-yu', 'god-zhuge-liang'];

// The 8 Forest Generals (stage 10).
export const FOREST_GENERAL_IDS: readonly string[] = ['xu-huang', 'cao-pi', 'meng-huo', 'zhu-rong', 'sun-jian', 'lu-su', 'dong-zhuo', 'jia-xu', 'god-cao-cao', 'god-lu-bu'];

// The 8 Mountain Generals (stage 11).
export const MOUNTAIN_GENERAL_IDS: readonly string[] = ['zhang-he', 'deng-ai', 'liu-shan', 'jiang-wei', 'sun-ce', 'zhang-zhao-and-zhang-hong', 'cai-wenji', 'zuo-ci', 'god-zhao-yun', 'god-sima-yi'];

// The OKF (OverKnight Fame) 2011 Generals, an add-on pack of the Identity deck. Cao Zhi's skills are written;
// the other ten arrive one at a time.
export const OKF_2011_GENERAL_IDS: readonly string[] = ['cao-zhi', 'yu-jin', 'zhang-chunhua', 'fa-zheng', 'ma-su', 'xu-shu', 'ling-tong', 'xu-sheng', 'wu-guotai', 'chen-gong', 'gao-shun'];

// The OKF 2012 Generals of the same add-on pack, one at a time. A General reworked in 2012 ships as a variant with its
// own id and keeps the 2011 one (developer's decision, 2026-12-15).
export const OKF_2012_GENERAL_IDS: readonly string[] = ['cao-zhang', 'xun-you', 'wang-yi', 'ma-dai', 'liao-hua', 'guan-xing-and-zhang-bao', 'bu-lianshi', 'cheng-pu', 'han-dang', 'hua-xiong', 'liu-biao', 'zhong-hui'];

// The OKF 2013 Generals of the same add-on pack, one at a time.
export const OKF_2013_GENERAL_IDS: readonly string[] = ['cao-chong', 'guo-huai', 'man-chong', 'guan-ping', 'liu-feng', 'jian-yong', 'pan-zhang-and-ma-zhong', 'zhu-ran', 'yu-fan', 'empress-fu', 'li-ru'];

// The OKF 2014 Generals of the same add-on pack, one at a time.
export const OKF_2014_GENERAL_IDS: readonly string[] = ['gu-yong', 'ju-shou', 'zhu-huan', 'zhou-cang', 'zhang-song', 'chen-qun', 'cao-zhen', 'sun-luban', 'han-hao-shi-huan', 'lady-cai', 'wu-yi'];

// The OKF 2015 Generals of the same add-on pack, one at a time.
export const OKF_2015_GENERAL_IDS: readonly string[] = ['zhu-zhi', 'zhang-yi', 'lady-xiahou', 'gongsun-yuan', 'liu-chen', 'cao-rui', 'sun-xiu', 'quan-cong', 'cao-xiu', 'zhong-yao', 'guo-tu-and-pang-ji'];

// Every OKF General of every year: what the pack adds to the Identity pool.
export const OKF_GENERAL_IDS: readonly string[] = [...OKF_2011_GENERAL_IDS, ...OKF_2012_GENERAL_IDS, ...OKF_2013_GENERAL_IDS, ...OKF_2014_GENERAL_IDS, ...OKF_2015_GENERAL_IDS];
