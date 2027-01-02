// KAPUAS MIDNIGHT CURLING — every tuning number, name and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.
//
// The setting: a sheet of river ice floated on a wooden pontoon beside the ferry
// dock on the Kapuas River, Kalimantan, at midnight. Night-market lanterns light
// the sheet, long boats are frozen in along the banks, and four rival skips wait
// at four stops up the river.

export const TITLE = 'KAPUAS MIDNIGHT CURLING';
export const SUBTITLE = '8 Ends · 4 Rival Skips · 12 Shot Calls · 3 Tide Lanes · Lantern Wake';

export const FIELD = { width: 1280, height: 720 };
export const STEP = 1 / 60;

// Sheet geometry (logical pixels). Hack on the left, house on the right.
export const SHEET = { x: 56, y: 146, w: 1168, h: 400 };
export const CY = SHEET.y + SHEET.h / 2; // centre line, 360
export const HACK_X = 118;
export const HOG_X = 336;
export const TEE_X = 1028;
export const BACK_X = 1176;
export const HOUSE = { x: TEE_X, y: CY, rings: [132, 88, 45], button: 15 };
export const STONE_R = 17;

export const ENDS = 8;
export const STONES_PER_END = 6;

// Throw speeds in px/s. A draw to the button needs roughly 330; a peel is 620+.
export const THROW = { minSpeed: 150, maxSpeed: 660, chargeSeconds: 1.45, maxAim: 0.17 };
// Base ice friction as a deceleration in px/s^2, before the sheet condition.
export const BASE_FRICTION = 57;
// Curl: lateral acceleration scale; the bend grows as the stone slows, like real ice.
export const CURL_SCALE = 47;

export const TEAM_PLAYER = 0;
export const TEAM_RIVAL = 1;
export const TEAMS = [
  { name: 'KAPUAS', short: 'KAP', stone: '#e8402a', stoneDark: '#9c1f10', handle: '#ffb02e', glow: 'rgba(255,150,60,0.55)' },
  { name: 'RIVAL', short: 'RIV', stone: '#12b5a5', stoneDark: '#076a63', handle: '#bfe9ff', glow: 'rgba(60,220,200,0.5)' },
];

// The 4 rival skips, in campaign order up the river. skill 0..1 shrinks their
// aiming error; style drives which shot they call.
export const RIVALS = [
  {
    name: 'PAK DULLAH', title: 'Penjaga Dermaga · Dock Guard', style: 'guard', skill: 0.52,
    reward: 60, stop: 'Dermaga Feri',
    desc: 'Defensive. Walls the house with guards and dares you to come around.',
  },
  {
    name: 'MAK SARI', title: 'Pedagang Pasar Malam · Night-Market Trader', style: 'takeout', skill: 0.66,
    reward: 90, stop: 'Pasar Malam',
    desc: 'Aggressive. Every stone you park in the house gets smashed out.',
  },
  {
    name: 'BASRI', title: 'Nahkoda Feri · Ferry Captain', style: 'draw', skill: 0.8,
    reward: 130, stop: 'Muara Kapuas',
    desc: 'Precise. Draws to the button like docking a ferry in the dark.',
  },
  {
    name: 'DAYANG RATNA', title: 'Juara Sungai · River Champion', style: 'perfect', skill: 0.93,
    reward: 200, stop: 'Istana Sungai',
    desc: 'Near perfect. Guards, freezes, doubles — she calls the whole book.',
  },
];

// The 12 shot calls. band is the clean-release power window (fraction of the
// meter): release inside it and the stone leaves with no wobble. target names
// the spot the preview ring marks; curl is the suggested handle turn (-2..2).
export const CALLS = [
  { name: 'Draw', key: '1', target: 'button', band: [0.3, 0.52], curl: 1, desc: 'Slide into the house and stop near the button.' },
  { name: 'Guard', key: '2', target: 'guard', band: [0.18, 0.38], curl: 1, desc: 'Park a stone in front of the house as a shield.' },
  { name: 'Corner Guard', key: '3', target: 'corner', band: [0.18, 0.38], curl: -1, desc: 'Guard the side door of the house.' },
  { name: 'Takeout', key: '4', target: 'takeout', band: [0.55, 0.85], curl: 1, desc: 'Smash the rival stone closest to the button.' },
  { name: 'Double', key: '5', target: 'double', band: [0.6, 0.9], curl: -1, desc: 'One hit, two rival stones gone.' },
  { name: 'Peel', key: '6', target: 'peel', band: [0.75, 1], curl: 1, desc: 'Full weight: remove their guard and roll away.' },
  { name: 'Freeze', key: '7', target: 'freeze', band: [0.28, 0.48], curl: 1, desc: 'Stop touching their best stone, stealing shot.' },
  { name: 'Raise', key: '8', target: 'raise', band: [0.4, 0.65], curl: -1, desc: 'Tap your own guard up into the house.' },
  { name: 'Tick', key: '9', target: 'tick', band: [0.35, 0.6], curl: 1, desc: 'Clip their guard sideways, keep yours in play.' },
  { name: 'Come-Around', key: '0', target: 'around', band: [0.3, 0.52], curl: 2, desc: 'Curl around the guard and hide behind it.' },
  { name: 'Blank', key: '-', target: 'blank', band: [0.55, 0.8], curl: 0, desc: 'Clear the house, keep the hammer for next end.' },
  { name: 'Hammer Draw', key: '=', target: 'button', band: [0.32, 0.5], curl: -1, desc: 'Last stone: draw to the button for the point.' },
];

