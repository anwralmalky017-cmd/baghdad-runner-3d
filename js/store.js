// Save data. Uses localStorage when it works, otherwise keeps the data in memory for this visit.
import { mulberry32 } from './game.js';
import { CHARACTERS, OUTFITS, BOARDS, TRAILS, MISSIONS, MISSION_REWARD, ALL_MISSIONS_BONUS, ACHIEVEMENTS } from './data.js';

const KEY = 'baghdad-runner-save-v1';
const mem = {};
let ls = null;
try {
  ls = window.localStorage;
  ls.setItem('__probe', '1');
  ls.removeItem('__probe');
} catch (e) {
  ls = null;
}

function readRaw() {
  try {
    if (ls) return ls.getItem(KEY);
  } catch (e) { /* fall through to memory */ }
  return mem[KEY] || null;
}

function writeRaw(val) {
  mem[KEY] = val;
  try {
    if (ls) ls.setItem(KEY, val);
  } catch (e) { /* memory copy is kept */ }
}

export function defaults() {
  return {
    coins: 0, gems: 0, best: 0, runs: 0, meters: 0,
    owned: { characters: ['samir'], outfits: ['classic'], boards: ['none'], trails: ['none'] },
    equipped: { character: 'samir', outfit: 'classic', board: 'none', trail: 'none' },
    muted: false, volume: 0.8, music: true, tutorial: false,
    daily: { date: '', picks: [], claimedAll: false },
    bestByWorld: {}, bestStage: 0,
    life: { coins: 0, gems: 0, meters: 0, dodges: 0, runs: 0 },
    achDone: [],
  };
}

export function load() {
  const base = defaults();
  let s = null;
  try { s = JSON.parse(readRaw() || 'null'); } catch (e) { s = null; }
  if (!s || typeof s !== 'object') return base;
  const out = Object.assign(base, s);
  out.owned = Object.assign(base.owned, s.owned || {});
  out.equipped = Object.assign(base.equipped, s.equipped || {});
  out.daily = Object.assign(base.daily, s.daily || {});
  // make sure equipped items are still owned
  for (const [cat, key] of [['characters', 'character'], ['outfits', 'outfit'], ['boards', 'board'], ['trails', 'trail']]) {
    if (!out.owned[cat].includes(out.equipped[key])) out.equipped[key] = out.owned[cat][0];
  }
  return out;
}

export function save(state) {
  try { writeRaw(JSON.stringify(state)); } catch (e) { /* ignore */ }
}

// ---------- shop ----------
const CATS = {
  characters: { list: CHARACTERS, slot: 'character' },
  outfits: { list: OUTFITS, slot: 'outfit' },
  boards: { list: BOARDS, slot: 'board' },
  trails: { list: TRAILS, slot: 'trail' },
};

export function shopItems(cat) { return CATS[cat].list; }

export function itemOf(state, cat, id) {
  const list = CATS[cat].list;
  return list.find((i) => i.id === id) || list[0];
}

export function equippedItems(state) {
  return {
    char: itemOf(state, 'characters', state.equipped.character),
    outfit: itemOf(state, 'outfits', state.equipped.outfit),
    board: itemOf(state, 'boards', state.equipped.board),
    trail: itemOf(state, 'trails', state.equipped.trail),
  };
}

export function equip(state, cat, id) {
  if (!CATS[cat] || !state.owned[cat].includes(id)) return false;
  state.equipped[CATS[cat].slot] = id;
  save(state);
  return true;
}

// returns 'ok' | 'owned' | 'poor' | 'nope'
export function buy(state, cat, id) {
  if (!CATS[cat]) return 'nope';
  const item = CATS[cat].list.find((i) => i.id === id);
  if (!item) return 'nope';
  if (state.owned[cat].includes(id)) return 'owned';
  if (state.coins < item.price) return 'poor';
  state.coins -= item.price;
  state.owned[cat].push(id);
  equip(state, cat, id);
  save(state);
  return 'ok';
}

// ---------- lifetime totals and achievements ----------
export function addLife(state, add) {
  for (const k of Object.keys(state.life)) state.life[k] += Math.max(0, Number(add[k] || 0));
  save(state);
}

// Current value of the counter an achievement watches.
export function achValue(state, a) {
  return a.total === 'stage' ? state.bestStage : (state.life[a.total] || 0);
}

// Claims every achievement that is now reached. Returns the list that was just claimed.
export function claimAchievements(state) {
  const got = [];
  for (const a of ACHIEVEMENTS) {
    if (state.achDone.includes(a.id)) continue;
    if (achValue(state, a) >= a.target) {
      state.achDone.push(a.id);
      state.coins += a.reward;
      got.push(a);
    }
  }
  if (got.length) save(state);
  return got;
}

// ---------- daily missions ----------
function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function todayKey(d = new Date()) {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

// Three missions per local day, chosen from one seed so every player gets the same ones.
export function dailyFor(state, key = todayKey()) {
  if (state.daily.date !== key || !Array.isArray(state.daily.picks) || state.daily.picks.length !== 3) {
    const r = mulberry32(hashStr(key));
    const pool = MISSIONS.slice();
    const picks = [];
    for (let i = 0; i < 3; i++) {
      const idx = Math.floor(r() * pool.length);
      const m = pool.splice(idx, 1)[0];
      const level = Math.floor(r() * m.targets.length);
      picks.push({ id: m.id, level, progress: 0, claimed: false });
    }
    state.daily = { date: key, picks, claimedAll: false };
    save(state);
  }
  return state.daily.picks.map((p) => {
    const def = MISSIONS.find((m) => m.id === p.id);
    const target = def.targets[p.level];
    return { ...p, def, target, text: def.text.replace('{n}', String(target)), done: p.progress >= target };
  });
}

// Adds one finished run's numbers to today's missions. Returns coins earned from rewards.
export function addMissionProgress(state, add) {
  let reward = 0;
  const list = dailyFor(state);
  for (const m of list) {
    const pick = state.daily.picks.find((p) => p.id === m.id);
    const inc = Number(add[m.def.metric] || 0);
    if (inc > 0 && pick.progress < m.target) pick.progress = Math.min(m.target, pick.progress + inc);
    if (!pick.claimed && pick.progress >= m.target) {
      pick.claimed = true;
      reward += MISSION_REWARD;
    }
  }
  if (!state.daily.claimedAll && state.daily.picks.every((p) => p.claimed)) {
    state.daily.claimedAll = true;
    reward += ALL_MISSIONS_BONUS;
  }
  state.coins += reward;
  save(state);
  return reward;
}
