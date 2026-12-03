// Game logic only: no rendering here. The same code runs in the browser and in the bot tests.
import { TUNE as T, WORLDS, POWER, HIT_GAP_BY_STAGE } from './data.js';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Obstacle shapes. bottom/top are the vertical band the body must avoid.
// bar: a sign hung overhead, only rolling under it works.
// train/truck: move toward the runner faster than the track ('extra').
export const KIND = {
  barrier: { len: 1.6, bottom: 0, top: 0.9 },
  wall: { len: 1.6, bottom: 0, top: 2.8 },
  bar: { len: 1.0, bottom: 1.3, top: 2.4 },
  train: { len: 16, bottom: 0, top: 3.2, extra: 6, long: true },
  truck: { len: 7, bottom: 0, top: 2.8, extra: 12, long: true },
  ramp: { len: 3, bottom: 0, top: 0.4 },
};

// Row templates: list of things placed in distinct lanes.
const ROWS = {
  barrier: ['barrier'],
  barrier2: ['barrier', 'barrier'],
  wall: ['wall'],
  bar: ['bar'],
  bar_barrier: ['bar', 'barrier'],
  wall_barrier: ['wall', 'barrier'],
  train: ['train'],
  truck: ['truck'],
  ramp: ['ramp'],
  coins: [],
};
// [row, weight, minimum difficulty]
const TABLE = [
  ['barrier', 3, 0], ['barrier2', 2, 0.1], ['wall', 2, 0.1], ['bar', 2, 0], ['bar_barrier', 1, 0.25],
  ['wall_barrier', 1, 0.4], ['train', 1, 0.15], ['truck', 1, 0.3], ['ramp', 1, 0], ['coins', 3, 0],
];
const POWER_KEYS = Object.keys(POWER);
const BLOCKING_KINDS = new Set(['barrier', 'wall', 'bar', 'train', 'truck']);
const WALL_KINDS = new Set(['wall', 'train', 'truck']);

export class Sim {
  constructor(seed = 1, mode = 'normal') {
    this.mode = mode;
    this.seed = seed >>> 0;
    this.rng = mulberry32(this.seed);
    this.status = 'running'; // 'idle' | 'running' | 'dead'
    this.t = 0;
    this.speed = T.SPEED0;
    this.meters = 0;
    this.score = 0;
    this.counters = { coins: 0, gems: 0, jumps: 0, rolls: 0, powers: 0, dodges: 0 };
    this.lane = 1;        // 0 left, 1 centre, 2 right
    this.px = 0;          // smoothed lateral position
    this.y = 0;
    this.vy = 0;
    this.grounded = true;
    this.rolling = 0;
    this.stumble = 0;
    this.invuln = 0;
    this.timers = { magnet: 0, jet: 0, double: 0, shield: 0, sneaker: 0 };
    this.gap = T.GAP0;
    this.reviveUsed = false;
    this.caught = false;
    this.obstacles = [];
    this.pickups = [];
    this.events = [];
    this.nextId = 1;
    this.rowIndex = 0;
    this.sinceRow = 99;
    this.spacing = 18;
    this.errors = [];     // logic assertions; the test bot reads these
    this.hitsBy = {};
    this.spawnedBy = {};
  }

  // ---------- player input ----------
  move(dir) {
    if (this.status !== 'running') return;
    const n = Math.max(0, Math.min(2, this.lane + dir));
    if (n !== this.lane) {
      this.lane = n;
      this.events.push({ type: 'lane' });
    }
  }

  jump() {
    if (this.status !== 'running' || this.timers.jet > 0) return false;
    if (!this.grounded || this.rolling > 0) return false;
    const h = this.timers.sneaker > 0 ? T.JUMP_H_SNEAKER : T.JUMP_H;
    this.vy = Math.sqrt(2 * T.GRAVITY * h);
    this.grounded = false;
    this.counters.jumps++;
    this.events.push({ type: 'jump' });
    return true;
  }

