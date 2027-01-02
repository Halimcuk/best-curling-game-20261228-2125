// Rendering: a lantern-lit pontoon sheet on the Kapuas at midnight, drawn
// entirely with canvas shapes — night-market roofs, string lanterns, long
// boats frozen along the banks, pebbled river ice, granite stones with team
// handles, brush trails, sweepers, and a HUD that always shows end, hammer
// and score. Static scenery is pre-rendered once; the rest is per frame.

import {
  BACK_X, CALLS, CY, ENDS, FIELD, FONT, HACK_X, HOG_X, HOUSE, PALETTE,
  RIVALS, SHEET, STONE_R, SUBTITLE, TEAM_PLAYER, TEAMS, TITLE, UPGRADES,
} from './config.js';
import { LAUNCH } from './ai.js';
import { hasUpgrade } from './campaign.js';
import { createRandom } from './random.js';
import { SCREEN_CALLS, SCREEN_END_SCORE, SCREEN_PLAY, SCREEN_RESULT, SCREEN_TITLE } from './world.js';

const W = FIELD.width;
const H = FIELD.height;

// ---------------------------------------------------------------- buttons
// One layout function shared by drawing and click hit-testing.

export function layoutButtons(world) {
  const buttons = [];
  const m = world.match;
  if (world.paused) {
    buttons.push(
      { id: 'resume', x: 490, y: 300, w: 300, h: 52, label: 'RESUME' },
      { id: 'restart', x: 490, y: 366, w: 300, h: 52, label: 'RESTART MATCH' },
      { id: 'title', x: 490, y: 432, w: 300, h: 52, label: 'CAMPAIGN MAP' },
    );
    return buttons;
  }
  if (world.screen === SCREEN_TITLE) {
    RIVALS.forEach((rival, i) => {
      buttons.push({
        id: 'rival', arg: i, x: 56 + i * 298, y: 392, w: 282, h: 168,
        label: rival.name, disabled: i >= world.campaign.unlocked,
      });
    });
    buttons.push(
      { id: 'play', x: 440, y: 578, w: 400, h: 56, label: `PLAY vs ${RIVALS[world.selectedRival].name}` },
      { id: 'calls', x: 856, y: 578, w: 368, h: 56, label: '12 SHOT CALLS · 6 UPGRADES' },
      { id: 'mute', x: 56, y: 578, w: 368, h: 56, label: world.campaign.muted ? 'SOUND: OFF (M)' : 'SOUND: ON (M)' },
    );
  } else if (world.screen === SCREEN_PLAY && m) {
    CALLS.forEach((call, i) => {
      const col = i % 6;
      const row = Math.floor(i / 6);
      buttons.push({
        id: 'call', arg: i, x: 318 + col * 128, y: 604 + row * 44, w: 122, h: 38,
        label: `${call.key} ${call.name}`,
      });
    });
    buttons.push(
      { id: 'calls', x: 1092, y: 604, w: 132, h: 38, label: 'CALLS (TAB)' },
      { id: 'pause', x: 1092, y: 648, w: 62, h: 38, label: 'II' },
      { id: 'mute', x: 1162, y: 648, w: 62, h: 38, label: world.campaign.muted ? 'MUTE' : 'SOUND' },
    );
  } else if (world.screen === SCREEN_CALLS) {
    UPGRADES.forEach((upgrade, i) => {
      buttons.push({
        id: 'buy', arg: upgrade.id, x: 1052, y: 168 + i * 74, w: 118, h: 44,
        label: hasUpgrade(world.campaign, upgrade.id) ? 'OWNED' : `${upgrade.price} PTS`,
        disabled: hasUpgrade(world.campaign, upgrade.id) || world.campaign.points < upgrade.price,
      });
    });
    CALLS.forEach((call, i) => {
      const col = Math.floor(i / 6);
      const row = i % 6;
      buttons.push({
        id: 'call', arg: i, x: 84 + col * 318, y: 168 + row * 74, w: 304, h: 64,
        label: call.name,
      });
    });
    buttons.push({ id: 'back', x: 490, y: 640, w: 300, h: 50, label: 'BACK' });
  } else if (world.screen === SCREEN_END_SCORE && m) {
    const last = m.end >= ENDS && m.score[0] !== m.score[1];
    buttons.push({
      id: 'continue', x: 76, y: 540, w: 320, h: 56,
      label: last ? 'SEE RESULT' : m.end >= ENDS ? 'EXTRA END' : `END ${m.end + 1}`,
    });
  } else if (world.screen === SCREEN_RESULT && m) {
    if (m.result?.won && m.rivalIdx + 1 < RIVALS.length) {
      buttons.push({ id: 'next', x: 340, y: 520, w: 600, h: 56, label: `NEXT RIVAL: ${RIVALS[m.rivalIdx + 1].name}` });
    }
    buttons.push(
      { id: 'rematch', x: 340, y: 590, w: 288, h: 52, label: 'REMATCH' },
      { id: 'calls', x: 652, y: 590, w: 288, h: 52, label: 'UPGRADES' },
      { id: 'title', x: 496, y: 654, w: 288, h: 44, label: 'CAMPAIGN MAP' },
    );
  }
  return buttons;
}

