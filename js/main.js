// Game entry: screens, input, the main loop and the HUD. Rules live in game.js, drawing in view.js.
import { Sim } from './game.js';
import { View, drawFace } from './view.js';
import { Sound } from './audio.js';
import * as S from './store.js';
import { TUNE as T, POWER, WORLDS } from './data.js';

const $ = (id) => document.getElementById(id);
const canvas = $('game');
const view = new View(canvas);
const sound = new Sound();
const state = S.load();
sound.setMuted(state.muted);

const menuSim = new Sim(1);
menuSim.speed = 12;
let sim = null;
let overlay = 'menu';
let paused = false;
let deathShown = false;
let finished = true;
let banked = { coins: 0, gems: 0 };
let lastNow = performance.now();
let faceMood = '';
let coinMoodUntil = 0;
let shopTab = 'characters';
let ptr = null;
const powerEls = {};
const faceCanvas = $('hudFace');
const faceCtx = faceCanvas.getContext('2d');

function setText(el, v) {
  const s = String(v);
  if (el.textContent !== s) el.textContent = s;
}

function showOverlay(name) {
  overlay = name;
  for (const id of ['menu', 'pause', 'over', 'shop', 'missions', 'tutorial']) {
    $(id).classList.toggle('hidden', id !== name);
  }
  const hudOff = name === 'menu' || name === 'shop' || name === 'missions' || name === null && !sim;
  $('hud').classList.toggle('hidden', !!hudOff);
}

// ---------- run lifecycle ----------
function bank() {
  if (!sim) return;
  const c = sim.counters;
  state.coins += c.coins - banked.coins;
  state.gems += c.gems - banked.gems;
  banked = { coins: c.coins, gems: c.gems };
  S.save(state);
}

function finishRun() {
  if (!sim || finished) return null;
  finished = true;
  bank();
  const c = sim.counters;
  state.runs += 1;
  state.meters += Math.floor(sim.meters);
  state.best = Math.max(state.best, Math.floor(sim.score));
  S.save(state);
  return S.addMissionProgress(state, {
    coins: c.coins, gems: c.gems, meters: Math.floor(sim.meters), jumps: c.jumps,
    rolls: c.rolls, powers: c.powers, dodges: c.dodges, runs: 1,
  });
}

function newRun() {
  const { char, outfit, board, trail } = S.equippedItems(state);
  view.setLook(char, outfit, board, trail);
  view.resetWorld();
  sim = new Sim((Math.random() * 0xffffffff) >>> 0);
  banked = { coins: 0, gems: 0 };
  finished = false;
  deathShown = false;
  paused = false;
  coinMoodUntil = 0;
  sound.unlock();
  sound.startMusic();
  showOverlay(state.tutorial ? null : 'tutorial');
}

function showMenu() {
  finishRun();
  sim = null;
  paused = false;
  view.resetWorld();
  sound.stopMusic();
  refreshMenu();
  showOverlay('menu');
}

function refreshMenu() {
  setText($('menuBest'), state.best);
  setText($('menuCoins'), state.coins);
  setText($('menuGems'), state.gems);
  $('btnSound').textContent = state.muted ? 'الصوت: مقفل' : 'الصوت: شغال';
}

function pauseGame() {
  if (!sim || sim.status !== 'running' || overlay !== null) return;
  paused = true;
  bank();
  showOverlay('pause');
}

function resumeGame() {
  if (!sim || sim.status !== 'running') return;
  paused = false;
  showOverlay(null);
}

function showGameOver() {
  bank();
  const isNew = Math.floor(sim.score) > state.best && sim.score > 0;
  state.best = Math.max(state.best, Math.floor(sim.score));
  S.save(state);
  const canRevive = !sim.reviveUsed && state.coins >= T.REVIVE_COST;
  setText($('overScore'), Math.floor(sim.score));
  setText($('overBest'), state.best);
  setText($('overCoins'), sim.counters.coins);
  $('overNew').classList.toggle('hidden', !isNew);
  $('btnRevive').classList.toggle('hidden', sim.reviveUsed);
  $('btnRevive').disabled = !canRevive;
  $('btnRevive').textContent = `أكمل المشوار مقابل ${T.REVIVE_COST} عملة`;
  $('reviveNote').textContent = canRevive ? '' : (sim.reviveUsed ? 'استخدمت الإكمال مرة وحدة بهذي الجولة' : 'عملاتك ما تكفي للإكمال');
  showOverlay('over');
  sound.stopMusic();
}

function revive() {
  if (!sim || sim.status !== 'dead') return;
  if (state.coins < T.REVIVE_COST) return;
  state.coins -= T.REVIVE_COST;
  S.save(state);
  if (sim.revive()) {
    deathShown = false;
    sound.sfx('revive');
    sound.startMusic();
    showOverlay(null);
  }
}

