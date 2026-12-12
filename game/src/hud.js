// hud.js — the timed, counted run made visible: level name, clock,
// steps, shards, brass key, lantern oil, tool counts with the compass
// cooldown, the objective line, plus the title screen and the finish
// screen with time, steps, shards and stars.

import { drawMinimap, roundRect } from './fog-map.js';
import { compassCooldownFraction, oilState } from './lantern.js';

export function formatClock(totalMs) {
  const seconds = Math.floor(totalMs / 1000);
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function chip(ctx, x, y, label, value, accent) {
  ctx.fillStyle = 'rgba(7,32,34,0.88)';
  roundRect(ctx, x, y, 118, 52, 9);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#9fd8d2';
  ctx.font = 'bold 11px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 12, y + 19);
  ctx.fillStyle = '#fdf6e0';
  ctx.font = 'bold 24px Georgia, serif';
  ctx.fillText(value, x + 12, y + 45);
}

export function drawHud(ctx, state) {
  // Top strip over the maze: the run, timed and counted.
  chip(ctx, 16, 14, '⏱ TIME', formatClock(state.elapsedMs), '#f6c453');
  chip(ctx, 144, 14, '👣 STEPS', String(state.steps), '#5eead4');
  chip(ctx, 272, 14, '◆ SHARDS', `${state.shardsFound}/${state.shards.length}`, '#5eead4');
  chip(ctx, 400, 14, 'LEVEL', `${state.levelIndex + 1} / 6`, '#f6c453');
  chip(ctx, 528, 14, '🗝 BRASS KEY', state.hasKey ? 'HELD' : '—', state.hasKey ? '#37e08b' : '#64748b');

  // Objective banner under the chips.
  ctx.fillStyle = 'rgba(7,32,34,0.82)';
  roundRect(ctx, 16, 76, 630, 34, 8);
  ctx.fill();
  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 16px Georgia, serif';
  ctx.textAlign = 'left';
  const objective = state.gate.open
    ? 'Gate open — follow the green beacon to the EXIT portal!'
    : state.hasKey
      ? 'You hold the brass key — unlock the barred gate (red on chart).'
      : 'Find the brass KEY, then open the barred gate to the EXIT.';
  ctx.fillText(objective, 30, 98);

  if (state.toast && state.toastUntil > state.now) {
    ctx.fillStyle = 'rgba(69,26,3,0.92)';
    roundRect(ctx, 16, 640, 630, 40, 9);
    ctx.fill();
    ctx.strokeStyle = '#f6c453'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#fef3c7';
    ctx.font = 'bold 18px Georgia, serif';
    ctx.fillText(state.toast, 32, 666);
  }
}

export function drawSidePanel(ctx, state) {
  const x = 872, w = 408;
  ctx.fillStyle = '#0a2426';
  ctx.fillRect(x, 0, w, 720);
  ctx.strokeStyle = '#8a6d3b';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x + 1, 0); ctx.lineTo(x + 1, 720); ctx.stroke();

  ctx.fillStyle = '#f6c453';
  ctx.font = 'bold 21px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText("THE CARTOGRAPHER'S DESCENT", x + 22, 36);
  ctx.fillStyle = '#cde8e2';
  ctx.font = 'italic 15px Georgia, serif';
  ctx.fillText(state.config.name, x + 22, 60);
  ctx.fillStyle = '#8fb8b2';
  ctx.font = '13px Georgia, serif';
  wrapText(ctx, state.config.note, x + 22, 82, w - 44, 17);

  drawMinimap(ctx, state, { x: x + 18, y: 118, w: w - 36, h: 300 });

  // Lantern oil: the price of every wrong turn.
  const oilY = 438;
  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 15px Georgia, serif';
  ctx.fillText('🏮 LANTERN OIL', x + 22, oilY);
  ctx.fillStyle = '#123a3c';
  roundRect(ctx, x + 22, oilY + 10, w - 44, 22, 7); ctx.fill();
  const oilFrac = state.lantern.oil / state.lantern.maxOil;
  ctx.fillStyle = oilState(state.lantern) === 'empty' ? '#475569'
    : oilState(state.lantern) === 'low' ? '#f97316' : '#fbbf24';
  if (oilFrac > 0.01) {
    roundRect(ctx, x + 24, oilY + 12, (w - 48) * oilFrac, 18, 6); ctx.fill();
  }
  ctx.fillStyle = '#0a2426';
  ctx.font = 'bold 13px Georgia, serif';
  ctx.fillText(`${Math.round(state.lantern.oil)}%`, x + 34, oilY + 26);
  if (oilState(state.lantern) === 'low') {
    ctx.fillStyle = '#fdba74';
    ctx.fillText('LOW — find an oil flask!', x + 110, oilY + 26);
  }

  // Tools that change the route.
  const toolY = 500;
  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 15px Georgia, serif';
  ctx.fillText('TOOLS', x + 22, toolY);
  toolRow(ctx, x + 22, toolY + 14, w - 44, 'C', 'Chalk mark',
    `× ${state.lantern.chalk}`, state.lantern.chalk > 0 ? 1 : 0);
  toolRow(ctx, x + 22, toolY + 52, w - 44, 'SPACE', 'Compass pulse → EXIT',
    compassCooldownFraction(state.lantern, state.now) >= 1 ? 'READY' : '…',
    compassCooldownFraction(state.lantern, state.now));
  toolRow(ctx, x + 22, toolY + 90, w - 44, 'F', 'Powder charge (cracked wall)',
    `× ${state.lantern.charges}`, state.lantern.charges > 0 ? 1 : 0);

  ctx.fillStyle = '#8fb8b2';
  ctx.font = '13px Georgia, serif';
  ctx.fillText('Move WASD / arrows · click a corridor to walk there', x + 22, 668);
  ctx.fillText('M mute · R restart level · Enter start', x + 22, 690);
  ctx.fillStyle = '#5b7f7a';
  ctx.fillText(state.audio.muted ? 'Sound: muted' : 'Sound: on', x + 300, 690);
}