  roll() {
    if (this.status !== 'running' || this.timers.jet > 0) return false;
    if (this.grounded) {
      if (this.rolling <= 0) {
        this.rolling = T.ROLL_TIME;
        this.counters.rolls++;
        this.events.push({ type: 'roll' });
      }
    } else {
      this.vy = -40;
      this.events.push({ type: 'slam' });
    }
    return true;
  }

  revive() {
    if (this.reviveUsed || this.status !== 'dead') return false;
    this.reviveUsed = true;
    this.status = 'running';
    this.caught = false;
    this.gap = T.REVIVE_GAP;
    this.invuln = 2.5;
    this.stumble = 0;
    this.rolling = 0;
    for (const o of this.obstacles) if (o.z > -20 && o.z < 8) o.gone = true;
    this.events.push({ type: 'revive' });
    return true;
  }

  // ---------- world info ----------
  worldInfo() {
    const seg = Math.floor(this.meters / T.WORLD_LEN);
    const w = seg % WORLDS.length;
    const night = WORLDS[w].forceNight || Math.floor(seg / WORLDS.length) % 2 === 1;
    return { seg, w, night };
  }

  drainEvents() {
    const ev = this.events;
    this.events = [];
    return ev;
  }

  // ---------- simulation step ----------
  update(dt) {
    if (this.status !== 'running') return;
    dt = Math.min(dt, 0.05);
    this.t += dt;

    const target = Math.min(T.SPEED_MAX, T.SPEED0 + this.t * T.SPEED_RAMP + this.worldInfo().seg * 0.5);
    const f = this.stumble > 0 ? 0.45 : 1;
    this.speed += (target * f - this.speed) * Math.min(1, dt * 3);
    const move = this.speed * dt;
    this.meters += move * 0.5;
    this.score += move * 0.5 * (this.timers.double > 0 ? 2 : 1);

    for (const k in this.timers) if (this.timers[k] > 0) this.timers[k] = Math.max(0, this.timers[k] - dt);
    if (this.rolling > 0) this.rolling -= dt;
    if (this.stumble > 0) this.stumble -= dt;
    if (this.invuln > 0) this.invuln -= dt;

    // lateral: glide toward the chosen lane
    const tx = (this.lane - 1) * T.LANE_W;
    this.px += (tx - this.px) * Math.min(1, dt * 14);

    // vertical
    if (this.timers.jet > 0) {
      this.grounded = false;
      this.vy = 0;
      this.rolling = 0;
      this.y += (T.JET_Y - this.y) * Math.min(1, dt * 5);
    } else {
      this.vy -= T.GRAVITY * dt;
      this.y += this.vy * dt;
      if (this.y <= 0) {
        if (!this.grounded && this.vy < -6) this.events.push({ type: 'land', big: this.vy < -16 });
        this.y = 0;
        this.vy = 0;
        this.grounded = true;
      } else {
        this.grounded = false;
      }
    }
    const ph = this.rolling > 0 ? T.ROLL_H : T.STAND_H;

    // world objects come toward the runner
    for (const o of this.obstacles) o.z += (this.speed + o.extra) * dt;
    for (const p of this.pickups) {
      p.z += this.speed * dt;
      if (this.timers.magnet > 0 && p.z < 0 && p.z > -9 && Math.abs(p.x - this.px) < 4.5) {
        p.x += (this.px - p.x) * Math.min(1, dt * 8);
        p.z += (0 - p.z) * Math.min(1, dt * 5);
      }
    }

    // chaser distance
    if (this.stumble <= 0) {
      this.gap = Math.min(T.GAP_MAX, this.gap + (T.GAP_REGEN + (this.timers.sneaker > 0 ? 1.5 : 0)) * dt);
    }

    // rows
    this.sinceRow += move;
    if (this.sinceRow >= this.spacing) {
      this.sinceRow = 0;
      this.spawnRow();
    }

    this.collide(ph, dt);
    this.checkZone();

    this.obstacles = this.obstacles.filter((o) => !o.gone && o.z < T.REMOVE_Z + o.len / 2);
    this.pickups = this.pickups.filter((p) => !p.got && !p.gone && p.z < T.REMOVE_Z);
  }

