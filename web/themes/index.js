/* テーマの描画の差し替えを、THEMES[x].draw に入れる（config.js から直接読み込むと循環するので、ここで後から入れる） */
import { THEMES } from '../core/config.js';
import space from './space.js';
import hubble from './hubble.js';
import brain from './brain.js';
import cockpit from './cockpit.js';
import tree from './tree.js';
import flower from './flower.js';
import { actZukan as flowerZukan } from './flower_zukan.js';
import clockwork from './clockwork.js';
import abyss from './abyss.js';
import bionet from './bionet.js';
import rain from './rain.js';
import fairy, { act07 as fairyAct07, actMagic as fairyMagic, actLamp as fairyLamp } from './fairy.js';
import aurora from './aurora.js';
import frost, { act07 as frostAct07, actDay as frostDay, actDusk as frostDusk, actNight as frostNight } from './frost.js';
import voyager, { act07 as voyagerAct07 } from './voyager.js';
import firefly from './firefly.js';
import campfire from './campfire.js';
import japan, {
  actDay as japanDay,
  actDusk as japanDusk,
  actNight as japanNight,
  actSpring as japanSpring,
  actSummer as japanSummer,
  actAutumn as japanAutumn,
  actWinter as japanWinter
} from './japan.js';
import planetx from './planetx.js';
import hanabi, { act07 as hanabiAct07 } from './hanabi.js';
import moon from './moon.js';
import shuttle2, {
  act07 as shuttle2Act07,
  actRSS as shuttle2ActRSS,
  actCap as shuttle2ActCap,
  actOAA as shuttle2ActOAA
} from './shuttle2.js';
import spectrum from './spectrum.js';
import steamclock from './steamclock.js';

Object.assign(THEMES.space.draw, space, hubble); // 07 は HUBBLE（旧 SPACE の渦巻き銀河の 07 は 2026-12-23 に消した。Git の記録にある）
Object.assign(THEMES.brain.draw, brain);
Object.assign(THEMES.cockpit.draw, cockpit);
Object.assign(THEMES.sefirot.draw, tree);
Object.assign(THEMES.flower.draw, flower);
Object.assign(THEMES.clockwork.draw, clockwork);
Object.assign(THEMES.abyss.draw, abyss);
Object.assign(THEMES.bionet.draw, bionet);
Object.assign(THEMES.rain.draw, rain);
Object.assign(THEMES.fairy.draw, fairy);
Object.assign(THEMES.aurora.draw, aurora);
Object.assign(THEMES.frost.draw, frost);
Object.assign(THEMES.voyager.draw, voyager);
Object.assign(THEMES.firefly.draw, firefly);
Object.assign(THEMES.campfire.draw, campfire);
Object.assign(THEMES.japan.draw, japan);
Object.assign(THEMES.planetx.draw, planetx);
Object.assign(THEMES.hanabi.draw, hanabi);
Object.assign(THEMES.moon.draw, moon);
Object.assign(THEMES.shuttle2.draw, shuttle2);
Object.assign(THEMES.spectrum.draw, spectrum);
Object.assign(THEMES.steamclock.draw, steamclock);
// STEAM CLOCK の 10・11 は、まず CLOCKWORK と同じ描き方（どちらも絵を使わない）
THEMES.steamclock.draw[10] = clockwork[10];
THEMES.steamclock.draw[11] = clockwork[11];
THEMES.shuttle2.act = { '07': [shuttle2Act07, shuttle2ActRSS, shuttle2ActCap, shuttle2ActOAA] };
THEMES.voyager.act = { '07': voyagerAct07 };
THEMES.frost.act = { '07': [frostAct07, frostDay, frostDusk, frostNight] };
THEMES.japan.act = { '07': [japanDay, japanDusk, japanNight, japanSpring, japanSummer, japanAutumn, japanWinter] };
THEMES.hanabi.act = { '07': hanabiAct07 };
THEMES.fairy.act = { '07': [fairyAct07, fairyMagic, fairyLamp] };
THEMES.flower.act = { '07': flowerZukan };
