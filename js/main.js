// Game entry: screens, input, the main loop and the HUD. Rules live in game.js, drawing in view.js.
import { Sim } from './game.js';
import { View, drawFace } from './view.js';
import { Sound, worldMusic, MENU_MUSIC } from './audio.js';
import * as S from './store.js';
import { TUNE as T, POWER, WORLDS, PHRASES, ACHIEVEMENTS } from './data.js';

// Short vibration for hits and milestones. Phones without it just skip this.
function buzz(pattern) {
  try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (e) { /* ignore */ }
}

const $ = (id) => document.getElementById(id);
const canvas = $('game');
const view = new View(canvas);
const sound = new Sound();
const state = S.load();
sound.setMuted(state.muted);
sound.setVolume(state.volume);
sound.setMusicOn(state.music);
let lastWorld = -1;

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
const chaseCanvas = $('chaseCanvas');
const chaseCtx = chaseCanvas.getContext('2d');
let runLook = null; // colours of the runner for this run: set in newRun
let toastT = 0;

function setText(el, v) {
  const s = String(v);
  if (el.textContent !== s) el.textContent = s;
}

// Short Iraqi words and power names on the toast line. One toast at a time.
function showToast(text, ms = 1200) {
  setText($('toast'), text);
  $('toast').classList.remove('hidden');
  clearTimeout(toastT);
  toastT = setTimeout(() => $('toast').classList.add('hidden'), ms);
}

function showOverlay(name) {
  overlay = name;
  for (const id of ['menu', 'pause', 'over', 'shop', 'missions', 'tutorial']) {
    $(id).classList.toggle('hidden', id !== name);
  }
  const hudOff = name === 'menu' || name === 'shop' || name === 'missions' || name === null && !sim;
  $('hud').classList.toggle('hidden', !!hudOff);
  syncMusic();
}

