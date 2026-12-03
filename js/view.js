// Rendering only. Reads the Sim state and draws it. Nothing here changes the game rules.
import * as THREE from '../vendor/three.module.min.js';
import { TUNE as T, WORLDS, POWER } from './data.js';

const MAX_COINS = 480;
const MAX_GEMS = 160;
const MAX_PARTS = 90;
const STRIPE_N = 34;
const STRIPE_GAP = 8;
const STRIPE_LOOP = STRIPE_N * STRIPE_GAP;
const DECOR_GAP = 9;

const col = (c) => new THREE.Color(c);

// Textures are made once and shared.
let coinTex = null, checkTex = null;
const numTexCache = new Map();
function coinTexture() {
  if (coinTex) return coinTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(46, 40, 8, 64, 64, 64);
  grd.addColorStop(0, '#fff3b0');
  grd.addColorStop(0.55, '#ffc83d');
  grd.addColorStop(1, '#b07d12');
  g.fillStyle = grd;
  g.beginPath(); g.arc(64, 64, 63, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#7a5300'; g.lineWidth = 7;
  g.beginPath(); g.arc(64, 64, 52, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#7a5200';
  g.font = 'bold 74px Cairo, Tahoma, Arial, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('د', 64, 70);
  coinTex = new THREE.CanvasTexture(c);
  return coinTex;
}
function checkTexture() {
  if (checkTex) return checkTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#b3261e';
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2 === 0) g.fillRect(i * 16, j * 16, 16, 16);
  checkTex = new THREE.CanvasTexture(c);
  return checkTex;
}
function numberTexture(num) {
  if (numTexCache.has(num)) return numTexCache.get(num);
  const c = document.createElement('canvas');
  c.width = 128; c.height = 96;
  const g = c.getContext('2d');
  g.font = 'bold 84px Cairo, Tahoma, Arial, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 10; g.strokeStyle = '#0b2a55';
  g.strokeText(num, 64, 50);
  g.fillStyle = '#ffffff';
  g.fillText(num, 64, 50);
  const tex = new THREE.CanvasTexture(c);
  numTexCache.set(num, tex);
  return tex;
}

// ---------- face (drawn on a 2D canvas, shown in the HUD portrait) ----------
// mood: run | jump | roll | hurt | dead | wow
export function drawFace(ctx, size, mood, skin, hair, head = 'none') {
  const s = size;
  const cx = s / 2;
  ctx.clearRect(0, 0, s, s);
  ctx.beginPath();
  ctx.arc(cx, s * 0.52, s * 0.42, 0, Math.PI * 2);
  ctx.fillStyle = skin;
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(cx, s * 0.34, s * 0.43, s * 0.26, 0, Math.PI, 0);
  ctx.fillStyle = hair;
  ctx.fill();

  // head cloth: shimagh (red and white checks) and aqal (black cord)
  if (head === 'shimagh' || head === 'aqal') {
    if (head === 'shimagh') {
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, s * 0.3, s * 0.44, s * 0.24, 0, Math.PI, 0);
      ctx.closePath();
      ctx.fillStyle = '#f4f1ea';
      ctx.fill();
      ctx.clip();
      ctx.strokeStyle = '#b3261e';
      ctx.lineWidth = s * 0.05;
      for (let i = -4; i <= 4; i++) {
        const x = cx + i * s * 0.12;
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + s * 0.3, s * 0.6); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x + s * 0.3, 0); ctx.lineTo(x, s * 0.6); ctx.stroke();
      }
      ctx.restore();
    }
    ctx.beginPath();
    ctx.ellipse(cx, s * 0.3, s * 0.4, s * 0.08, 0, 0, Math.PI * 2);
    ctx.strokeStyle = '#141414';
    ctx.lineWidth = s * 0.06;
    ctx.stroke();
  }

  const ey = s * 0.5;
  const ex = s * 0.17;
  ctx.strokeStyle = '#1b1210';
  ctx.fillStyle = '#1b1210';
  ctx.lineWidth = Math.max(2, s * 0.05);
  ctx.lineCap = 'round';
  const eye = (x) => {
    if (mood === 'hurt' || mood === 'dead') {
      const r = s * 0.07;
      ctx.beginPath();
      ctx.moveTo(x - r, ey - r); ctx.lineTo(x + r, ey + r);
      ctx.moveTo(x + r, ey - r); ctx.lineTo(x - r, ey + r);
      ctx.stroke();
    } else if (mood === 'roll') {
      ctx.beginPath();
      ctx.moveTo(x - s * 0.08, ey); ctx.lineTo(x + s * 0.08, ey);
      ctx.stroke();
    } else if (mood === 'wow') {
      ctx.beginPath();
      ctx.arc(x, ey, s * 0.075, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(x, ey, s * 0.06, 0, Math.PI * 2);
      ctx.fill();
    }
  };
  eye(cx - ex);
  eye(cx + ex);

  const my = s * 0.72;
  ctx.beginPath();
  if (mood === 'jump' || mood === 'wow') {
    ctx.ellipse(cx, my, s * 0.09, s * 0.11, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (mood === 'hurt') {
    ctx.moveTo(cx - s * 0.16, my); ctx.quadraticCurveTo(cx - s * 0.08, my - s * 0.06, cx, my);
    ctx.quadraticCurveTo(cx + s * 0.08, my + s * 0.06, cx + s * 0.16, my);
    ctx.stroke();
  } else if (mood === 'dead') {
    ctx.arc(cx, my + s * 0.1, s * 0.13, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  } else if (mood === 'roll') {
    ctx.moveTo(cx - s * 0.1, my); ctx.lineTo(cx + s * 0.1, my);
    ctx.stroke();
  } else {
    ctx.arc(cx, my - s * 0.04, s * 0.14, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }
}

export class View {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.scene = new THREE.Scene();
    const d = WORLDS[0].day;
    this.fog = new THREE.Fog(d.sky, 45, 150);
    this.scene.fog = this.fog;
    this.scene.background = col(d.sky);

    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 260);
    this.camPos = new THREE.Vector3(0, 4, 7);
    this.hemi = new THREE.HemisphereLight(d.hemi, d.hemiG, d.hemiI);
    this.sun = new THREE.DirectionalLight(d.sun, d.sunI);
    this.sun.position.set(-6, 12, 8);
    this.scene.add(this.hemi, this.sun);

    // night stars: one Points object, shown only at night
    const starPos = [];
    for (let i = 0; i < 180; i++) starPos.push((Math.random() - 0.5) * 220, 16 + Math.random() * 28, -170 + Math.random() * 100);
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
    this.stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.3, fog: false, transparent: true, opacity: 0.9 }));
    this.stars.visible = false;
    this.scene.add(this.stars);

    this.matGround = new THREE.MeshLambertMaterial({ color: d.ground });
    this.matStripe = new THREE.MeshLambertMaterial({ color: d.stripe });
    this.matSide = new THREE.MeshLambertMaterial({ color: d.side });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 330), this.matGround);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, 0, -100);
    const sideGeo = new THREE.BoxGeometry(4, 0.5, 330);
    const sideL = new THREE.Mesh(sideGeo, this.matSide);
    const sideR = new THREE.Mesh(sideGeo, this.matSide);
    sideL.position.set(-5.5, 0.25, -100);
    sideR.position.set(5.5, 0.25, -100);
    this.scene.add(ground, sideL, sideR);

    this.stripes = new THREE.InstancedMesh(new THREE.BoxGeometry(0.08, 0.02, 3.5), this.matStripe, STRIPE_N * 2);
    this.scene.add(this.stripes);

    // shared geometry for the rest
    this.geo = {
      coin: new THREE.CylinderGeometry(0.3, 0.3, 0.07, 16).rotateX(Math.PI / 2),
      gem: new THREE.SphereGeometry(0.24, 12, 8).scale(0.8, 1.3, 0.8), // date fruit
      part: new THREE.BoxGeometry(0.16, 0.16, 0.16),
      orb: new THREE.SphereGeometry(0.4, 12, 8),
    };
    this.matCoin = new THREE.MeshLambertMaterial({ color: 0xffffff, map: coinTexture(), emissive: 0x6b4a00, emissiveIntensity: 0.4 });
    this.matGem = new THREE.MeshLambertMaterial({ color: 0x8a4a1f, emissive: 0x2a1000, emissiveIntensity: 0.5 });
    this.coins = new THREE.InstancedMesh(this.geo.coin, this.matCoin, MAX_COINS);
    this.gems = new THREE.InstancedMesh(this.geo.gem, this.matGem, MAX_GEMS);
    this.coins.count = 0;
    this.gems.count = 0;
    this.coins.frustumCulled = false;
    this.gems.frustumCulled = false;
    this.scene.add(this.coins, this.gems);
    this.dummy = new THREE.Object3D();

    this.protos = {};
    this.obs = new Map();
    this.powerMeshes = new Map();
    this.powerMats = {};
    for (const k of Object.keys(POWER)) {
      this.powerMats[k] = new THREE.MeshLambertMaterial({ color: POWER[k].color, emissive: POWER[k].color, emissiveIntensity: 0.35 });
    }

    // particles: fixed pool
    this.parts = [];
    for (let i = 0; i < MAX_PARTS; i++) {
      const m = new THREE.Mesh(this.geo.part, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1 }));
      m.visible = false;
      this.scene.add(m);
      this.parts.push({ m, v: new THREE.Vector3(), life: 0, max: 1, g: 20 });
    }
    this.trailAcc = 0;

    this.shield = new THREE.Mesh(
      new THREE.SphereGeometry(1.25, 16, 10),
      new THREE.MeshBasicMaterial({ color: POWER.shield.color, transparent: true, opacity: 0.22, depthWrite: false }),
    );
    this.shield.visible = false;
    this.scene.add(this.shield);

    this.decor = [];
    this.decorAcc = 0;
    this.decorProtos = {};
    this.palCache = {};
    this.trauma = 0;
    this.runPhase = 0;
    this.player = null;
    this.P = null;
    this.look = null;
    this.resize();
  }

  resize() {
    const w = window.innerWidth || 390;
    const h = window.innerHeight || 844;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = w / h < 0.6 ? 70 : 62;
    this.camera.updateProjectionMatrix();
  }

  // Build the runner from the chosen character, outfit, board and trail.
  setLook(char, outfit, board, trail) {
    this.look = { char, outfit, board, trail };
    if (this.P) this.scene.remove(this.P.group);
    const mat = (c) => new THREE.MeshLambertMaterial({ color: c });
    const skin = mat(char.skin), hair = mat(char.hair), shirt = mat(outfit.shirt), pants = mat(outfit.pants);
    const shoe = mat(0x2a2220);
    const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);

    const group = new THREE.Group();
    const rig = new THREE.Group();
    group.add(rig);
    const s = char.scale;
    rig.scale.set(s, s, s);
    const torso = box(0.72, 0.85, 0.42, shirt);
    torso.position.set(0, 1.42, 0);
    const head = new THREE.Group();
    head.position.set(0, 2.2, 0);
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.3, 18, 12), skin);
    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.32, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), hair);
    hairCap.position.set(0, 0.04, -0.01);
    hairCap.scale.set(1, 0.8, 1.05);
    head.add(face, hairCap);
    const legL = new THREE.Group(), legR = new THREE.Group();
    legL.position.set(-0.19, 0.92, 0);
    legR.position.set(0.19, 0.92, 0);
    const legBoxL = box(0.26, 0.92, 0.28, pants); legBoxL.position.set(0, -0.46, 0);
    const legBoxR = box(0.26, 0.92, 0.28, pants); legBoxR.position.set(0, -0.46, 0);
    const shoeL = box(0.27, 0.14, 0.42, shoe); shoeL.position.set(0, -0.86, 0.06);
    const shoeR = box(0.27, 0.14, 0.42, shoe); shoeR.position.set(0, -0.86, 0.06);
    legL.add(legBoxL, shoeL);
    legR.add(legBoxR, shoeR);
    const armL = new THREE.Group(), armR = new THREE.Group();
    armL.position.set(-0.5, 1.8, 0);
    armR.position.set(0.5, 1.8, 0);
    const armBoxL = box(0.22, 0.72, 0.22, shirt); armBoxL.position.set(0, -0.36, 0);
    const armBoxR = box(0.22, 0.72, 0.22, shirt); armBoxR.position.set(0, -0.36, 0);
    armL.add(armBoxL);
    armR.add(armBoxR);
    rig.add(torso, head, legL, legR, armL, armR);

    // long dishdasha over the legs
    if (outfit.robe) {
      const robe = box(0.8, 1.75, 0.5, shirt);
      robe.position.set(0, 1.05, 0);
      rig.add(robe);
    }
    // head cloth: shimagh (checks, with a hanging back piece) and aqal (black cord)
    if (outfit.head === 'shimagh' || outfit.head === 'aqal') {
      if (outfit.head === 'shimagh') {
        const cloth = new THREE.Mesh(new THREE.SphereGeometry(0.335, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ map: checkTexture() }));
        cloth.position.set(0, 0.1, 0);
        cloth.scale.set(1.05, 0.62, 1.08);
        const drape = box(0.64, 0.5, 0.05, new THREE.MeshLambertMaterial({ map: checkTexture() }));
        drape.position.set(0, -0.1, 0.27);
        head.add(cloth, drape);
      }
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.035, 6, 20), mat(0x141414));
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, 0.22, 0);
      head.add(ring);
    }
    // jersey number on the back of the shirt (the camera sees the back)
    if (outfit.num) {
      const numPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.375), new THREE.MeshBasicMaterial({ map: numberTexture(outfit.num), transparent: true }));
      numPlane.position.set(0, 1.42, 0.218);
      rig.add(numPlane);
    }

    let boardMesh = null;
    if (board.color) {
      boardMesh = box(0.95, 0.09, 1.9, mat(board.color));
      boardMesh.position.set(0, 0.04, 0.05);
      group.add(boardMesh);
    }
    this.trailCfg = trail.color ? trail : null;

    this.scene.add(group);
    this.P = { group, rig, head, legL, legR, armL, armR, boardMesh, skin: '#' + char.skin.toString(16).padStart(6, '0'), hair: '#' + char.hair.toString(16).padStart(6, '0') };
    this.faceSkin = this.P.skin;
    this.faceHair = this.P.hair;
  }

  // ---------- world objects ----------
  buildProto(kind) {
    const mat = (c, e) => new THREE.MeshLambertMaterial({ color: c, emissive: e || 0x000000 });
    const g = new THREE.Group();
    const add = (geo, m, x, y, z) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); g.add(me); return me; };
    switch (kind) {
      case 'barrier':
        add(new THREE.BoxGeometry(1.5, 0.9, 0.7), mat(0xe85d3a), 0, 0.45, 0);
        add(new THREE.BoxGeometry(1.55, 0.18, 0.74), mat(0xffffff), 0, 0.8, 0);
        break;
      case 'wall':
        add(new THREE.BoxGeometry(1.6, 2.8, 0.8), mat(0xb5703b), 0, 1.4, 0);
        add(new THREE.BoxGeometry(1.64, 0.2, 0.84), mat(0x7a4a28), 0, 2.8, 0);
        break;
      case 'bar':
        add(new THREE.BoxGeometry(1.8, 1.1, 0.3), mat(0x2f6fb0), 0, 1.85, 0);
        add(new THREE.BoxGeometry(0.12, 1.3, 0.12), mat(0x444444), -0.85, 0.65, 0);
        add(new THREE.BoxGeometry(0.12, 1.3, 0.12), mat(0x444444), 0.85, 0.65, 0);
        break;
      case 'train':
        add(new THREE.BoxGeometry(1.8, 3.0, 16), mat(0x3a6ea5), 0, 1.6, 0);
        add(new THREE.BoxGeometry(1.84, 0.5, 15.6), mat(0xf2d07a), 0, 2.2, 0);
        add(new THREE.BoxGeometry(1.86, 0.2, 16.2), mat(0x222222), 0, 0.1, 0);
        break;
      case 'truck':
        add(new THREE.BoxGeometry(1.8, 2.8, 5), mat(0xd9d2c0), 0, 1.4, -0.8);
        add(new THREE.BoxGeometry(1.8, 1.5, 1.7), mat(0xc23b2e), 0, 0.95, 2.4);
        break;
      case 'ramp': {
        const r = add(new THREE.BoxGeometry(1.8, 0.35, 3), mat(0xf0a030), 0, 0.14, 0);
        r.rotation.x = -0.16;
        break;
      }
      default:
        break;
    }
    return g;
  }

  protoFor(kind) {
    if (!this.protos[kind]) this.protos[kind] = this.buildProto(kind);
    return this.protos[kind];
  }

  syncWorld(sim, dt) {
    const live = new Set();
    for (const o of sim.obstacles) {
      live.add(o.id);
      let m = this.obs.get(o.id);
      if (!m) {
        m = this.protoFor(o.kind).clone();
        this.scene.add(m);
        this.obs.set(o.id, m);
      }
      m.position.set((o.lane - 1) * T.LANE_W, 0, o.z);
    }
    for (const [id, m] of this.obs) {
      if (!live.has(id)) {
        this.scene.remove(m);
        this.obs.delete(id);
      }
    }

    // coins and gems: instanced, rebuilt each frame from the sim list
    const now = sim.t;
    let nc = 0, ng = 0;
    const seenPow = new Set();
    for (const p of sim.pickups) {
      if (p.got || p.gone) continue;
      if (p.kind === 'coin' && nc < MAX_COINS) {
        this.dummy.position.set(p.x, 0.95 + Math.sin(now * 4 + p.id) * 0.08 + (p.y > 1.5 ? p.y - 0.9 : 0), p.z);
        this.dummy.rotation.set(0, now * 3 + p.id, 0);
        this.dummy.scale.set(1, 1, 1);
        this.dummy.updateMatrix();
        this.coins.setMatrixAt(nc++, this.dummy.matrix);
      } else if (p.kind === 'gem' && ng < MAX_GEMS) {
        this.dummy.position.set(p.x, 1.1 + Math.sin(now * 3 + p.id) * 0.1, p.z);
        this.dummy.rotation.set(0, now * 2.2, 0);
        this.dummy.updateMatrix();
        this.gems.setMatrixAt(ng++, this.dummy.matrix);
      } else if (p.kind === 'power') {
        seenPow.add(p.id);
        let m = this.powerMeshes.get(p.id);
        if (!m) {
          m = new THREE.Mesh(this.geo.orb, this.powerMats[p.pk]);
          this.scene.add(m);
          this.powerMeshes.set(p.id, m);
        }
        m.position.set(p.x, 1.2 + Math.sin(now * 3) * 0.12, p.z);
        m.rotation.y = now * 2;
      }
    }
    this.coins.count = nc;
    this.gems.count = ng;
    this.coins.instanceMatrix.needsUpdate = true;
    this.gems.instanceMatrix.needsUpdate = true;
    for (const [id, m] of this.powerMeshes) {
      if (!seenPow.has(id)) {
        this.scene.remove(m);
        this.powerMeshes.delete(id);
      }
    }

    // lane stripes scroll toward the camera
    const dist = sim.meters * 2;
    const dm = this.dummy;
    let k = 0;
    for (const x of [-1, 1]) {
      for (let i = 0; i < STRIPE_N; i++) {
        const z = ((i * STRIPE_GAP + dist) % STRIPE_LOOP) - 130;
        dm.position.set(x, 0.015, z);
        dm.rotation.set(0, 0, 0);
        dm.scale.set(1, 1, 1);
        dm.updateMatrix();
        this.stripes.setMatrixAt(k++, dm.matrix);
      }
    }
    this.stripes.instanceMatrix.needsUpdate = true;

    this.updateDecor(sim, dt);
  }

  // ---------- side decoration ----------
  buildDecor(type) {
    const mat = (c) => new THREE.MeshLambertMaterial({ color: c });
    const g = new THREE.Group();
    const add = (geo, m, x, y, z) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); g.add(me); return me; };
    switch (type) {
      case 'stall':
        add(new THREE.BoxGeometry(2.2, 1.8, 2.0), mat(0xd9a66b), 0, 0.9, 0);
        add(new THREE.BoxGeometry(2.5, 0.16, 2.4), mat(0xc23b2e), 0, 1.95, 0);
        break;
      case 'dome':
        add(new THREE.SphereGeometry(1.6, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xe9d9b0), 0, 0, 0);
        break;
      case 'lamp':
        add(new THREE.CylinderGeometry(0.08, 0.1, 4, 6), mat(0x555555), 0, 2, 0);
        add(new THREE.SphereGeometry(0.3, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe08a }), 0, 4.1, 0);
        break;
      case 'palm':
        add(new THREE.CylinderGeometry(0.16, 0.24, 3.6, 6), mat(0x8a5a33), 0, 1.8, 0);
        add(new THREE.SphereGeometry(1.2, 10, 6), mat(0x3f9a58), 0, 3.8, 0).scale.set(1, 0.45, 1);
        break;
      case 'water':
        add(new THREE.BoxGeometry(3.2, 0.06, 10), new THREE.MeshLambertMaterial({ color: 0x3aa6d6 }), 0, 0.03, 0);
        break;
      case 'pillar':
        add(new THREE.CylinderGeometry(0.6, 0.7, 4.5, 10), mat(0xd8c09a), 0, 2.25, 0);
        break;
      case 'ziggurat':
        add(new THREE.BoxGeometry(3.2, 1.2, 3.2), mat(0xb0885c), 0, 0.6, 0);
        add(new THREE.BoxGeometry(2.4, 1.0, 2.4), mat(0xc49a6a), 0, 1.7, 0);
        add(new THREE.BoxGeometry(1.6, 0.8, 1.6), mat(0xd6aa78), 0, 2.6, 0);
        break;
      case 'dune':
        add(new THREE.SphereGeometry(3, 12, 8), mat(0xa9793f), 0, 0, 0).scale.set(1, 0.3, 1);
        break;
      case 'arch': // market gateway with a red banner
        add(new THREE.BoxGeometry(0.7, 3.4, 0.7), mat(0xc7955f), -1.4, 1.7, 0);
        add(new THREE.BoxGeometry(0.7, 3.4, 0.7), mat(0xc7955f), 1.4, 1.7, 0);
        add(new THREE.BoxGeometry(3.5, 0.6, 0.7), mat(0xd9a66b), 0, 3.5, 0);
        add(new THREE.BoxGeometry(1.2, 0.8, 0.05), mat(0xc23b2e), 0, 2.6, 0.4);
        for (const x of [-1.0, 1.0]) add(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd34d }), x, 3.0, 0.45); // hanging lanterns
        break;
      case 'dhow': // river boat with a sail
        add(new THREE.BoxGeometry(2.6, 0.6, 1.2), mat(0x8a5a33), 0, 0.3, 0);
        add(new THREE.CylinderGeometry(0.05, 0.05, 3.4, 5), mat(0x5a3a22), 0, 2.0, 0);
        add(new THREE.BoxGeometry(0.05, 2.4, 1.6), mat(0xf2efe6), 0, 2.2, 0.5);
        break;
      case 'gate': // Babylon-style gate: blue glazed towers, gold trim, dark doorway
        add(new THREE.BoxGeometry(1.4, 4.6, 1.4), mat(0x2f6fb0), -2.2, 2.3, 0);
        add(new THREE.BoxGeometry(1.4, 4.6, 1.4), mat(0x2f6fb0), 2.2, 2.3, 0);
        add(new THREE.BoxGeometry(5.8, 0.8, 1.4), mat(0xd8a93a), 0, 4.6, 0);
        add(new THREE.BoxGeometry(5.8, 0.15, 1.5), mat(0xd8a93a), 0, 3.0, 0);
        add(new THREE.BoxGeometry(1.8, 2.4, 0.3), mat(0x1f4f8a), 0, 1.2, 0.5);
        break;
      case 'lion': // stone lion with a mane on a plinth
        add(new THREE.BoxGeometry(1.4, 0.6, 1.4), mat(0xb8a080), 0, 0.3, 0);
        add(new THREE.BoxGeometry(1.8, 1.0, 0.9), mat(0xd8c09a), 0, 1.1, 0);
        add(new THREE.SphereGeometry(0.62, 10, 8), mat(0xa9793f), 0.75, 1.75, 0);
        add(new THREE.SphereGeometry(0.44, 10, 8), mat(0xd8c09a), 0.85, 1.7, 0);
        add(new THREE.BoxGeometry(0.9, 0.16, 0.16), mat(0xa9793f), -0.9, 1.5, 0).rotation.z = 0.4;
        break;
      case 'minaret': // mosque minaret with a gold top
        add(new THREE.CylinderGeometry(0.45, 0.6, 6.0, 10), mat(0xf2e6c8), 0, 3.0, 0);
        add(new THREE.CylinderGeometry(0.62, 0.62, 0.22, 10), mat(0xd9c59a), 0, 4.9, 0);
        add(new THREE.ConeGeometry(0.46, 1.1, 10), mat(0xc9a24a), 0, 6.55, 0);
        break;
      case 'boat': // reed boat (mashoof) with a poler
        add(new THREE.BoxGeometry(2.4, 0.35, 0.9), mat(0x9a7040), 0, 0.2, 0);
        add(new THREE.BoxGeometry(2.6, 0.1, 1.0), mat(0x6b4a2a), 0, 0.4, 0);
        add(new THREE.CylinderGeometry(0.035, 0.035, 2.6, 5), mat(0x5a3a22), 0.6, 1.4, 0.2).rotation.z = 0.35;
        break;
      case 'reed': // reed clump
        for (let i = 0; i < 5; i++) add(new THREE.CylinderGeometry(0.05, 0.08, 3.2 + (i % 2) * 0.6, 5), mat(0x9bb35a), (i - 2) * 0.3, 1.6, (i % 3) * 0.2);
        break;
      case 'mudhif': // reed guest house with a curved roof
        add(new THREE.CylinderGeometry(1.6, 1.6, 4.0, 10, 1, true, 0, Math.PI), mat(0xb9a060), 0, 2.0, 0).rotation.z = Math.PI / 2;
        add(new THREE.BoxGeometry(3.2, 0.2, 0.2), mat(0x6b4a2a), 0, 0.1, 0);
        break;
      case 'buffalo': // water buffalo, dark body and horns
        add(new THREE.BoxGeometry(1.8, 1.1, 2.6), mat(0x2a2a2a), 0, 0.8, 0);
        add(new THREE.BoxGeometry(0.8, 0.7, 0.8), mat(0x2a2a2a), 0, 1.2, 1.5);
        add(new THREE.BoxGeometry(1.2, 0.12, 0.12), mat(0xd8c9a0), 0, 1.6, 1.5);
        break;
      case 'star': // desert lantern on a pole
        add(new THREE.CylinderGeometry(0.06, 0.08, 4.0, 6), mat(0x555555), 0, 2.0, 0);
        add(new THREE.OctahedronGeometry(0.45, 0), new THREE.MeshBasicMaterial({ color: 0xffe08a }), 0, 4.3, 0);
        break;
      default:
        break;
    }
    return g;
  }

  updateDecor(sim, dt) {
    const { w } = sim.worldInfo();
    const W = WORLDS[w];
    this.decorAcc += sim.speed * dt;
    if (this.decorAcc >= DECOR_GAP) {
      this.decorAcc = 0;
      const type = W.decor[Math.floor(Math.random() * W.decor.length)];
      if (!this.decorProtos[type]) this.decorProtos[type] = this.buildDecor(type);
      const obj = this.decorProtos[type].clone();
      const side = Math.random() < 0.5 ? -1 : 1;
      obj.position.set(side * (5.6 + Math.random() * 2.6), 0, -150);
      this.scene.add(obj);
      this.decor.push(obj);
    }
    const step = sim.speed * dt;
    for (let i = this.decor.length - 1; i >= 0; i--) {
      const o = this.decor[i];
      o.position.z += step;
      if (o.position.z > 16) {
        this.scene.remove(o);
        this.decor.splice(i, 1);
      }
    }
  }

  // Blend sky, ground, fog and light toward the current world and day or night.
  applyWorld(sim, dt) {
    const { w, night } = sim.worldInfo();
    this.stars.visible = !!night;
    const key = w + (night ? 'n' : 'd');
    if (!this.palCache[key]) {
      const p = night ? WORLDS[w].night : WORLDS[w].day;
      this.palCache[key] = {
        sky: col(p.sky), ground: col(p.ground), stripe: col(p.stripe), side: col(p.side),
        hemi: col(p.hemi), hemiG: col(p.hemiG), sun: col(p.sun), hemiI: p.hemiI, sunI: p.sunI,
      };
    }
    const c = this.palCache[key];
    const k = Math.min(1, dt * 1.2);
    this.scene.background.lerp(c.sky, k);
    this.fog.color.lerp(c.sky, k);
    this.matGround.color.lerp(c.ground, k);
    this.matStripe.color.lerp(c.stripe, k);
    this.matSide.color.lerp(c.side, k);
    this.hemi.color.lerp(c.hemi, k);
    this.hemi.groundColor.lerp(c.hemiG, k);
    this.hemi.intensity += (c.hemiI - this.hemi.intensity) * k;
    this.sun.color.lerp(c.sun, k);
    this.sun.intensity += (c.sunI - this.sun.intensity) * k;
  }

  // ---------- particles ----------
  burst(x, y, z, color, n, up = 1, spread = 4) {
    for (let i = 0; i < n; i++) {
      const p = this.parts.find((q) => q.life <= 0);
      if (!p) return;
      p.m.material.color.set(color);
      p.m.material.opacity = 1;
      p.m.position.set(x, y, z);
      p.m.scale.setScalar(0.6 + Math.random() * 0.8);
      p.v.set((Math.random() - 0.5) * spread, (0.4 + Math.random()) * up * 4, (Math.random() - 0.5) * spread);
      p.max = p.life = 0.5 + Math.random() * 0.4;
      p.g = 20;
      p.m.visible = true;
    }
  }

  trailPuff(x, y, z) {
    const cfg = this.trailCfg;
    if (!cfg) return;
    const p = this.parts.find((q) => q.life <= 0);
    if (!p) return;
    p.m.material.color.set(cfg.color);
    p.m.material.opacity = 0.8;
    p.m.position.set(x + (Math.random() - 0.5) * 0.3, y + 0.3, z);
    p.m.scale.setScalar(cfg.size * 6 + 0.2);
    p.v.set((Math.random() - 0.5) * 0.6, cfg.up * (0.4 + Math.random() * 0.6), 1.8);
    p.max = p.life = 0.7;
    p.g = 0.5;
    p.m.visible = true;
  }

  handleEvents(events, sim) {
    const px = sim.px, py = sim.y + 0.9, pz = 0;
    for (const e of events) {
      switch (e.type) {
        case 'coin': this.burst(px, py + 0.6, pz, 0xffd34d, 3, 0.6, 2); break;
        case 'gem': this.burst(px, py + 0.6, pz, 0xb8641f, 8, 1, 3); break;
        case 'power': this.burst(px, py + 0.6, pz, POWER[e.pk].color, 14, 1.2, 4); break;
        case 'jump': this.burst(px, sim.y, pz, 0xe8d6b0, 6, 0.4, 2.5); break;
        case 'land': this.burst(px, sim.y, pz, 0xe8d6b0, e.big ? 12 : 6, 0.4, 3); this.trauma = Math.max(this.trauma, e.big ? 0.35 : 0.12); break;
        case 'launch': this.burst(px, sim.y, pz, 0xf0a030, 10, 1.2, 3); break;
        case 'hit': this.burst(px, py, pz, 0xd8c09a, 16, 1, 5); this.trauma = Math.max(this.trauma, 0.6); break;
        case 'caught': this.burst(px, py, pz, 0xff4d6d, 20, 1.4, 6); this.trauma = 1; break;
        case 'shieldbreak': this.burst(px, py, pz, POWER.shield.color, 20, 1.2, 5); this.trauma = Math.max(this.trauma, 0.4); break;
        case 'revive': this.burst(px, py, pz, 0xffd34d, 24, 1.5, 6); break;
        default: break;
      }
    }
  }

  // ---------- per frame ----------
  frame(sim, dt, now, events) {
    this.handleEvents(events, sim);
    this.applyWorld(sim, dt);
    this.syncWorld(sim, dt);
    this.animatePlayer(sim, dt, now);

    // particles
    for (const p of this.parts) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) { p.m.visible = false; continue; }
      p.v.y -= p.g * dt;
      p.m.position.addScaledVector(p.v, dt);
      p.m.position.z += sim.speed * dt; // particles scroll with the track
      p.m.material.opacity = Math.max(0, p.life / p.max);
    }

    // trail puffs at the feet
    if (this.trailCfg && sim.status === 'running') {
      this.trailAcc += dt;
      if (this.trailAcc > 0.04) {
        this.trailAcc = 0;
        this.trailPuff(sim.px, sim.y, 0.6);
      }
    }

    // shield bubble
    this.shield.visible = sim.timers.shield > 0 && sim.status === 'running';
    if (this.shield.visible) {
      this.shield.position.set(sim.px, sim.y + 0.9, 0);
      this.shield.material.opacity = 0.16 + 0.08 * Math.sin(now * 12);
    }

    // camera follows the runner, with a little shake
    this.trauma = Math.max(0, this.trauma - dt * 1.6);
    const sh = this.trauma * this.trauma;
    const jx = (Math.random() - 0.5) * sh * 0.8;
    const jy = (Math.random() - 0.5) * sh * 0.5;
    const tx = sim.px * 0.5 + jx, ty = 3.6 + sim.y * 0.35 + jy, tz = 7.2;
    this.camPos.x += (tx - this.camPos.x) * Math.min(1, dt * 10);
    this.camPos.y += (ty - this.camPos.y) * Math.min(1, dt * 10);
    this.camPos.z = tz;
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(sim.px * 0.35, 1.5, -10);

    this.renderer.render(this.scene, this.camera);
  }

  animatePlayer(sim, dt, now) {
    const P = this.P;
    if (!P || !this.look) return;
    const s = this.look.char.scale;
    P.group.position.set(sim.px, sim.y, 0);
    const dead = sim.status === 'dead';
    const roll = sim.rolling > 0 && sim.grounded && !dead;
    const air = !sim.grounded && !dead;
    this.runPhase += dt * sim.speed * 0.9;
    const sw = Math.sin(this.runPhase) * 0.9;
    P.rig.rotation.x = 0;
    P.rig.rotation.z = sim.stumble > 0 ? Math.sin(now * 30) * 0.25 : 0;
    P.rig.scale.set(s, s * (roll ? 0.5 : 1), s);
    if (dead) {
      P.rig.rotation.x = Math.min(1.4, P.rig.rotation.x + dt * 5);
      P.legL.rotation.x = P.legR.rotation.x = 0;
      P.armL.rotation.x = P.armR.rotation.x = 0;
    } else if (air) {
      P.legL.rotation.x = P.legR.rotation.x = -0.6;
      P.armL.rotation.x = P.armR.rotation.x = -2.6;
    } else if (roll) {
      P.legL.rotation.x = P.legR.rotation.x = 1.3;
      P.armL.rotation.x = P.armR.rotation.x = 0.4;
    } else {
      P.legL.rotation.x = sw;
      P.legR.rotation.x = -sw;
      P.armL.rotation.x = -sw * 0.9;
      P.armR.rotation.x = sw * 0.9;
    }
    if (P.boardMesh) P.boardMesh.visible = !(sim.status === 'dead');
  }

  resetWorld() {
    for (const m of this.obs.values()) this.scene.remove(m);
    this.obs.clear();
    for (const m of this.powerMeshes.values()) this.scene.remove(m);
    this.powerMeshes.clear();
    for (const o of this.decor) this.scene.remove(o);
    this.decor.length = 0;
    this.decorAcc = 0;
    for (const p of this.parts) { p.life = 0; p.m.visible = false; }
    this.camPos.set(0, 4, 7);
    this.trauma = 0;
    this.runPhase = 0;
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