function toolRow(ctx, x, y, w, keyLabel, label, value, frac) {
  ctx.fillStyle = '#123a3c';
  roundRect(ctx, x, y, w, 32, 7); ctx.fill();
  ctx.fillStyle = '#f6c453';
  roundRect(ctx, x + 6, y + 5, keyLabel.length > 2 ? 58 : 30, 22, 5); ctx.fill();
  ctx.fillStyle = '#0a2426';
  ctx.font = 'bold 12px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(keyLabel, x + 6 + (keyLabel.length > 2 ? 29 : 15), y + 20);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#e7f5f1';
  ctx.font = '15px Georgia, serif';
  ctx.fillText(label, x + (keyLabel.length > 2 ? 74 : 46), y + 21);
  ctx.fillStyle = frac >= 1 ? '#37e08b' : '#94a3b8';
  ctx.font = 'bold 15px Georgia, serif';
  ctx.textAlign = 'right';
  ctx.fillText(value, x + w - 12, y + 21);
  ctx.textAlign = 'left';
  if (frac > 0 && frac < 1) {
    ctx.fillStyle = '#5eead4';
    ctx.fillRect(x + 6, y + 28, (w - 12) * frac, 3);
  }
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '', cy = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, cy);
      line = word; cy += lineHeight;
    } else line = trial;
  }
  if (line) ctx.fillText(line, x, cy);
}

