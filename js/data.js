// Static game data: tuning numbers, worlds (stages), power-ups, shop items, daily missions, achievements.

export const TUNE = {
  LANE_W: 2.0,          // distance between lane centres
  GRAVITY: 30,
  JUMP_H: 2.4,          // jump apex height: long enough to clear a barrier and still land before the next one
  JUMP_H_SNEAKER: 3.0,  // apex while super sneakers are on
  LAUNCH_H: 3.1,        // apex after riding a ramp
  JET_Y: 3.6,           // hover height with the jetpack
  STAND_H: 1.8,         // body height standing / jumping
  ROLL_H: 0.8,          // body height while rolling
  ROLL_TIME: 0.85,
  SPEED0: 11,           // starting speed (units per second)
  SPEED_MAX: 30,
  SPEED_RAMP: 0.1,      // speed gained per second of running (plus a bump per stage)
  SPAWN_Z: -130,        // rows appear here and come toward the player
  REMOVE_Z: 14,         // things past this point are removed
  GAP0: 7,              // distance between the runner and the chaser at start
  GAP_MAX: 11,
  GAP_REGEN: 0.3,       // distance regained per second when not stumbling
  CATCH_GAP: 2.5,       // a hit at or below this distance is a catch (game over)
  HIT_GAP: 2.5,         // distance lost on a stumble in the first stage (grows with each stage)
  REVIVE_COST: 40,      // coins to continue after a catch
  REVIVE_GAP: 6,
  WORLD_LEN: 600,       // metres per stage
  DIFF_METERS: 2400,    // metres at which the obstacle mix reaches its hardest
  DIFF_TIME: 240,       // seconds at which the obstacle mix reaches its hardest (whichever comes first)
};

export const POWER = {
  magnet:  { name: 'مغناطيس', sec: 8, color: 0xff4d6d },
  jet:     { name: 'طيران', sec: 6, color: 0x4dd2ff },
  double:  { name: 'نقاط x2', sec: 10, color: 0xffd34d },
  shield:  { name: 'درع', sec: 14, color: 0x7cff7c },
  sneaker: { name: 'حذاء خارق', sec: 8, color: 0xff9f1c },
};

// Stages. Each stage is one city or landscape. Night is used on every second loop; forceNight stays dark.
// theme picks the look of obstacles, decor, and the music mode (maqam) for that stage.
export const WORLDS = [
  {
    id: 'baghdad', name: 'سوق الشورجة', stage: 'مرحلة 1: سوق الشورجة', theme: 'market', maqam: 'bayati', bpm: 100,
    decor: ['arch', 'stall', 'lamp', 'stall'], forceNight: false,
    day:   { sky: 0xf2cf9e, ground: 0xd9b27c, stripe: 0xf6e6c4, side: 0xc7955f, hemi: 0xfff1d6, hemiG: 0x8a6a46, hemiI: 0.9, sun: 0xffe2b0, sunI: 0.9 },
    night: { sky: 0x2b2448, ground: 0x6b5540, stripe: 0x9a8a78, side: 0x4d3b2e, hemi: 0x7d86b8, hemiG: 0x2a2233, hemiI: 0.6, sun: 0x9aa6e0, sunI: 0.45 },
  },
  {
    id: 'basra', name: 'شط البصرة', stage: 'مرحلة 2: شط البصرة', theme: 'river', maqam: 'rast', bpm: 108,
    decor: ['palm', 'dhow', 'lamp', 'palm'], forceNight: false,
    day:   { sky: 0x9fdcf5, ground: 0xc8b07f, stripe: 0xf2ead2, side: 0x3f9a58, hemi: 0xe6f7ff, hemiG: 0x6b8a5a, hemiI: 0.95, sun: 0xfff4d6, sunI: 0.95 },
    night: { sky: 0x1d3557, ground: 0x4f5a48, stripe: 0x8a9a86, side: 0x2b5a3c, hemi: 0x6f8fc0, hemiG: 0x2a3a2a, hemiI: 0.55, sun: 0x90b0e0, sunI: 0.45 },
  },
  {
    id: 'babylon', name: 'بوابة بابل', stage: 'مرحلة 3: بوابة بابل', theme: 'babylon', maqam: 'hijaz', bpm: 116,
    decor: ['gate', 'lion', 'pillar', 'lion'], forceNight: false,
    day:   { sky: 0xf7d9a1, ground: 0xd0a06a, stripe: 0xf6e7c8, side: 0xd8c09a, hemi: 0xfff0cf, hemiG: 0x9a7550, hemiI: 0.9, sun: 0xffd9a0, sunI: 0.95 },
    night: { sky: 0x3a2d3a, ground: 0x6e5035, stripe: 0x9c8564, side: 0x7a6450, hemi: 0x9b8fb5, hemiG: 0x3a2a20, hemiI: 0.55, sun: 0xd0b08a, sunI: 0.45 },
  },
  {
    id: 'ahwar', name: 'أهوار الجنوب', stage: 'مرحلة 4: الأهوار', theme: 'marsh', maqam: 'saba', bpm: 124,
    decor: ['reed', 'mudhif', 'boat', 'buffalo'], forceNight: false,
    day:   { sky: 0xbfe3c8, ground: 0x7c8f55, stripe: 0xb9c98a, side: 0x3b6f3a, hemi: 0xeaffdf, hemiG: 0x4f6a3a, hemiI: 0.9, sun: 0xfff2c8, sunI: 0.9 },
    night: { sky: 0x1f3a3a, ground: 0x3d4c36, stripe: 0x6a7a62, side: 0x264a2a, hemi: 0x6fa08a, hemiG: 0x1f2e20, hemiI: 0.55, sun: 0x9fd0c0, sunI: 0.42 },
  },
  {
    id: 'desert', name: 'صحراء النجف', stage: 'مرحلة 5: صحراء النجف', theme: 'desert', maqam: 'bayati', bpm: 132,
    decor: ['dome', 'minaret', 'dune', 'star'], forceNight: true,
    day:   { sky: 0x2b2448, ground: 0x6b5540, stripe: 0x9a8a78, side: 0xa9793f, hemi: 0x7d86b8, hemiG: 0x2a2233, hemiI: 0.6, sun: 0x9aa6e0, sunI: 0.45 },
    night: { sky: 0x14204a, ground: 0x5e4c3c, stripe: 0x8c7d6e, side: 0x8a6434, hemi: 0x6674aa, hemiG: 0x222030, hemiI: 0.55, sun: 0x8fa0dd, sunI: 0.4 },
  },
];