// ---------- events -> sound and mood ----------
function handleEvents(events) {
  for (const e of events) {
    switch (e.type) {
      case 'coin': sound.sfx('coin'); coinMoodUntil = performance.now() + 250; break;
      case 'gem': sound.sfx('gem'); break;
      case 'power':
        sound.sfx('power');
        setText($('toast'), `${POWER[e.pk].name}!`);
        $('toast').classList.remove('hidden');
        clearTimeout(handleEvents.t);
        handleEvents.t = setTimeout(() => $('toast').classList.add('hidden'), 1200);
        break;
      case 'jump': sound.sfx('jump'); break;
      case 'roll': sound.sfx('roll'); break;
      case 'slam': sound.sfx('roll'); break;
      case 'land': if (e.big) sound.sfx('land'); break;
      case 'launch': sound.sfx('launch'); break;
      case 'lane': sound.sfx('lane'); break;
      case 'hit': sound.sfx('hit'); break;
      case 'shieldbreak': sound.sfx('shield'); break;
      case 'caught': sound.sfx('caught'); break;
      case 'revive': break;
      default: break;
    }
  }
}

// ---------- HUD ----------
function faceMoodNow() {
  if (sim.status === 'dead') return 'dead';
  if (sim.stumble > 0) return 'hurt';
  if (sim.rolling > 0 && sim.grounded) return 'roll';
  if (!sim.grounded) return 'jump';
  if (performance.now() < coinMoodUntil) return 'wow';
  return 'run';
}

function updateHud() {
  if (!sim) return;
  setText($('hudScore'), Math.floor(sim.score));
  setText($('hudCoins'), sim.counters.coins);
  setText($('hudGems'), sim.counters.gems);
  setText($('hudMeters'), `${Math.floor(sim.meters)} م`);
  const { w, night } = sim.worldInfo();
  setText($('hudWorld'), `${WORLDS[w].name}${night ? ' - ليل' : ''}`);
  $('gapFill').style.width = `${Math.max(0, Math.min(1, sim.gap / T.GAP_MAX)) * 100}%`;
  $('gapFill').classList.toggle('danger', sim.gap < T.CATCH_GAP + 1.5);
  for (const k of Object.keys(POWER)) {
    const el = powerEls[k];
    const left = sim.timers[k];
    el.classList.toggle('hidden', !(left > 0));
    if (left > 0) setText(el.querySelector('span'), Math.ceil(left));
  }
  const mood = faceMoodNow();
  if (mood !== faceMood) {
    faceMood = mood;
    const { char } = S.equippedItems(state);
    const skin = '#' + char.skin.toString(16).padStart(6, '0');
    const hair = '#' + char.hair.toString(16).padStart(6, '0');
    drawFace(faceCtx, faceCanvas.width, mood, skin, hair);
  }
}

// ---------- shop and missions ----------
const CAT_LABELS = { characters: 'الشخصيات', outfits: 'الملابس', boards: 'الألواح', trails: 'الآثار' };

function renderShop() {
  setText($('shopCoins'), state.coins);
  const tabs = $('shopTabs');
  tabs.innerHTML = '';
  for (const cat of Object.keys(CAT_LABELS)) {
    const b = document.createElement('button');
    b.className = 'tab' + (cat === shopTab ? ' on' : '');
    b.textContent = CAT_LABELS[cat];
    b.addEventListener('click', () => { shopTab = cat; sound.sfx('click'); renderShop(); });
    tabs.appendChild(b);
  }
  const list = $('shopList');
  list.innerHTML = '';
  const slot = { characters: 'character', outfits: 'outfit', boards: 'board', trails: 'trail' }[shopTab];
  for (const item of S.shopItems(shopTab)) {
    const owned = state.owned[shopTab].includes(item.id);
    const equipped = state.equipped[slot] === item.id;
    const card = document.createElement('div');
    card.className = 'card';
    const sw = document.createElement('span');
    sw.className = 'swatch';
    const c = item.shirt ?? item.color ?? item.skin;
    sw.style.background = c ? '#' + c.toString(16).padStart(6, '0') : 'transparent';
    if (!c) sw.classList.add('none');
    const name = document.createElement('span');
    name.className = 'cname';
    name.textContent = item.name;
    const info = document.createElement('span');
    info.className = 'cprice';
    info.textContent = equipped ? 'مستعمل' : owned ? 'عندك' : `${item.price} عملة`;
    const btn = document.createElement('button');
    btn.className = 'small';
    btn.textContent = equipped ? 'مستعمل' : owned ? 'استعمله' : 'اشتره';
    btn.disabled = equipped;
    btn.addEventListener('click', () => {
      if (owned) {
        S.equip(state, shopTab, item.id);
        sound.sfx('click');
        setMsg('تم التغيير');
      } else {
        const r = S.buy(state, shopTab, item.id);
        if (r === 'ok') { sound.sfx('coin'); setMsg('تم الشراء والاستعمال'); }
        else if (r === 'poor') setMsg('عملاتك ما تكفي');
      }
      renderShop();
    });
    card.append(sw, name, info, btn);
    list.appendChild(card);
  }
}

function setMsg(t) {
  setText($('shopMsg'), t);
}