  collide(ph, dt) {
    const px = this.px;
    for (const p of this.pickups) {
      if (p.got) continue;
      if (Math.abs(p.z) > 0.9 + this.speed * dt * 0.5) continue;
      if (Math.abs(p.x - px) > 1.0) continue;
      if (Math.abs(p.y - (this.y + 0.9)) > 1.4) continue;
      p.got = true;
      this.collect(p);
    }
    for (const o of this.obstacles) {
      if (o.hit) continue;
      if (o.kind === 'ramp') {
        if (!o.used && this.grounded && Math.abs(o.z) < 1.0 && Math.abs(px - (o.lane - 1) * T.LANE_W) < 1.0) {
          o.used = true;
          this.vy = Math.sqrt(2 * T.GRAVITY * T.LAUNCH_H);
          this.grounded = false;
          this.events.push({ type: 'launch' });
        }
        continue;
      }
      if (!o.counted && o.z > o.len / 2 + 0.45) {
        o.counted = true;
        this.counters.dodges++;
      }
      if (this.timers.jet > 0 || this.invuln > 0) continue;
      if (Math.abs(o.z) > o.len / 2 + 0.45) continue;
      if (Math.abs(px - (o.lane - 1) * T.LANE_W) > 1.0) continue;
      const top = this.y + ph;
      if (top <= o.bottom || this.y >= o.top) continue;
      this.hit(o);
    }
  }

  collect(p) {
    const mult = this.timers.double > 0 ? 2 : 1;
    if (p.kind === 'coin') {
      this.counters.coins++;
      this.score += 10 * mult;
      this.events.push({ type: 'coin' });
    } else if (p.kind === 'gem') {
      this.counters.gems++;
      this.score += 50 * mult;
      this.events.push({ type: 'gem' });
    } else {
      this.counters.powers++;
      this.timers[p.pk] = POWER[p.pk].sec;
      if (p.pk === 'jet') this.grounded = false;
      this.events.push({ type: 'power', pk: p.pk });
    }
  }

  hit(o) {
    o.hit = true;
    this.hitsBy[o.kind] = (this.hitsBy[o.kind] || 0) + 1;
    if (this.timers.shield > 0) {
      this.timers.shield = 0;
      this.invuln = 0.8;
      this.events.push({ type: 'shieldbreak' });
      return;
    }
    if (this.gap <= T.CATCH_GAP) {
      this.status = 'dead';
      this.caught = true;
      this.events.push({ type: 'caught', kind: o.kind });
      return;
    }
    const stageHit = HIT_GAP_BY_STAGE[Math.min(this.worldInfo().seg, HIT_GAP_BY_STAGE.length - 1)];
    this.gap -= this.timers.sneaker > 0 ? stageHit * 0.5 : stageHit;
    this.stumble = 1.0;
    this.invuln = 1.2;
    this.rolling = 0;
    this.events.push({ type: 'hit', kind: o.kind });
    this.events.push({ type: 'stumble' });
  }

  // Test aid: a lane change must always be possible. Error if all three lanes hold a wall-type
  // object (wall, train, truck) close to the runner. Barriers and bars can be jumped or rolled.
  checkZone() {
    const lanes = new Set();
    for (const o of this.obstacles) {
      if (o.hit || (o.kind !== 'wall' && o.kind !== 'train' && o.kind !== 'truck')) continue;
      const front = -o.z - o.len / 2;
      if (o.z < o.len / 2 + 0.45 && front < 6) lanes.add(o.lane);
    }
    if (lanes.size >= 3 && this.errors.length < 20) this.errors.push(`all lanes blocked at t=${this.t.toFixed(1)}`);
  }

  // ---------- spawning ----------
  pickType(diff) {
    const opts = TABLE.filter((r) => diff >= r[2]);
    const total = opts.reduce((s, r) => s + r[1], 0);
    let x = this.rng() * total;
    for (const r of opts) {
      x -= r[1];
      if (x <= 0) return r[0];
    }
    return 'coins';
  }