// Short Iraqi-dialect words shown on screen.
export const PHRASES = {
  start: 'يلا!',
  gem: 'عاش!',
  revive: 'ماشي الحال',
  chase: 'وكف!',
};

// Each stage adds a little pressure: a hit costs more distance to the chaser.
export const HIT_GAP_BY_STAGE = [2.2, 2.5, 2.8, 3.1, 3.4];

export const CHARACTERS = [
  { id: 'samir', name: 'سمير', price: 0, skin: 0xd9a27a, hair: 0x2b1d14, scale: 1 },
  { id: 'nour', name: 'نور', price: 150, skin: 0xb9825a, hair: 0x111111, scale: 0.95 },
  { id: 'ali', name: 'علي', price: 200, skin: 0xf0c4a0, hair: 0xc9a24a, scale: 1.04 },
];

// robe: long dishdasha. head: cloth on the head (shimagh = red and white checks, aqal = black cord).
export const OUTFITS = [
  { id: 'classic', name: 'قميص أزرق', price: 0, shirt: 0x2e7bd6, pants: 0x333a4a, robe: false, head: 'none' },
  { id: 'desert', name: 'دشداشة بيضة وشماغ', price: 120, shirt: 0xf2efe6, pants: 0xf2efe6, robe: true, head: 'shimagh' },
  { id: 'football', name: 'قميص الكورة', price: 150, shirt: 0x1f5fb8, pants: 0xf4f4f4, robe: false, head: 'none', num: '10' },
  { id: 'green', name: 'دشداشة خضرا', price: 150, shirt: 0x2e9c6a, pants: 0x2e9c6a, robe: true, head: 'aqal' },
  { id: 'red', name: 'أحمر الشهامة', price: 200, shirt: 0xc23b2e, pants: 0x1c1c24, robe: false, head: 'aqal' },
];

export const BOARDS = [
  { id: 'none', name: 'بدون لوح', price: 0, color: null },
  { id: 'wood', name: 'لوح خشب', price: 200, color: 0x8b5a2b },
  { id: 'hover', name: 'هوفربورد', price: 350, color: 0x33ccff },
  { id: 'gold', name: 'لوح ذهبي', price: 600, color: 0xffc83d },
];

export const TRAILS = [
  { id: 'none', name: 'بدون أثر', price: 0, color: null, size: 0, up: 0 },
  { id: 'star', name: 'نجوم', price: 150, color: 0xffe066, size: 0.14, up: 0.5 },
  { id: 'smoke', name: 'دخان', price: 100, color: 0xcfcfcf, size: 0.24, up: 0.9 },
  { id: 'fire', name: 'نار', price: 250, color: 0xff7a2f, size: 0.17, up: 1.8 },
];

export const MISSIONS = [
  { id: 'coins', text: 'اجمع {n} دينار', targets: [60, 80, 120], metric: 'coins' },
  { id: 'gems', text: 'اجمع {n} تمرة', targets: [1, 2, 3], metric: 'gems' },
  { id: 'meters', text: 'اركض {n} متر', targets: [400, 600, 900], metric: 'meters' },
  { id: 'jumps', text: 'اقفز {n} مرة', targets: [8, 12, 18], metric: 'jumps' },
  { id: 'rolls', text: 'تدحرج {n} مرات', targets: [4, 6, 9], metric: 'rolls' },
  { id: 'powers', text: 'اجمع {n} قدرات', targets: [2, 3, 4], metric: 'powers' },
  { id: 'dodges', text: 'تجاوز {n} عوائق', targets: [8, 12, 18], metric: 'dodges' },
  { id: 'runs', text: 'العب {n} جولات', targets: [2, 3], metric: 'runs' },
];

// Lifetime achievements. total: the save-data counter that must reach target.
export const ACHIEVEMENTS = [
  { id: 'a_coins', text: 'اجمع 500 دينار بالمجموع', total: 'coins', target: 500, reward: 50 },
  { id: 'a_meters', text: 'اركض 5000 متر بالمجموع', total: 'meters', target: 5000, reward: 80 },
  { id: 'a_dodges', text: 'تجاوز 300 عائق', total: 'dodges', target: 300, reward: 80 },
  { id: 'a_dates', text: 'اجمع 50 تمرة', total: 'gems', target: 50, reward: 100 },
  { id: 'a_runs', text: 'العب 10 جولات', total: 'runs', target: 10, reward: 60 },
  { id: 'a_stage3', text: 'وصل لمرحلة بابل (المرحلة 3)', total: 'stage', target: 3, reward: 120 },
  { id: 'a_stage5', text: 'وصل لآخر مرحلة (المرحلة 5)', total: 'stage', target: 5, reward: 200 },
];

export const MISSION_REWARD = 50;
export const ALL_MISSIONS_BONUS = 150;