function renderMissions() {
  const list = S.dailyFor(state);
  const box = $('missionList');
  box.innerHTML = '';
  for (const m of list) {
    const card = document.createElement('div');
    card.className = 'card mission';
    const txt = document.createElement('span');
    txt.className = 'cname';
    txt.textContent = m.text;
    const bar = document.createElement('div');
    bar.className = 'bar';
    const fill = document.createElement('div');
    fill.className = 'fill';
    fill.style.width = `${Math.min(100, (m.progress / m.target) * 100)}%`;
    bar.appendChild(fill);
    const info = document.createElement('span');
    info.className = 'cprice';
    info.textContent = m.claimed ? 'تم الاستلام' : `${Math.floor(m.progress)} / ${m.target}`;
    card.append(txt, bar, info);
    box.appendChild(card);
  }
  setText($('missionBonus'), state.daily.claimedAll ? 'تم استلام مكافأة الكل' : 'إذا خلصت الثلاثة تاخذ مكافأة إضافية');
}

// ---------- input ----------
function playable() {
  return !!sim && sim.status === 'running' && overlay === null && !paused;
}

function act(name) {
  if (!playable()) return;
  if (name === 'left') sim.move(-1);
  else if (name === 'right') sim.move(1);
  else if (name === 'jump') sim.jump();
  else if (name === 'roll') sim.roll();
}

document.addEventListener('pointerdown', (e) => {
  sound.unlock();
  if (e.target.closest && e.target.closest('button')) return;
  ptr = { x: e.clientX, y: e.clientY };
}, { passive: true });

document.addEventListener('pointerup', (e) => {
  if (!ptr) return;
  const dx = e.clientX - ptr.x;
  const dy = e.clientY - ptr.y;
  ptr = null;
  if (!playable()) return;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 30) { act('jump'); return; }
  if (Math.abs(dx) > Math.abs(dy)) act(dx > 0 ? 'right' : 'left');
  else act(dy < 0 ? 'jump' : 'roll');
});

document.addEventListener('keydown', (e) => {
  const k = e.key;
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(k)) e.preventDefault();
  if (k === 'ArrowLeft' || k === 'a' || k === 'A') act('left');
  else if (k === 'ArrowRight' || k === 'd' || k === 'D') act('right');
  else if (k === 'ArrowUp' || k === 'w' || k === 'W' || k === ' ') act('jump');
  else if (k === 'ArrowDown' || k === 's' || k === 'S') act('roll');
  else if (k === 'p' || k === 'P' || k === 'Escape') {
    if (paused) resumeGame(); else pauseGame();
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) pauseGame();
});

// ---------- buttons ----------
$('btnPlay').addEventListener('click', () => { sound.sfx('click'); newRun(); });
$('btnShop').addEventListener('click', () => { sound.sfx('click'); renderShop(); showOverlay('shop'); });
$('btnMissions').addEventListener('click', () => { sound.sfx('click'); renderMissions(); showOverlay('missions'); });
$('btnSound').addEventListener('click', () => {
  state.muted = !state.muted;
  sound.setMuted(state.muted);
  S.save(state);
  refreshMenu();
});
$('btnShopBack').addEventListener('click', () => { showMenu(); });
$('btnMissBack').addEventListener('click', () => { showMenu(); });
$('btnTutOk').addEventListener('click', () => {
  state.tutorial = true;
  S.save(state);
  showOverlay(null);
});
$('btnPause').addEventListener('click', pauseGame);
$('btnResume').addEventListener('click', resumeGame);
$('btnQuit').addEventListener('click', () => { showMenu(); });
$('btnRevive').addEventListener('click', revive);
$('btnAgain').addEventListener('click', () => { finishRun(); newRun(); });
$('btnMenu').addEventListener('click', () => { showMenu(); });

for (const k of Object.keys(POWER)) powerEls[k] = $(`pw-${k}`);

// ---------- main loop ----------
function frame(now) {
  const dt = Math.min(0.05, (now - lastNow) / 1000);
  lastNow = now;
  const running = !!sim && sim.status === 'running' && overlay === null && !paused;
  if (running) sim.update(dt);
  const ev = sim ? sim.drainEvents() : [];
  if (sim) {
    handleEvents(ev);
    if (sim.status === 'dead' && !deathShown) {
      deathShown = true;
      showGameOver();
    }
  }
  const vs = sim || menuSim;
  view.frame(vs, dt, now / 1000, ev, running);
  if (sim) updateHud();
  requestAnimationFrame(frame);
}

// ---------- start ----------
refreshMenu();
showOverlay('menu');
window.addEventListener('resize', () => view.resize());
requestAnimationFrame((t) => { lastNow = t; requestAnimationFrame(frame); });

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./service-worker.js').catch(() => {});
  });
}

// Test hook: lets the browser tests read the state. Harmless for players.
window.__runner = {
  get sim() { return sim; },
  state,
  view,
  S,
  newRun,
  showMenu,
  pauseGame,
  resumeGame,
  revive,
  finishRun,
  act,
};