// ---------------------------------------------------------------- helpers

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function text(ctx, str, x, y, size, color, align = 'left', weight = 700) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function shadowText(ctx, str, x, y, size, color, align = 'left', weight = 800) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(2,6,16,0.75)';
  ctx.fillText(str, x + 2, y + 2);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function panel(ctx, x, y, w, h, fill = PALETTE.panel) {
  rr(ctx, x, y, w, h, 14);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawButton(ctx, button, hover, active) {
  const { x, y, w, h } = button;
  rr(ctx, x, y, w, h, 10);
  if (button.disabled) ctx.fillStyle = 'rgba(30,42,64,0.85)';
  else if (active) ctx.fillStyle = '#b45a12';
  else if (hover) ctx.fillStyle = '#274b7a';
  else ctx.fillStyle = 'rgba(18,34,60,0.92)';
  ctx.fill();
  ctx.strokeStyle = active ? PALETTE.gold : PALETTE.panelEdge;
  ctx.lineWidth = active ? 3 : 2;
  ctx.stroke();
  const size = Math.min(button.label.length > 26 ? 17 : button.label.length > 16 ? 19 : 21,
    (w - 16) / (button.label.length * 0.6));
  text(ctx, button.label, x + w / 2, y + h / 2 + 1, size,
    button.disabled ? PALETTE.muted : PALETTE.text, 'center', 800);
}

// ---------------------------------------------------------------- scenery

let scenery = null;

function buildScenery() {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rand = createRandom(20261228);

  // Night sky and river.
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#0a1730');
  sky.addColorStop(0.45, '#0d2438');
  sky.addColorStop(1, '#08222b');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  // Moon.
  const moon = ctx.createRadialGradient(1168, 44, 4, 1168, 44, 90);
  moon.addColorStop(0, 'rgba(240,246,255,0.95)');
  moon.addColorStop(0.25, 'rgba(200,220,255,0.35)');
  moon.addColorStop(1, 'rgba(200,220,255,0)');
  ctx.fillStyle = moon;
  ctx.fillRect(1060, 0, 220, 150);
  ctx.fillStyle = '#eef3ff';
  ctx.beginPath(); ctx.arc(1168, 44, 21, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(170,190,220,0.5)';
  ctx.beginPath(); ctx.arc(1160, 38, 5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(1176, 52, 4, 0, Math.PI * 2); ctx.fill();
  // Stars.
  ctx.fillStyle = 'rgba(220,235,255,0.8)';
  for (let i = 0; i < 130; i++) {
    const x = rand() * W;
    const y = rand() * 150;
    ctx.globalAlpha = 0.25 + rand() * 0.75;
    ctx.fillRect(x, y, rand() < 0.12 ? 2.4 : 1.4, 1.4);
  }
  ctx.globalAlpha = 1;

  // Night-market roofs along the top bank.
  for (let i = 0; i < 9; i++) {
    const x = -30 + i * 152 + rand() * 22;
    const w = 128 + rand() * 46;
    const roofY = 96 + rand() * 16;
    ctx.fillStyle = i % 2 ? '#14213d' : '#182a4a';
    ctx.fillRect(x, roofY + 22, w, 44);
    ctx.fillStyle = i % 3 === 0 ? '#3a2340' : '#22345c';
    ctx.beginPath();
    ctx.moveTo(x - 12, roofY + 26);
    ctx.lineTo(x + w / 2, roofY - 16);
    ctx.lineTo(x + w + 12, roofY + 26);
    ctx.closePath(); ctx.fill();
    // Warm stall windows.
    for (let k = 0; k < 3; k++) {
      ctx.fillStyle = `rgba(255,${165 + Math.floor(rand() * 50)},70,${0.75 + rand() * 0.25})`;
      ctx.fillRect(x + 14 + k * (w / 3), roofY + 34, 20, 15);
    }
  }

  // Wooden pontoon under the sheet.
  const px = SHEET.x - 20;
  const py = SHEET.y - 20;
  const pw = SHEET.w + 40;
  const ph = SHEET.h + 40;
  ctx.fillStyle = PALETTE.woodDark;
  rr(ctx, px - 6, py - 6, pw + 12, ph + 12, 18); ctx.fill();
  for (let x = px; x < px + pw; x += 46) {
    ctx.fillStyle = (Math.floor(x / 46) % 2) ? PALETTE.wood : PALETTE.woodLight;
    ctx.fillRect(x, py, 44, ph);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  for (let x = px; x < px + pw; x += 46) ctx.fillRect(x + 43, py, 2, ph);
  // Pontoon posts and rope.
  for (let x = px + 16; x < px + pw; x += 128) {
    for (const y of [py + 4, py + ph - 4]) {
      ctx.fillStyle = '#2c1c0e';
      ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#4a3018';
      ctx.beginPath(); ctx.arc(x - 2, y - 2, 5, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Long boats frozen along the bottom bank.
  for (let i = 0; i < 4; i++) {
    const x = 30 + i * 330 + rand() * 40;
    const y = 570 + rand() * 5;
    ctx.fillStyle = '#0c1a2e';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 130, y + 26, x + 270, y - 4);
    ctx.lineTo(x + 244, y + 12);
    ctx.quadraticCurveTo(x + 130, y + 34, x + 26, y + 14);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#16283f';
    ctx.fillRect(x + 96, y - 16, 74, 18); // cabin
    ctx.beginPath();
    ctx.moveTo(x + 88, y - 16); ctx.lineTo(x + 133, y - 34); ctx.lineTo(x + 178, y - 16);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,180,80,0.9)';
    ctx.fillRect(x + 124, y - 11, 15, 10); // cabin lantern window
    ctx.strokeStyle = '#0c1a2e';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x + 216, y + 2); ctx.lineTo(x + 216, y - 30); ctx.stroke();
  }

  // The ice sheet.
  const iceGrad = ctx.createLinearGradient(SHEET.x, SHEET.y, SHEET.x + SHEET.w, SHEET.y + SHEET.h);
  iceGrad.addColorStop(0, '#eef6fc');
  iceGrad.addColorStop(0.5, '#dceef8');
  iceGrad.addColorStop(1, '#cfe4f3');
  rr(ctx, SHEET.x, SHEET.y, SHEET.w, SHEET.h, 12);
  ctx.fillStyle = iceGrad;
  ctx.fill();
  ctx.save();
  rr(ctx, SHEET.x, SHEET.y, SHEET.w, SHEET.h, 12);
  ctx.clip();
  // Pebble texture: thousands of frozen droplets catching lantern light.
  for (let i = 0; i < 5200; i++) {
    const x = SHEET.x + rand() * SHEET.w;
    const y = SHEET.y + rand() * SHEET.h;
    ctx.fillStyle = rand() < 0.5 ? 'rgba(255,255,255,0.5)' : 'rgba(150,185,215,0.4)';
    ctx.beginPath(); ctx.arc(x, y, 0.8 + rand() * 1.5, 0, Math.PI * 2); ctx.fill();
  }
  // Skate scratches and old slide tracks.
  ctx.strokeStyle = 'rgba(170,200,225,0.35)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 46; i++) {
    const x = SHEET.x + rand() * SHEET.w * 0.9;
    const y = SHEET.y + 30 + rand() * (SHEET.h - 60);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 60 + rand() * 120, y + (rand() - 0.5) * 26, x + 150 + rand() * 220, y + (rand() - 0.5) * 40);
    ctx.stroke();
  }
  // Lantern sheen pools on the ice.
  for (let i = 0; i < 7; i++) {
    const x = 140 + i * 165;
    for (const y of [SHEET.y + 26, SHEET.y + SHEET.h - 26]) {
      const glow = ctx.createRadialGradient(x, y, 4, x, y, 96);
      glow.addColorStop(0, 'rgba(255,176,46,0.20)');
      glow.addColorStop(1, 'rgba(255,176,46,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(x - 96, y - 96, 192, 192);
    }
  }

  // House rings: blue, white, red, button.
  const ringColors = [PALETTE.houseBlue, '#f4f9ff', PALETTE.houseRed];
  HOUSE.rings.forEach((r, i) => {
    ctx.fillStyle = ringColors[i];
    ctx.beginPath(); ctx.arc(HOUSE.x, HOUSE.y, r, 0, Math.PI * 2); ctx.fill();
  });
  ctx.fillStyle = '#f4f9ff';
  ctx.beginPath(); ctx.arc(HOUSE.x, HOUSE.y, HOUSE.button, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = PALETTE.houseRed;
  ctx.beginPath(); ctx.arc(HOUSE.x, HOUSE.y, 5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(90,130,170,0.55)';
  ctx.lineWidth = 2;
  for (const r of HOUSE.rings) {
    ctx.beginPath(); ctx.arc(HOUSE.x, HOUSE.y, r, 0, Math.PI * 2); ctx.stroke();
  }

  // Lines: centre, hog, tee, back.
  ctx.strokeStyle = 'rgba(90,130,170,0.6)';
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 9]);
  ctx.beginPath(); ctx.moveTo(SHEET.x + 8, CY); ctx.lineTo(SHEET.x + SHEET.w - 8, CY); ctx.stroke();
  ctx.setLineDash([]);
  const line = (x, color, width) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath(); ctx.moveTo(x, SHEET.y + 6); ctx.lineTo(x, SHEET.y + SHEET.h - 6); ctx.stroke();
  };
  line(HOG_X, 'rgba(214,58,42,0.75)', 4);
  line(HOUSE.x, 'rgba(29,95,184,0.7)', 3);
  line(BACK_X, 'rgba(214,58,42,0.75)', 4);
  // Hack: two footholds at the delivery end.
  ctx.fillStyle = '#33506e';
  rr(ctx, HACK_X - 26, CY - 30, 34, 13, 5); ctx.fill();
  rr(ctx, HACK_X - 26, CY + 17, 34, 13, 5); ctx.fill();
  text(ctx, 'HACK', HACK_X - 9, CY - 52, 13, 'rgba(51,80,110,0.85)', 'center', 800);
  text(ctx, 'HOG LINE', HOG_X, SHEET.y + 40, 14, 'rgba(160,40,28,0.9)', 'center', 800);
  text(ctx, 'TEE LINE', HOUSE.x, SHEET.y + 40, 14, 'rgba(29,80,150,0.9)', 'center', 800);
  text(ctx, 'BACK LINE', BACK_X, SHEET.y + 40, 14, 'rgba(160,40,28,0.9)', 'center', 800);
  text(ctx, 'THE HOUSE', HOUSE.x, HOUSE.y + HOUSE.rings[0] + 24, 15, 'rgba(51,80,110,0.9)', 'center', 800);
  ctx.restore();
  rr(ctx, SHEET.x, SHEET.y, SHEET.w, SHEET.h, 12);
  ctx.strokeStyle = 'rgba(120,165,205,0.8)';
  ctx.lineWidth = 3;
  ctx.stroke();

  return canvas;
}

function drawLanterns(ctx, time) {
  // Two sagging strings of paper lanterns over the sheet.
  for (const [y0, sag, count, phase] of [[86, 34, 11, 0], [122, 26, 9, 2.1]]) {
    ctx.strokeStyle = 'rgba(10,16,30,0.85)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-10, y0);
    ctx.quadraticCurveTo(W / 2, y0 + sag * 2, W + 10, y0);
    ctx.stroke();
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count;
      const x = -10 + (W + 20) * t;
      const y = y0 + sag * 2 * 2 * t * (1 - t) + 14;
      const flicker = 0.86 + 0.14 * Math.sin(time * 3.1 + phase + i * 1.7);
      const glow = ctx.createRadialGradient(x, y, 2, x, y, 44);
      glow.addColorStop(0, `rgba(255,190,80,${0.5 * flicker})`);
      glow.addColorStop(1, 'rgba(255,150,40,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(x - 44, y - 44, 88, 88);
      const body = ctx.createRadialGradient(x - 3, y - 4, 2, x, y, 13);
      body.addColorStop(0, PALETTE.lanternHot);
      body.addColorStop(0.65, PALETTE.lantern);
      body.addColorStop(1, '#c96a12');
      ctx.fillStyle = body;
      ctx.beginPath(); ctx.ellipse(x, y, 11, 13, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(140,70,10,0.65)';
      ctx.lineWidth = 1.2;
      for (const dx of [-6, 0, 6]) {
        ctx.beginPath(); ctx.ellipse(x, y, Math.abs(dx) + 2, 13, 0, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.fillStyle = '#7a3c08';
      ctx.fillRect(x - 5, y - 16, 10, 4);
      ctx.fillRect(x - 5, y + 12, 10, 4);
      ctx.strokeStyle = 'rgba(200,60,40,0.9)';
      ctx.beginPath(); ctx.moveTo(x, y + 16); ctx.lineTo(x, y + 26); ctx.stroke();
    }
  }
}

// ---------------------------------------------------------------- stones

function drawStone(ctx, stone, highlight) {
  const team = TEAMS[stone.team];
  ctx.save();
  ctx.globalAlpha = stone.fade;
  // Shadow and lantern glow.
  ctx.fillStyle = 'rgba(30,55,85,0.35)';
  ctx.beginPath(); ctx.ellipse(stone.x + 4, stone.y + 7, STONE_R + 2, STONE_R * 0.72, 0, 0, Math.PI * 2); ctx.fill();
  const glow = ctx.createRadialGradient(stone.x, stone.y, 4, stone.x, stone.y, STONE_R + 13);
  glow.addColorStop(0, team.glow);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(stone.x - STONE_R - 13, stone.y - STONE_R - 13, (STONE_R + 13) * 2, (STONE_R + 13) * 2);
  // Granite body.
  const body = ctx.createRadialGradient(stone.x - 6, stone.y - 7, 3, stone.x, stone.y, STONE_R + 2);
  body.addColorStop(0, '#f2f5f8');
  body.addColorStop(0.55, '#c3ccd6');
  body.addColorStop(1, '#7e8b9a');
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.arc(stone.x, stone.y, STONE_R, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(70,85,105,0.8)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // Team band.
  ctx.strokeStyle = team.stone;
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(stone.x, stone.y, STONE_R - 4.5, 0, Math.PI * 2); ctx.stroke();
  // Handle, rotated by the stone's spin.
  ctx.translate(stone.x, stone.y);
  ctx.rotate(stone.spin);
  ctx.fillStyle = team.stoneDark;
  rr(ctx, -11, -4.5, 22, 9, 4.5); ctx.fill();
  ctx.fillStyle = team.handle;
  rr(ctx, -11, -4.5, 22, 5, 2.5); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath(); ctx.arc(0, 0, 3, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  if (highlight) {
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 3.4;
    ctx.setLineDash([7, 5]);
    ctx.beginPath(); ctx.arc(stone.x, stone.y, STONE_R + 7, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawFigure(ctx, x, y, team, brushTo, lean) {
  const colors = TEAMS[team];
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(lean);
  // Legs and coat, seen from above-side.
  ctx.fillStyle = 'rgba(20,35,60,0.35)';
  ctx.beginPath(); ctx.ellipse(3, 16, 15, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#24344f';
  rr(ctx, -9, 6, 7, 15, 3); ctx.fill();
  rr(ctx, 3, 6, 7, 15, 3); ctx.fill();
  const coat = ctx.createLinearGradient(0, -18, 0, 12);
  coat.addColorStop(0, colors.stone);
  coat.addColorStop(1, colors.stoneDark);
  ctx.fillStyle = coat;
  rr(ctx, -11, -16, 22, 27, 9); ctx.fill();
  ctx.fillStyle = '#f0c8a0';
  ctx.beginPath(); ctx.arc(0, -22, 8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#3a2a18'; // woven cap
  ctx.beginPath(); ctx.arc(0, -24, 8.4, Math.PI, Math.PI * 2); ctx.fill();
  ctx.fillRect(-10, -25, 20, 3.4);
  ctx.restore();
  if (brushTo) {
    // Arms and brush down to the ice in front of the stone.
    ctx.strokeStyle = colors.stoneDark;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x + 6, y - 6); ctx.lineTo(brushTo.x - 12, brushTo.y - 4); ctx.stroke();
    ctx.strokeStyle = '#8a5a28';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x + 8, y - 8); ctx.lineTo(brushTo.x, brushTo.y); ctx.stroke();
    ctx.strokeStyle = '#e8dcc0';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(brushTo.x - 3, brushTo.y - 13);
    ctx.lineTo(brushTo.x + 5, brushTo.y + 13);
    ctx.stroke();
    ctx.lineCap = 'butt';
  }
}

function drawTrailAndTrack(ctx, m) {
  for (const mark of m.track) {
    ctx.fillStyle = `rgba(255,255,255,${0.1 * mark.life})`;
    ctx.beginPath(); ctx.arc(mark.x, mark.y, STONE_R * 0.8, 0, Math.PI * 2); ctx.fill();
  }
  // The brush trail: a bright swept lane that fades behind the stone.
  for (const mark of m.trail) {
    const a = 0.17 * mark.life;
    ctx.fillStyle = `rgba(190,240,255,${a})`;
    ctx.beginPath();
    ctx.ellipse(mark.x, mark.y, 17, mark.width / 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(255,255,255,${a * 1.15})`;
    ctx.beginPath();
    ctx.ellipse(mark.x, mark.y, 11, mark.width / 3.4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPlayfield(ctx, world, highlightIds) {
  const m = world.match;
  if (!m) return;
  // Ice-condition tint.
  ctx.fillStyle = m.ice.tint;
  ctx.globalAlpha = 0.14;
  rr(ctx, SHEET.x, SHEET.y, SHEET.w, SHEET.h, 12); ctx.fill();
  ctx.globalAlpha = 1;
  if (m.ice.drift > 0) {
    ctx.fillStyle = 'rgba(29,95,184,0.5)';
    for (let x = 420; x < 1120; x += 140) {
      ctx.beginPath();
      ctx.moveTo(x, SHEET.y + SHEET.h - 34);
      ctx.lineTo(x + 11, SHEET.y + SHEET.h - 18);
      ctx.lineTo(x - 11, SHEET.y + SHEET.h - 18);
      ctx.closePath(); ctx.fill();
    }
    text(ctx, 'CURRENT', 770, SHEET.y + SHEET.h - 46, 13, 'rgba(29,80,150,0.85)', 'center', 800);
  }
  // 3 tide lanes: tinted bands, arrows and labels show the current push.
  const laneH = SHEET.h / 3;
  const laneStyle = [
    ['rgba(29,95,184,0.13)', '▲ UPSTREAM TIDE', -1],
    ['rgba(255,255,255,0.05)', '— SLACK WATER —', 0],
    ['rgba(214,58,42,0.10)', '▼ DOWNSTREAM TIDE', 1],
  ];
  laneStyle.forEach(([tint, label, dir], i) => {
    ctx.fillStyle = tint;
    ctx.fillRect(SHEET.x + 4, SHEET.y + i * laneH, SHEET.w - 8, laneH);
    if (dir !== 0) {
      ctx.fillStyle = 'rgba(29,80,150,0.55)';
      for (let x = 430; x < 860; x += 86) {
        const y = SHEET.y + i * laneH + laneH / 2;
        ctx.beginPath();
        ctx.moveTo(x, y + dir * 13); ctx.lineTo(x + 10, y - dir * 8); ctx.lineTo(x - 10, y - dir * 8);
        ctx.closePath(); ctx.fill();
      }
    }
    text(ctx, label, 392, SHEET.y + i * laneH + 18, 13, 'rgba(29,80,150,0.9)', 'left', 900);
  });
  ctx.strokeStyle = 'rgba(90,130,170,0.45)'; ctx.lineWidth = 1.6; ctx.setLineDash([7, 8]);
  for (const yy of [SHEET.y + laneH, SHEET.y + laneH * 2]) {
    ctx.beginPath(); ctx.moveTo(SHEET.x + 6, yy); ctx.lineTo(SHEET.x + SHEET.w - 6, yy); ctx.stroke();
  }
  ctx.setLineDash([]);
  // Lantern Wake: polished glowing lanes left by sweeping, fast all end.
  if (m.wakes && m.wakes.length > 1) {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const [width, style] of [[34, 'rgba(255,176,46,0.20)'], [20, 'rgba(255,227,161,0.45)'], [9, 'rgba(255,255,255,0.75)']]) {
      ctx.strokeStyle = style; ctx.lineWidth = width;
      ctx.beginPath();
      m.wakes.forEach((w, i) => { if (i === 0) ctx.moveTo(w.x, w.y); else ctx.lineTo(w.x, w.y); });
      ctx.stroke();
    }
    const mid = m.wakes[Math.floor(m.wakes.length / 4)];
    rr(ctx, mid.x - 62, mid.y + 26, 244, 28, 14); ctx.fillStyle = 'rgba(120,53,15,0.92)'; ctx.fill();
    text(ctx, 'LANTERN WAKE — FAST LANE', mid.x + 60, mid.y + 41, 15, '#ffe3a1', 'center', 900);
  }
  drawTrailAndTrack(ctx, m);

  // Aim preview and call target.
  if (world.screen === SCREEN_PLAY && m.phase === 'aim' && m.turn === TEAM_PLAYER) {
    const preview = world.preview();
    if (preview) {
      const pulse = 1 + 0.12 * Math.sin(world.time * 5);
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(preview.target.x, preview.target.y, 24 * pulse, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(preview.target.x, preview.target.y, 4, 0, Math.PI * 2);
      ctx.fillStyle = PALETTE.gold; ctx.fill();
      preview.path.forEach((p, i) => {
        if (i % 2) return;
        const t = i / Math.max(1, preview.path.length);
        ctx.fillStyle = `rgba(255,201,77,${0.95 - t * 0.55})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, 4.6 - t * 1.8, 0, Math.PI * 2); ctx.fill();
      });
      if (preview.showStop) {
        ctx.strokeStyle = '#ff5a3c';
        ctx.lineWidth = 3.4;
        const s = preview.stop;
        ctx.beginPath();
        ctx.moveTo(s.x - 11, s.y - 11); ctx.lineTo(s.x + 11, s.y + 11);
        ctx.moveTo(s.x + 11, s.y - 11); ctx.lineTo(s.x - 11, s.y + 11);
        ctx.stroke();
      }
    }
    // The stone waiting in the hack, handle set for the chosen curl.
    drawStone(ctx, { x: LAUNCH.x, y: CY, team: TEAM_PLAYER, spin: m.curlSel * 0.5, fade: 1 }, false);
    drawFigure(ctx, LAUNCH.x - 34, CY + 6, TEAM_PLAYER, null, 0.12);
    // Skip holding the broom target at the house.
    drawFigure(ctx, HOUSE.x + 56, CY - 118, TEAM_PLAYER, { x: HOUSE.x + 30, y: CY - 84 }, -0.1);
  }

  for (const stone of m.stones) {
    if (stone.fade > 0) drawStone(ctx, stone, highlightIds?.has(stone.id));
  }

  // Sweepers flanking a moving stone, brushes down in the trail.
  if (m.sweeping) {
    const stone = m.stones.find((s) => s.id === m.sweepStoneId);
    if (stone && stone.active) {
      const wob = Math.sin(world.time * 26) * 5;
      drawFigure(ctx, stone.x + 6, stone.y - 52, stone.team,
        { x: stone.x + STONE_R + 14, y: stone.y - 8 + wob }, 0.16);
      drawFigure(ctx, stone.x + 6, stone.y + 56, stone.team,
        { x: stone.x + STONE_R + 14, y: stone.y + 8 - wob }, 0.16);
      shadowText(ctx, 'SWEEP!', stone.x + 4, stone.y - 92, 21, PALETTE.gold, 'center', 900);
    }
  }
}

// ---------------------------------------------------------------- HUD

function stoneIcons(ctx, x, y, team, thrown, alignRight) {
  for (let i = 0; i < 6; i++) {
    const cx = alignRight ? x - i * 30 : x + i * 30;
    const used = i < thrown;
    ctx.globalAlpha = used ? 0.28 : 1;
    ctx.fillStyle = '#d7dee8';
    ctx.beginPath(); ctx.arc(cx, y, 11, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = TEAMS[team].stone;
    ctx.lineWidth = 4.4;
    ctx.beginPath(); ctx.arc(cx, y, 8.4, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = TEAMS[team].handle;
    rr(ctx, cx - 7, y - 2.6, 14, 5.2, 2.6); ctx.fill();
    ctx.globalAlpha = 1;
  }
}

function drawHud(ctx, world) {
  const m = world.match;
  if (!m) return;
  panel(ctx, 0, -16, W, 82, 'rgba(6,13,28,0.94)');
  // End and hammer, left.
  const endLabel = m.end > ENDS ? 'EXTRA END' : `END ${m.end}/${ENDS}`;
  shadowText(ctx, endLabel, 30, 26, 31, PALETTE.text, 'left', 900);
  const hammerTeam = TEAMS[m.hammer];
  rr(ctx, 30, 44, 196, 24, 12);
  ctx.fillStyle = hammerTeam.stoneDark;
  ctx.fill();
  ctx.strokeStyle = hammerTeam.handle;
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, `HAMMER: ${m.hammer === TEAM_PLAYER ? 'KAPUAS' : m.rival.name.split(' ')[0]}`, 128, 57, 15, '#fff', 'center', 900);
  // Title and rival, left-centre.
  text(ctx, TITLE, 248, 20, 16, PALETTE.gold, 'left', 900);
  text(ctx, `vs ${m.rival.name} · ${m.rival.stop}`, 248, 44, 15, PALETTE.muted, 'left', 700);
  // Big score, centre.
  shadowText(ctx, `KAPUAS ${m.score[0]} — ${m.score[1]} RIVAL`, W / 2 + 60, 30, 37, PALETTE.text, 'center', 900);
  // Ice condition, right.
  text(ctx, 'RIVER ICE', 1250, 18, 12, PALETTE.muted, 'right', 800);
  shadowText(ctx, m.ice.name, 1250, 42, 24, '#bfe9ff', 'right', 900);
  // Stones remaining strip.
  text(ctx, 'KAPUAS STONES', 30, 84, 12, PALETTE.muted, 'left', 800);
  stoneIcons(ctx, 150, 84, TEAM_PLAYER, m.thrown[0], false);
  text(ctx, `${m.rival.name.split(' ')[0]} STONES`, 1250, 84, 12, PALETTE.muted, 'right', 800);
  stoneIcons(ctx, 1088, 84, 1, m.thrown[1], true);
  // Message line.
  if (world.messageT > 0 && world.message) {
    ctx.font = `800 18px ${FONT}`;
    const w = ctx.measureText(world.message).width + 44;
    rr(ctx, W / 2 - w / 2, 70, w, 32, 16);
    ctx.fillStyle = 'rgba(6,13,28,0.88)';
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    text(ctx, world.message, W / 2, 87, 18, PALETTE.text, 'center', 800);
  }
}

function drawBottomBar(ctx, world, buttons, hoverId) {
  const m = world.match;
  panel(ctx, 0, 594, W, 142, 'rgba(6,13,28,0.94)');
  const call = CALLS[m.callIdx];
  // Power meter with the call's clean-release band.
  text(ctx, `POWER — ${call.name.toUpperCase()} BAND`, 30, 612, 13, PALETTE.muted, 'left', 800);
  rr(ctx, 30, 624, 262, 22, 8);
  ctx.fillStyle = '#16263f'; ctx.fill();
  const [lo, hi] = call.band;
  ctx.fillStyle = 'rgba(74,222,128,0.55)';
  ctx.fillRect(30 + lo * 262, 624, (hi - lo) * 262, 22);
  if (m.power > 0 || m.charging) {
    const grad = ctx.createLinearGradient(30, 0, 292, 0);
    grad.addColorStop(0, '#4ade80');
    grad.addColorStop(0.6, '#ffc94d');
    grad.addColorStop(1, '#ff5a3c');
    ctx.fillStyle = grad;
    rr(ctx, 30, 624, Math.max(10, m.power * 262), 22, 8); ctx.fill();
  }
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  rr(ctx, 30, 624, 262, 22, 8); ctx.stroke();
  // Brush stamina, thin bar under the power meter.
  rr(ctx, 30, 650, 262, 8, 4);
  ctx.fillStyle = '#16263f'; ctx.fill();
  ctx.fillStyle = m.stamina > 0.3 ? '#4ade80' : '#ff5a3c';
  if (m.stamina > 0.02) { rr(ctx, 30, 650, Math.max(8, m.stamina * 262), 8, 4); ctx.fill(); }
  text(ctx, m.phase === 'aim' ? 'HOLD mouse / ENTER, release to throw' : m.aiLabel || 'Stone away…',
    30, 672, 14.5, PALETTE.text, 'left', 700);
  // Curl selector.
  const curlLabel = m.curlSel === 0 ? 'NO TURN' : m.curlSel < 0 ? `◀ CURL LEFT ${-m.curlSel}` : `CURL RIGHT ${m.curlSel} ▶`;
  text(ctx, curlLabel, 30, 696, 17, '#bfe9ff', 'left', 900);
  text(ctx, 'Q/E handle', 292, 696, 12.5, PALETTE.muted, 'right', 700);
  // Shot-call chips.
  for (const button of buttons) {
    if (button.id === 'call') {
      const active = button.arg === m.callIdx;
      rr(ctx, button.x, button.y, button.w, button.h, 9);
      ctx.fillStyle = active ? '#b45a12' : hoverId === button ? '#274b7a' : 'rgba(18,34,60,0.95)';
      ctx.fill();
      ctx.strokeStyle = active ? PALETTE.gold : PALETTE.panelEdge;
      ctx.lineWidth = active ? 3 : 1.6;
      ctx.stroke();
      text(ctx, button.label, button.x + button.w / 2, button.y + button.h / 2 + 1,
        button.label.length > 11 ? 13.5 : 16, PALETTE.text, 'center', 800);
    } else {
      drawButton(ctx, button, hoverId === button, false);
    }
  }
}

// ---------------------------------------------------------------- screens

function drawTitle(ctx, world, buttons, hoverId) {
  ctx.fillStyle = 'rgba(4,9,20,0.45)';
  ctx.fillRect(0, 0, W, H);
  shadowText(ctx, TITLE, W / 2, 66, 57, PALETTE.text, 'center', 900);
  shadowText(ctx, SUBTITLE, W / 2, 112, 22, PALETTE.gold, 'center', 800);
  text(ctx, 'Midnight curling on a lantern-lit pontoon over the Kapuas River, Kalimantan. Beat the four skips up the river.',
    W / 2, 142, 17, PALETTE.muted, 'center', 700);

  // Campaign map: the river winding past four stops.
  panel(ctx, 56, 166, 1168, 196, 'rgba(7,17,34,0.9)');
  text(ctx, 'CAMPAIGN — UP THE KAPUAS', 84, 194, 16, PALETTE.gold, 'left', 900);
  text(ctx, `Victory purse: ${world.campaign.points} pts`, 1196, 194, 16, PALETTE.text, 'right', 800);
  ctx.strokeStyle = '#1d6f7a';
  ctx.lineWidth = 26;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(96, 318);
  ctx.bezierCurveTo(380, 238, 520, 330, 700, 272);
  ctx.bezierCurveTo(880, 216, 1020, 300, 1188, 252);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(140,220,230,0.5)';
  ctx.lineWidth = 3;
  ctx.setLineDash([14, 16]);
  ctx.beginPath();
  ctx.moveTo(96, 318);
  ctx.bezierCurveTo(380, 238, 520, 330, 700, 272);
  ctx.bezierCurveTo(880, 216, 1020, 300, 1188, 252);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.lineCap = 'butt';
  const stops = [[205, 292], [503, 296], [801, 262], [1099, 268]];
  RIVALS.forEach((rival, i) => {
    const [x, y] = stops[i];
    const unlocked = i < world.campaign.unlocked;
    const beaten = world.campaign.wins[i] > 0;
    ctx.fillStyle = beaten ? '#4ade80' : unlocked ? PALETTE.gold : '#41597a';
    ctx.beginPath(); ctx.arc(x, y, 17, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#0a1428';
    ctx.lineWidth = 3;
    ctx.stroke();
    text(ctx, beaten ? '✓' : unlocked ? String(i + 1) : '×', x, y + 1, 17, '#0a1428', 'center', 900);
    shadowText(ctx, rival.stop, x, y + 38, 16, PALETTE.text, 'center', 800);
    if (i === world.selectedRival) {
      // Little ferry marking the selected stop.
      ctx.fillStyle = '#274b7a';
      ctx.beginPath();
      ctx.moveTo(x - 34, y - 34); ctx.lineTo(x + 34, y - 34);
      ctx.lineTo(x + 22, y - 22); ctx.lineTo(x - 22, y - 22);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = PALETTE.lantern;
      ctx.beginPath(); ctx.arc(x, y - 42, 6, 0, Math.PI * 2); ctx.fill();
    }
  });

  // Rival cards.
  for (const button of buttons) {
    if (button.id !== 'rival') continue;
    const rival = RIVALS[button.arg];
    const selected = button.arg === world.selectedRival;
    rr(ctx, button.x, button.y, button.w, button.h, 14);
    ctx.fillStyle = button.disabled ? 'rgba(16,26,46,0.92)' : selected ? 'rgba(90,46,10,0.95)' : 'rgba(13,28,52,0.94)';
    ctx.fill();
    ctx.strokeStyle = selected ? PALETTE.gold : PALETTE.panelEdge;
    ctx.lineWidth = selected ? 3.4 : 2;
    ctx.stroke();
    // Portrait medallion: stone-coloured disc with initials.
    ctx.fillStyle = button.disabled ? '#41597a' : '#12b5a5';
    ctx.beginPath(); ctx.arc(button.x + 40, button.y + 42, 27, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#bfe9ff';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(button.x + 40, button.y + 42, 22, 0, Math.PI * 2); ctx.stroke();
    text(ctx, rival.name.split(' ').map((w) => w[0]).join(''), button.x + 40, button.y + 43, 19, '#fff', 'center', 900);
    text(ctx, rival.name, button.x + 78, button.y + 32, 21, button.disabled ? PALETTE.muted : PALETTE.text, 'left', 900);
    text(ctx, rival.title.split('·')[0].trim(), button.x + 78, button.y + 56, 14.5, PALETTE.gold, 'left', 700);
    wrapText(ctx, rival.desc, button.x + 18, button.y + 92, button.w - 36, 15.5, PALETTE.muted, 20);
    const stars = '★'.repeat(Math.round(rival.skill * 5)) + '☆'.repeat(5 - Math.round(rival.skill * 5));
    text(ctx, button.disabled ? 'LOCKED — beat the previous skip' : `${stars}  ·  ${rival.reward} pts${world.campaign.wins[button.arg] ? `  ·  wins ${world.campaign.wins[button.arg]}` : ''}`,
      button.x + 18, button.y + button.h - 18, 15, button.disabled ? '#7d92b0' : PALETTE.text, 'left', 800);
  }
  for (const button of buttons) {
    if (button.id !== 'rival') drawButton(ctx, button, hoverId === button, button.id === 'play');
  }
  text(ctx, 'Aim with mouse or ←/→ · hold & release to throw · Q/E handle curl · SPACE sweep · 1–= shot calls · TAB calls & upgrades · P pause · M mute',
    W / 2, 668, 16, PALETTE.muted, 'center', 700);
  text(ctx, 'Closest stone to the button scores the end. Hammer passes to the team that did not score. Tied after 8 ends? Extra end.',
    W / 2, 694, 15, PALETTE.muted, 'center', 700);
}

function wrapText(ctx, str, x, y, maxWidth, size, color, lineHeight) {
  ctx.font = `700 ${size}px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  const words = str.split(' ');
  let line = '';
  let cy = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, cy);
      line = word;
      cy += lineHeight;
    } else line = test;
  }
  if (line) ctx.fillText(line, x, cy);
  return cy;
}

function drawCalls(ctx, world, buttons, hoverId) {
  ctx.fillStyle = 'rgba(4,9,20,0.72)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, 56, 44, 1168, 632, 'rgba(7,17,34,0.96)');
  shadowText(ctx, '12 SHOT CALLS', 84, 86, 30, PALETTE.text, 'left', 900);
  shadowText(ctx, '6 BRUSH UPGRADES', 760, 86, 30, PALETTE.text, 'left', 900);
  text(ctx, `Purse: ${world.campaign.points} victory pts`, 1196, 122, 18, PALETTE.gold, 'right', 800);
  text(ctx, 'Release inside the green band for a clean, wobble-free stone.', 84, 122, 15.5, PALETTE.muted, 'left', 700);
  text(ctx, 'Kept forever.', 760, 122, 15.5, PALETTE.muted, 'left', 700);

  for (const button of buttons) {
    if (button.id !== 'call') continue;
    const call = CALLS[button.arg];
    const active = world.match && world.match.callIdx === button.arg;
    rr(ctx, button.x, button.y, button.w, button.h, 11);
    ctx.fillStyle = active ? 'rgba(120,60,12,0.95)' : hoverId === button ? '#1d3a63' : 'rgba(16,32,58,0.95)';
    ctx.fill();
    ctx.strokeStyle = active ? PALETTE.gold : PALETTE.panelEdge;
    ctx.lineWidth = active ? 3 : 1.6;
    ctx.stroke();
    rr(ctx, button.x + 12, button.y + 12, 34, 40, 8);
    ctx.fillStyle = '#0a1428'; ctx.fill();
    text(ctx, call.key, button.x + 29, button.y + 33, 21, PALETTE.gold, 'center', 900);
    text(ctx, call.name, button.x + 58, button.y + 22, 19, PALETTE.text, 'left', 900);
    wrapText(ctx, call.desc, button.x + 58, button.y + 41, button.w - 70, 13.5, PALETTE.muted, 15);
  }

  UPGRADES.forEach((upgrade, i) => {
    const y = 168 + i * 74;
    const owned = hasUpgrade(world.campaign, upgrade.id);
    rr(ctx, 760, y, 410, 64, 11);
    ctx.fillStyle = owned ? 'rgba(18,64,40,0.9)' : 'rgba(16,32,58,0.95)';
    ctx.fill();
    ctx.strokeStyle = owned ? '#4ade80' : PALETTE.panelEdge;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    text(ctx, `${i + 1}. ${upgrade.name}`, 778, y + 21, 18.5, PALETTE.text, 'left', 900);
    wrapText(ctx, upgrade.desc, 778, y + 45, 236, 13.5, PALETTE.muted, 16);
  });
  for (const button of buttons) {
    if (button.id === 'buy' || button.id === 'back') drawButton(ctx, button, hoverId === button, false);
  }
}

function drawEndScore(ctx, world, buttons, hoverId) {
  const m = world.match;
  const last = m.lastEnd;
  panel(ctx, 40, 118, 396, 470, 'rgba(7,17,34,0.94)');
  shadowText(ctx, `END ${last.end > ENDS ? 'EXTRA' : last.end} SCORED`, 68, 158, 31, PALETTE.text, 'left', 900);
  text(ctx, `${last.ice} ice · house close-up →`, 68, 190, 15, PALETTE.muted, 'left', 700);
  if (last.team === -1) {
    shadowText(ctx, 'BLANK END', 68, 238, 36, PALETTE.gold, 'left', 900);
    wrapText(ctx, 'No stone in the house. Nobody scores and the hammer stays where it was.',
      68, 282, 340, 16, PALETTE.muted, 22);
  } else {
    const scorer = last.team === TEAM_PLAYER ? 'KAPUAS' : m.rival.name;
    shadowText(ctx, `${scorer} +${last.points}`, 68, 238, 38,
      last.team === TEAM_PLAYER ? '#ff8a5c' : '#5ce8da', 'left', 900);
    text(ctx, 'Stones ranked by distance to the button:', 68, 282, 15, PALETTE.muted, 'left', 700);
    last.ranked.slice(0, 6).forEach((entry, i) => {
      const y = 312 + i * 30;
      const counts = entry.stone.team === last.team && i < last.points;
      ctx.fillStyle = TEAMS[entry.stone.team].stone;
      ctx.beginPath(); ctx.arc(86, y, 10, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#d7dee8';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(86, y, 7.4, 0, Math.PI * 2); ctx.stroke();
      text(ctx, `${i + 1}. ${entry.stone.team === TEAM_PLAYER ? 'KAPUAS' : 'RIVAL'} — ${Math.round(entry.dist * 1.8)} cm${counts ? '  ★ counts' : ''}`,
        108, y, 16.5, counts ? PALETTE.gold : PALETTE.muted, 'left', counts ? 900 : 700);
    });
  }
  text(ctx, `Match: KAPUAS ${m.score[0]} — ${m.score[1]} RIVAL`, 68, 494, 19, PALETTE.text, 'left', 900);
  text(ctx, `Hammer next end: ${m.hammer === TEAM_PLAYER ? 'KAPUAS' : m.rival.name}`,
    68, 520, 15.5, PALETTE.muted, 'left', 700);
  for (const button of buttons) drawButton(ctx, button, hoverId === button, true);
}

function drawResult(ctx, world, buttons, hoverId) {
  const m = world.match;
  ctx.fillStyle = 'rgba(4,9,20,0.55)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, 300, 120, 680, 372, 'rgba(7,17,34,0.96)');
  const won = m.result.won;
  shadowText(ctx, won ? 'VICTORY ON THE RIVER' : 'THE RIVER KEEPS ITS SECRET',
    W / 2, 182, won ? 42 : 34, won ? PALETTE.gold : PALETTE.muted, 'center', 900);
  shadowText(ctx, `KAPUAS ${m.score[0]} — ${m.score[1]} ${m.rival.name}`, W / 2, 248, 40, PALETTE.text, 'center', 900);
  text(ctx, won
    ? `You out-curled ${m.rival.name}, ${m.rival.title.split('·')[0].trim().toLowerCase()}, under the lanterns.`
    : `${m.rival.name} defends ${m.rival.stop}. The pontoon is yours for a rematch.`,
  W / 2, 302, 17.5, PALETTE.muted, 'center', 700);
  if (won) {
    shadowText(ctx, `+${m.result.earned} victory points`, W / 2, 348, 27, '#4ade80', 'center', 900);
    text(ctx, m.rivalIdx + 1 < RIVALS.length
      ? `Next stop unlocked: ${RIVALS[m.rivalIdx + 1].stop} — ${RIVALS[m.rivalIdx + 1].name} awaits.`
      : 'All four skips beaten. The Kapuas at midnight is yours.',
    W / 2, 390, 17, PALETTE.text, 'center', 800);
  }
  text(ctx, `Purse: ${world.campaign.points} pts · spend them on brush upgrades between matches.`,
    W / 2, 436, 15.5, PALETTE.muted, 'center', 700);
  for (const button of buttons) drawButton(ctx, button, hoverId === button, button.id === 'next');
}

function drawPause(ctx, world, buttons, hoverId) {
  ctx.fillStyle = 'rgba(4,9,20,0.68)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, 440, 196, 400, 330, 'rgba(7,17,34,0.96)');
  shadowText(ctx, 'PAUSED', W / 2, 248, 38, PALETTE.text, 'center', 900);
  for (const button of buttons) drawButton(ctx, button, hoverId === button, false);
  text(ctx, 'SPACE sweep · Q/E curl · TAB calls · M mute', W / 2, 506, 14.5, PALETTE.muted, 'center', 700);
}

// ---------------------------------------------------------------- main draw

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  if (!scenery) scenery = buildScenery();

  function draw(world, pointer) {
    const buttons = layoutButtons(world);
    const hoverId = pointer
      ? buttons.find((b) => !b.disabled && pointer.x >= b.x && pointer.x <= b.x + b.w
        && pointer.y >= b.y && pointer.y <= b.y + b.h)
      : null;

    ctx.drawImage(scenery, 0, 0);
    drawLanterns(ctx, world.time);

    if (world.screen === SCREEN_END_SCORE && world.match?.lastEnd) {
      // House close-up: zoom the whole sheet around the button.
      const last = world.match.lastEnd;
      const highlight = new Set(last.ranked.slice(0, last.points).map((e) => e.stone.id));
      ctx.save();
      ctx.translate(880, 372);
      ctx.scale(1.72, 1.72);
      ctx.translate(-HOUSE.x, -HOUSE.y);
      ctx.drawImage(scenery, 0, 0);
      drawPlayfield(ctx, world, highlight);
      ctx.restore();
      drawHud(ctx, world);
      drawEndScore(ctx, world, buttons, hoverId);
    } else if (world.screen === SCREEN_TITLE) {
      drawTitle(ctx, world, buttons, hoverId);
    } else if (world.screen === SCREEN_CALLS) {
      if (world.match) { drawPlayfield(ctx, world, null); drawHud(ctx, world); }
      drawCalls(ctx, world, buttons, hoverId);
    } else if (world.screen === SCREEN_RESULT) {
      drawPlayfield(ctx, world, null);
      drawHud(ctx, world);
      drawResult(ctx, world, buttons, hoverId);
    } else {
      drawPlayfield(ctx, world, null);
      drawHud(ctx, world);
      drawBottomBar(ctx, world, buttons, hoverId);
    }
    if (world.paused) drawPause(ctx, world, buttons, hoverId);
    return buttons;
  }

  return { draw };
}