// The 6 brush upgrades, bought with victory points between matches.
export const UPGRADES = [
  { id: 'wide', name: 'Wide Kapuas Brush', price: 60, desc: 'Sweep cuts friction harder.' },
  { id: 'stamina', name: 'Dockworker Stamina', price: 60, desc: 'Stamina drains half as fast.' },
  { id: 'grip', name: 'Curl Grip Handle', price: 90, desc: 'Handle turn: curl up to 3.' },
  { id: 'preview', name: 'Lantern Preview', price: 90, desc: 'Preview draws the full slide.' },
  { id: 'steady', name: 'Steady Release', price: 120, desc: 'Clean band twice as wide.' },
  { id: 'reading', name: 'River-Ice Reading', price: 120, desc: 'Preview marks the stop point.' },
];

// The 5 river-ice sheet conditions. One is dealt each end and shown in the HUD;
// friction and curl multipliers and sideways river drift change the physics.
export const ICE = [
  { name: 'KEEN', friction: 0.8, curl: 1, drift: 0, tint: '#dff2ff', desc: 'Fast, honest ice. Stones run long.' },
  { name: 'HEAVY', friction: 1.28, curl: 0.9, drift: 0, tint: '#cfe0ee', desc: 'Slow and stubborn. Throw harder.' },
  { name: 'FROSTY', friction: 1.05, curl: 1.65, drift: 0, tint: '#eaf6ff', desc: 'Hoar frost: the handle bites, big bend.' },
  { name: 'SLICK', friction: 0.9, curl: 0.42, drift: 0, tint: '#d8ecf7', desc: 'Polished by lantern heat: barely bends.' },
  { name: 'RIVER CURRENT', friction: 1, curl: 0.9, drift: 5.2, tint: '#d2e9f2', desc: 'The Kapuas pushes every stone downstream.' },
];

// 3 tide lanes under the pontoon ice: the Kapuas current bends stones
// upstream in the top lane, rests in the middle, and pushes downstream in
// the bottom lane. Arrows on the sheet show the push before you throw.
export const TIDE_LANES = [
  { name: 'UPSTREAM', drift: -3.4 },
  { name: 'SLACK WATER', drift: 0 },
  { name: 'DOWNSTREAM', drift: 3.4 },
];
export function tideDriftAt(y) {
  const third = SHEET.h / 3;
  if (y < SHEET.y + third) return TIDE_LANES[0].drift;
  if (y > SHEET.y + third * 2) return TIDE_LANES[2].drift;
  return TIDE_LANES[1].drift;
}
// Lantern Wake: sweeping polishes a glowing lane into the ice that stays for
// the rest of the end. Later stones crossing a wake lose 30% friction, so a
// swept draw opens a fast road the next stone can ride — or the rival can.
export const WAKE = { frictionCut: 0.3, radius: 26 };

export const PALETTE = {
  night: '#0a1226',
  nightDeep: '#060b18',
  river: '#0d2b33',
  riverLight: '#14505a',
  wood: '#5a3d22',
  woodDark: '#3c2814',
  woodLight: '#7a5730',
  ice: '#e8f3fa',
  iceShade: '#c9dfee',
  houseBlue: '#1d5fb8',
  houseRed: '#d63a2a',
  line: '#7fa6c4',
  lantern: '#ffb02e',
  lanternHot: '#ffe3a1',
  panel: 'rgba(8,16,34,0.88)',
  panelEdge: '#2c4a73',
  text: '#f4f8ff',
  muted: '#a9bed6',
  gold: '#ffc94d',
};

export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';
export const SAVE_KEY = 'kapuas-midnight-curling.save.v1';