export function drawTitleScreen(ctx, state) {
  ctx.fillStyle = 'rgba(4,18,19,0.72)';
  ctx.fillRect(0, 0, 872, 720);
  const px = 96, py = 96, pw = 680, ph = 520;
  ctx.fillStyle = '#e8d9b0';
  roundRect(ctx, px, py, pw, ph, 16); ctx.fill();
  ctx.strokeStyle = '#8a6d3b'; ctx.lineWidth = 4; ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#173a3a';
  ctx.font = 'bold 44px Georgia, serif';
  ctx.fillText("The Cartographer's", px + pw / 2, py + 78);
  ctx.fillText('Descent', px + pw / 2, py + 128);
  ctx.fillStyle = '#b45309';
  ctx.font = 'italic 19px Georgia, serif';
  ctx.fillText('Six unmapped labyrinths. One lantern. Draw the way out.', px + pw / 2, py + 164);

  ctx.fillStyle = '#334155';
  ctx.font = '18px Georgia, serif';
  const lines = [
    '🗝  Find the brass key, open the barred gate, reach the green EXIT.',
    '🗺  Your chart (right) inks in every corridor your lantern lights.',
    '🏮  Oil burns with every step — wrong turns are paid for in flame.',
    '✕  Chalk (C) marks your path · Compass (Space) points to the exit.',
    '💥  Powder charges (F) blow open cracked walls into shortcuts.',
    '🔴  Sentries patrol the deep: caught = back to checkpoint, +10s.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, px + pw / 2, py + 214 + i * 36));

  const bx = px + pw / 2 - 150, by = py + 452;
  ctx.fillStyle = '#155e63';
  roundRect(ctx, bx, by, 300, 54, 12); ctx.fill();
  ctx.strokeStyle = '#f6c453'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = '#fdf6e0';
  ctx.font = 'bold 24px Georgia, serif';
  ctx.fillText('▶  BEGIN THE DESCENT', px + pw / 2, by + 36);
  ctx.fillStyle = '#64748b';
  ctx.font = '14px Georgia, serif';
  ctx.fillText('WASD / arrows / click to walk · Enter to start', px + pw / 2, by + 80 - 22 + 22);
  state.titleButton = { x: bx, y: by, w: 300, h: 54 };
}

export function drawLevelBanner(ctx, state) {
  if (state.bannerUntil <= state.now) return;
  const fade = Math.min(1, (state.bannerUntil - state.now) / 600);
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.fillStyle = 'rgba(7,32,34,0.9)';
  roundRect(ctx, 186, 300, 500, 110, 14); ctx.fill();
  ctx.strokeStyle = '#f6c453'; ctx.lineWidth = 3; ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f6c453';
  ctx.font = 'bold 32px Georgia, serif';
  ctx.fillText(state.config.name, 436, 348);
  ctx.fillStyle = '#cde8e2';
  ctx.font = 'italic 16px Georgia, serif';
  ctx.fillText(state.config.note, 436, 380);
  ctx.restore();
}

export function drawFinishScreen(ctx, state) {
  ctx.fillStyle = 'rgba(4,18,19,0.78)';
  ctx.fillRect(0, 0, 872, 720);
  const px = 126, py = 92, pw = 620, ph = 536;
  ctx.fillStyle = '#e8d9b0';
  roundRect(ctx, px, py, pw, ph, 16); ctx.fill();
  ctx.strokeStyle = '#8a6d3b'; ctx.lineWidth = 4; ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0d5c36';
  ctx.font = 'bold 42px Georgia, serif';
  ctx.fillText('✦ THE CHART IS COMPLETE ✦', px + pw / 2, py + 72);
  ctx.fillStyle = '#5a4322';
  ctx.font = 'italic 18px Georgia, serif';
  ctx.fillText('You came back up with a map of the Unmapped Deep.', px + pw / 2, py + 106);

  ctx.font = '64px Georgia, serif';
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i < state.finalStars ? '#e9b949' : '#c9b98a';
    ctx.fillText('★', px + pw / 2 + (i - 1) * 84, py + 190);
  }

  const rows = [
    ['⏱  Total time', formatClock(state.totalElapsedMs)],
    ['👣  Total steps', String(state.totalSteps)],
    ['◆  Shards recovered', `${state.totalShards} / ${state.totalShardsPossible}`],
    ['🗺  Final chart inked', `${state.finalCharted}%`],
    ['🏮  Oil remaining', `${Math.round(state.lantern.oil)}%`],
    ['⭐  Score', String(state.finalScore)],
  ];
  ctx.font = 'bold 23px Georgia, serif';
  rows.forEach(([label, value], i) => {
    const y = py + 240 + i * 40;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#334155';
    ctx.fillText(label, px + 110, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#173a3a';
    ctx.fillText(value, px + pw - 110, y);
  });

  const bx = px + pw / 2 - 150, by = py + ph - 76;
  ctx.fillStyle = '#155e63';
  roundRect(ctx, bx, by, 300, 52, 12); ctx.fill();
  ctx.strokeStyle = '#f6c453'; ctx.lineWidth = 3; ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fdf6e0';
  ctx.font = 'bold 22px Georgia, serif';
  ctx.fillText('↻  DESCEND AGAIN', px + pw / 2, by + 34);
  state.finishButton = { x: bx, y: by, w: 300, h: 52 };
}