// Decides which music should play now: menu theme, the stage loop, or silence.
function syncMusic() {
  if (document.hidden || overlay === 'pause') { sound.pauseMusic(); return; }
  if (overlay === 'over') return; // the game-over jingle plays on its own
  if (overlay === 'menu' || overlay === 'shop' || overlay === 'missions') {
    sound.resumeMusic();
    sound.play(MENU_MUSIC);
    return;
  }
  if (sim && sim.status === 'running') { // overlay is null or the tutorial
    const w = sim.worldInfo().w;
    const W = WORLDS[w];
    sound.resumeMusic();
    sound.play(worldMusic(w, W.maqam, W.bpm));
    return;
  }
  sound.pauseMusic();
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

// Lifetime totals for this run. Adds only what changed since the last call, so a
// revive and a second death do not count twice. Returns achievements claimed now.
let booked = { coins: 0, gems: 0, meters: 0, dodges: 0 };
function bookRun() {
  if (!sim) return [];
  const c = sim.counters;
  const now = { coins: c.coins, gems: c.gems, meters: Math.floor(sim.meters), dodges: c.dodges };
  const add = {};
  for (const k of Object.keys(now)) add[k] = now[k] - booked[k];
  booked = now;
  S.addLife(state, add);
  return S.claimAchievements(state);
}

// Daily missions get only what changed since the last booking, so a death, a revive, a pause
// or leaving the run never counts the same coins or metres twice.
let mBooked = { coins: 0, gems: 0, meters: 0, jumps: 0, rolls: 0, powers: 0, dodges: 0 };
function bookMissions() {
  if (!sim) return 0;
  const c = sim.counters;
  const now = { coins: c.coins, gems: c.gems, meters: Math.floor(sim.meters), jumps: c.jumps, rolls: c.rolls, powers: c.powers, dodges: c.dodges };
  const add = {};
  for (const k of Object.keys(now)) add[k] = now[k] - mBooked[k];
  mBooked = now;
  return S.addMissionProgress(state, add);
}

function finishRun() {
  if (!sim || finished) return 0;
  finished = true;
  bank();
  state.meters += Math.floor(sim.meters);
  state.best = Math.max(state.best, Math.floor(sim.score));
  S.save(state);
  bookRun();
  return bookMissions();
}

function hex(c) {
  return '#' + c.toString(16).padStart(6, '0');
}

function newRun() {
  const { char, outfit, board, trail } = S.equippedItems(state);
  view.setLook(char, outfit, board, trail);
  runLook = { skin: hex(char.skin), hair: hex(char.hair), shirt: hex(outfit.shirt), pants: hex(outfit.pants), head: outfit.head };
  view.resetWorld();
  sim = new Sim((Math.random() * 0xffffffff) >>> 0);
  banked = { coins: 0, gems: 0 };
  booked = { coins: 0, gems: 0, meters: 0, dodges: 0 };
  mBooked = { coins: 0, gems: 0, meters: 0, jumps: 0, rolls: 0, powers: 0, dodges: 0 };
  finished = false;
  deathShown = false;
  paused = false;
  coinMoodUntil = 0;
  faceMood = '';
  sound.unlock();
  lastWorld = -1;
  S.addLife(state, { runs: 1 });
  S.addMissionProgress(state, { runs: 1 });
  if (state.tutorial) showToast(PHRASES.start, 900);
  showOverlay(state.tutorial ? null : 'tutorial');
}

function showMenu() {
  finishRun();
  sim = null;
  paused = false;
  view.resetWorld();
  refreshMenu();
  showOverlay('menu');
}

function refreshMenu() {
  setText($('menuBest'), state.best);
  setText($('menuCoins'), state.coins);
  setText($('menuGems'), state.gems);
  $('btnSound').textContent = state.muted ? 'الصوت: مقفل' : 'الصوت: شغال';
  $('btnMusic').textContent = state.music ? 'الموسيقى: شغالة' : 'الموسيقى: مقفلة';
  $('volRange').value = String(Math.round(state.volume * 100));
}

function pauseGame() {
  if (!sim || sim.status !== 'running' || overlay !== null) return;
  paused = true;
  bank();
  bookRun();
  bookMissions();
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
  const w = sim.worldInfo().w;
  const score = Math.floor(sim.score);
  const worldBest = Math.max(state.bestByWorld[w] || 0, score);
  state.bestByWorld[w] = worldBest;
  S.save(state);
  const got = bookRun();
  const missionCoins = bookMissions();
  setText($('overWorld'), `أعلى نقاط بـ${WORLDS[w].name}: ${worldBest}`);
  const parts = [];
  if (got.length) parts.push(`إنجاز جديد: ${got.map((a) => a.text).join('، ')} (+${got.reduce((s, a) => s + a.reward, 0)} دينار)`);
  if (missionCoins) parts.push(`مهمة خلصت: +${missionCoins} دينار`);
  $('overAch').textContent = parts.join(' - ');
  $('overAch').classList.toggle('hidden', !parts.length);
  if (parts.length) buzz([30, 50, 30]);
  const canRevive = !sim.reviveUsed && state.coins >= T.REVIVE_COST;
  setText($('overScore'), Math.floor(sim.score));
  setText($('overBest'), state.best);
  setText($('overCoins'), sim.counters.coins);
  $('overNew').classList.toggle('hidden', !isNew);
  $('btnRevive').classList.toggle('hidden', sim.reviveUsed);
  $('btnRevive').disabled = !canRevive;
  $('btnRevive').textContent = `أكمل المشوار مقابل ${T.REVIVE_COST} عملة`;
  $('reviveNote').textContent = canRevive ? '' : (sim.reviveUsed ? 'استخدمت الإكمال مرة وحدة بهذي الجولة' : 'عملاتك ما تكفي للإكمال');
  $('toast').classList.add('hidden');
  sound.jingle();
  showOverlay('over');
}

function revive() {
  if (!sim || sim.status !== 'dead') return;
  if (state.coins < T.REVIVE_COST) return;
  state.coins -= T.REVIVE_COST;
  S.save(state);
  if (sim.revive()) {
    deathShown = false;
    buzz(30);
    sound.sfx('revive');
    showOverlay(null);
  }
}

// ---------- events -> sound and mood ----------
function handleEvents(events) {
  for (const e of events) {
    switch (e.type) {
      case 'coin': sound.sfx('coin'); coinMoodUntil = performance.now() + 250; break;
      case 'gem':
        sound.sfx('gem');
        if (sim && sim.counters.gems % 5 === 0) showToast(PHRASES.gem, 900);
        break;
      case 'power':
        sound.sfx('power');
        buzz(15);
        showToast(`${POWER[e.pk].name}!`);
        break;
      case 'jump': sound.sfx('jump'); break;
      case 'roll': sound.sfx('roll'); break;
      case 'slam': sound.sfx('roll'); break;
      case 'land': if (e.big) sound.sfx('land'); break;
      case 'launch': sound.sfx('launch'); break;
      case 'lane': sound.sfx('lane'); break;
      case 'hit': sound.sfx('hit'); buzz(25); showToast(PHRASES.chase, 900); break;
      case 'shieldbreak': sound.sfx('shield'); buzz(20); break;
      case 'caught': sound.sfx('caught'); buzz([60, 40, 120]); break;
      case 'revive': showToast(PHRASES.revive, 1400); break;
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
    drawFace(faceCtx, faceCanvas.width, mood, runLook.skin, runLook.hair, runLook.head);
  }
  drawChase();
}

// ---------- the chaser strip: a guard and his dog behind the runner ----------
// The gap between them is sim.gap. The closer they are, the closer they come on the strip.
function drawLegs(g, x, y, swing, color) {
  g.strokeStyle = color;
  g.lineWidth = 3;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(x - 2, y - 14); g.lineTo(x - 2 + swing * 5, y);
  g.moveTo(x + 2, y - 14); g.lineTo(x + 2 - swing * 5, y);
  g.stroke();
}

function drawChase() {
  const g = chaseCtx;
  const W = chaseCanvas.width, H = chaseCanvas.height;
  const ground = H - 8;
  const step = Math.sin(sim.t * 13);
  g.clearRect(0, 0, W, H);
  g.fillStyle = 'rgba(255, 220, 150, 0.35)';
  g.fillRect(0, ground, W, 2);

  const frac = Math.max(0, Math.min(1, sim.gap / T.GAP_MAX));
  const runX = W - 34;
  const dogX = runX - 22 - frac * (W - 110);
  const guardX = dogX - 30;

  // guard: blue uniform, red cap, angry brows, a stick in his hand
  drawLegs(g, guardX, ground, -step, '#16365f');
  g.fillStyle = '#1d4e8a';
  g.fillRect(guardX - 6, ground - 30, 12, 17);
  g.fillStyle = '#e0b08a';
  g.beginPath(); g.arc(guardX, ground - 36, 6.5, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#b3261e';
  g.fillRect(guardX - 7, ground - 43, 14, 4);
  g.strokeStyle = '#1b1210'; g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(guardX - 4, ground - 39); g.lineTo(guardX - 1, ground - 37);
  g.moveTo(guardX + 4, ground - 39); g.lineTo(guardX + 1, ground - 37);
  g.stroke();
  g.strokeStyle = '#6b4500'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(guardX + 7, ground - 22); g.lineTo(guardX + 14, ground); g.stroke();

  // dog: brown, tongue out, tail up
  g.fillStyle = '#8b5a2b';
  g.strokeStyle = '#8b5a2b'; g.lineWidth = 2.4; g.lineCap = 'round';
  g.beginPath(); g.ellipse(dogX, ground - 9, 10, 6, 0, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.arc(dogX + 9, ground - 15, 5, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.moveTo(dogX - 9, ground - 11); g.lineTo(dogX - 15, ground - 18); g.stroke();
  g.beginPath();
  g.moveTo(dogX - 5, ground - 6); g.lineTo(dogX - 5 + step * 4, ground);
  g.moveTo(dogX + 4, ground - 6); g.lineTo(dogX + 4 - step * 4, ground);
  g.stroke();
  g.fillStyle = '#1b1210';
  g.beginPath(); g.arc(dogX + 10, ground - 16, 1.2, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#e4506a';
  g.fillRect(dogX + 12, ground - 11, 3, 3);

  // runner: shirt and head in the chosen look, lifted while in the air
  const lift = Math.min(3, Math.max(0, sim.y)) * 6;
  const rg = ground - lift;
  drawLegs(g, runX, rg, step, runLook.pants);
  g.fillStyle = runLook.shirt;
  g.fillRect(runX - 6, rg - 30, 12, 17);
  g.fillStyle = runLook.skin;
  g.beginPath(); g.arc(runX, rg - 36, 6.5, 0, Math.PI * 2); g.fill();
  g.fillStyle = runLook.hair;
  g.beginPath(); g.arc(runX, rg - 37, 6.5, Math.PI, 0); g.fill();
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
  const head = document.createElement('p');
  head.className = 'note';
  head.textContent = 'الإنجازات (تنحسب من مجموعك الكلي)';
  box.appendChild(head);
  for (const a of ACHIEVEMENTS) {
    const done = state.achDone.includes(a.id);
    const v = Math.min(a.target, S.achValue(state, a));
    const card = document.createElement('div');
    card.className = 'card mission';
    const txt = document.createElement('span');
    txt.className = 'cname';
    txt.textContent = a.text;
    const bar = document.createElement('div');
    bar.className = 'bar';
    const fill = document.createElement('div');
    fill.className = 'fill';
    fill.style.width = `${(v / a.target) * 100}%`;
    bar.appendChild(fill);
    const info = document.createElement('span');
    info.className = 'cprice';
    info.textContent = done ? 'تم' : `${v} / ${a.target}`;
    card.append(txt, bar, info);
    box.appendChild(card);
  }
  const bestHead = document.createElement('p');
  bestHead.className = 'note';
  bestHead.textContent = 'أعلى نقاط بكل مرحلة';
  box.appendChild(bestHead);
  WORLDS.forEach((W, i) => {
    const best = state.bestByWorld[i];
    const card = document.createElement('div');
    card.className = 'card mission';
    const txt = document.createElement('span');
    txt.className = 'cname';
    txt.textContent = W.stage;
    const info = document.createElement('span');
    info.className = 'cprice';
    info.textContent = best ? `${best} نقطة` : 'ما لعبتها بعد';
    card.append(txt, info);
    box.appendChild(card);
  });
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
  sound.unlock();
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
  syncMusic();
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
$('btnMusic').addEventListener('click', () => {
  state.music = !state.music;
  sound.setMusicOn(state.music);
  S.save(state);
  refreshMenu();
});
$('volRange').addEventListener('input', (e) => {
  state.volume = Math.min(1, Math.max(0, Number(e.target.value) / 100));
  sound.setVolume(state.volume);
});
$('volRange').addEventListener('change', () => S.save(state));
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
    sound.setSpeed(sim.speed);
    const w = sim.worldInfo().w;
    if (w !== lastWorld) {
      const first = lastWorld === -1;
      lastWorld = w;
      if (w + 1 > state.bestStage) { state.bestStage = w + 1; S.save(state); }
      syncMusic();
      if (!first) { showToast(WORLDS[w].stage, 1600); buzz([40, 60, 40]); }
    }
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