  addObstacle(kind, lane, z) {
    const k = KIND[kind];
    this.obstacles.push({
      id: this.nextId++, kind, lane, z, len: k.len, bottom: k.bottom, top: k.top,
      extra: k.extra || 0, long: !!k.long, hit: false, counted: false, used: false, gone: false,
    });
    this.spawnedBy[kind] = (this.spawnedBy[kind] || 0) + 1;
  }

  addPickup(kind, lane, z, y, pk) {
    this.pickups.push({ id: this.nextId++, kind, lane, x: (lane - 1) * T.LANE_W, z, y, pk, got: false, gone: false });
  }

  spawnRow() {
    const r = this.rng;
    // difficulty rises with time or distance, whichever gets there first
    const diff = Math.min(1, Math.max(this.t / T.DIFF_TIME, this.meters / T.DIFF_METERS));
    const z = T.SPAWN_Z;
    // lanes held by a long vehicle that has only just entered at the spawn point
    const busy = [false, false, false];
    for (const o of this.obstacles) if (o.long && o.z < T.SPAWN_Z + 30) busy[o.lane] = true;
    const nBusy = busy.filter(Boolean).length;
    const maxBlocks = 2 - nBusy;
    const lanes = [0, 1, 2].filter((l) => !busy[l]);
    for (let i = lanes.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [lanes[i], lanes[j]] = [lanes[j], lanes[i]];
    }

    let type = this.rowIndex < 2 ? 'coins' : this.pickType(diff);
    let kinds = ROWS[type];
    const blockers = kinds.filter((k) => k !== 'ramp');
    if (blockers.length > maxBlocks || kinds.length > lanes.length) {
      type = 'coins';
      kinds = [];
    }
    // Trains and trucks move faster than the track, so they can close in on walls from another row.
    // Keep at most two lanes holding wall-type objects on screen at any time, so a lane is always free.
    const wallLanes = new Set();
    for (const o of this.obstacles) if (!o.hit && !o.gone && WALL_KINDS.has(o.kind)) wallLanes.add(o.lane);
    const newWall = kinds.filter((k) => WALL_KINDS.has(k)).length;
    if (newWall && wallLanes.size + newWall > 2) {
      type = 'barrier';
      kinds = ROWS.barrier;
    }
    const blockedLanes = new Set();
    for (let i = 0; i < kinds.length; i++) {
      this.addObstacle(kinds[i], lanes[i], z);
      if (kinds[i] !== 'ramp') blockedLanes.add(lanes[i]);
    }
    if (blockedLanes.size > 2) this.errors.push('row blocks all lanes');

    // coins: lines in lanes with nothing in them, arcs over barriers
    for (const l of [0, 1, 2]) {
      if (blockedLanes.has(l) || busy[l]) continue;
      if (r() < 0.85) for (let k = 0; k < 6; k++) this.addPickup('coin', l, z + k * 2.0, 0.9);
    }
    for (let i = 0; i < kinds.length; i++) {
      if (kinds[i] === 'barrier') {
        const l = lanes[i];
        for (let k = -1; k <= 1; k++) this.addPickup('coin', l, z + k * 1.2, 2.5);
      }
    }
    const freeLanes = [0, 1, 2].filter((l) => !blockedLanes.has(l) && !busy[l]);
    if (freeLanes.length && r() < 0.14) {
      const l = freeLanes[Math.floor(r() * freeLanes.length)];
      this.addPickup('gem', l, z + 4, 1.0);
    }
    if (this.rowIndex > 4 && freeLanes.length && r() < 0.06) {
      const l = freeLanes[Math.floor(r() * freeLanes.length)];
      this.addPickup('power', l, z + 2, 1.0, POWER_KEYS[Math.floor(r() * POWER_KEYS.length)]);
    }

    const long = kinds.some((k) => KIND[k].long);
    // at least ~0.9 s between rows: a jump lands before the next row arrives
    this.spacing = Math.max(18, this.speed * 0.9) * (1 + 0.2 * r()) + (long ? 6 : 0);
    this.spawnedBy.rows = (this.spawnedBy.rows || 0) + 1;
    this.rowIndex++;
  }
}
