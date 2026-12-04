// Everything the player sees, painted on one canvas: the surface, the rover, the lander,
// the nodes and anomalies, the day/night light, the storm, and the whole HUD — so a
// screenshot always shows a complete game, not a bare playfield.

import { BATTERY, DRILL, FONT, LANDER, PALETTE, ROVER, SOL, WORLD } from './config.js';
import { clockText, isNight, stormActive, stormWarning, sunFactor } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_WIN = 'win';
export const SCREEN_OVER = 'over';

const VIEW = { width: 1280, height: 720 };
const MINIMAP = { x: 1052, y: 68, w: 200, h: 140 };

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function camera(state) {
    const { x, y } = state.rover;
    return {
      x: Math.max(0, Math.min(WORLD.width - VIEW.width, x - VIEW.width / 2)),
      y: Math.max(0, Math.min(WORLD.height - VIEW.height, y - VIEW.height / 2)),
    };
  }

  function drawTerrain(state, cam) {
    ctx.fillStyle = PALETTE.groundBase;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const { terrain } = state;
    for (const dune of terrain.dunes) {
      ctx.save();
      ctx.translate(dune.x - cam.x, dune.y - cam.y);
      ctx.rotate(dune.rot);
      ctx.fillStyle = PALETTE.dune;
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, dune.rx, dune.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    for (const crater of terrain.craters) {
      const x = crater.x - cam.x;
      const y = crater.y - cam.y;
      ctx.fillStyle = PALETTE.crater;
      ctx.beginPath();
      ctx.arc(x, y, crater.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = PALETTE.craterRim;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(x, y, crater.r, Math.PI * 0.9, Math.PI * 1.9);
      ctx.stroke();
    }
    ctx.strokeStyle = PALETTE.ridge;
    ctx.lineCap = 'round';
    for (const ridge of terrain.ridges) {
      ctx.lineWidth = ridge.w;
      ctx.beginPath();
      ctx.moveTo(ridge.x1 - cam.x, ridge.y1 - cam.y);
      ctx.lineTo(ridge.x2 - cam.x, ridge.y2 - cam.y);
      ctx.stroke();
    }
    for (const rock of terrain.rocks) {
      ctx.fillStyle = PALETTE.rock;
      ctx.beginPath();
      ctx.arc(rock.x - cam.x, rock.y - cam.y, rock.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.arc(rock.x - cam.x - rock.r * 0.3, rock.y - cam.y - rock.r * 0.3, rock.r * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawLander(state, cam) {
    const x = LANDER.x - cam.x;
    const y = LANDER.y - cam.y;
    ctx.strokeStyle = PALETTE.lander;
    ctx.lineWidth = 4;
    for (const [dx, dy] of [[-26, 22], [26, 22], [-26, -22], [26, -22]]) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + dx, y + dy);
      ctx.stroke();
    }
    ctx.fillStyle = PALETTE.lander;
    ctx.beginPath();
    ctx.arc(x, y, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.landerLight;
    ctx.beginPath();
    ctx.arc(x, y, 8, 0, Math.PI * 2);
    ctx.fill();
    // Deposit radius, faint while the rover carries samples.
    if (state.rover.carried.length > 0) {
      ctx.strokeStyle = 'rgba(89, 230, 168, 0.5)';
      ctx.setLineDash([8, 8]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, LANDER.depositRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.fillStyle = PALETTE.text;
    ctx.font = `600 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('LANDER', x, y - 34);
  }

  function drawSites(state, cam, time) {
    const pulse = 0.6 + 0.4 * Math.sin(time * 3);
    for (const node of state.nodes) {
      if (node.depleted) continue;
      const x = node.x - cam.x;
      const y = node.y - cam.y;
      ctx.save();
      ctx.globalAlpha = 0.35 + 0.35 * pulse;
      ctx.fillStyle = node.mineral.color;
      ctx.beginPath();
      ctx.arc(x, y, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = node.mineral.color;
      ctx.beginPath();
      ctx.moveTo(x, y - 12);
      ctx.lineTo(x + 10, y);
      ctx.lineTo(x, y + 12);
      ctx.lineTo(x - 10, y);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = `600 11px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(`$${node.mineral.value}`, x, y - 20);
    }
    for (const anomaly of state.anomalies) {
      const x = anomaly.x - cam.x;
      const y = anomaly.y - cam.y;
      if (anomaly.catalogued) {
        ctx.fillStyle = 'rgba(245, 239, 228, 0.55)';
        ctx.font = `600 12px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.fillText('✓ ' + anomaly.name, x, y - 34);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = 0.3 + 0.3 * pulse;
      ctx.fillStyle = '#bfe9ff';
      ctx.beginPath();
      ctx.arc(x, y, 44, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#dcefff';
      ctx.fillRect(x - 7, y - 26, 14, 52);
      ctx.fillStyle = '#7fb8e8';
      for (let i = 0; i < 3; i += 1) ctx.fillRect(x - 4, y - 18 + i * 12, 8, 3);
      ctx.fillStyle = '#fff';
      ctx.font = `600 12px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('ANOMALY', x, y - 34);
    }
  }

  function drawRover(state, cam, time) {
    const { rover } = state;
    const x = rover.x - cam.x;
    const y = rover.y - cam.y;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rover.heading);
    ctx.fillStyle = PALETTE.roverWheel;
    for (const [wx, wy] of [[-12, -16], [0, -16], [12, -16], [-12, 16], [0, 16], [12, 16]]) {
      ctx.beginPath();
      ctx.arc(wx, wy, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.roverBody;
    ctx.beginPath();
    ctx.roundRect(-18, -13, 36, 26, 6);
    ctx.fill();
    ctx.fillStyle = PALETTE.roverTrim;
    ctx.fillRect(6, -13, 8, 26);
    ctx.strokeStyle = '#8a8474';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-6, -8);
    ctx.lineTo(-16, -18);
    ctx.stroke();
    ctx.fillStyle = '#ff5a3c';
    ctx.beginPath();
    ctx.arc(-16, -18, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Headlight cone at night.
    if (isNight(state)) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rover.heading);
      const grad = ctx.createRadialGradient(0, 0, 10, 0, 0, 190);
      grad.addColorStop(0, PALETTE.headlight);
      grad.addColorStop(1, 'rgba(255, 236, 180, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(190, -70);
      ctx.lineTo(190, 70);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    // Drill progress ring.
    if (state.drill.target) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(x, y, 30, -Math.PI / 2, -Math.PI / 2 + state.drill.progress * Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = `700 13px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(state.drill.kind === 'anomaly' ? 'CATALOGUING…' : 'DRILLING…', x, y - 40);
    }
  }

  function drawDust(state, cam) {
    for (const p of state.dust) {
      ctx.fillStyle = `rgba(216, 164, 96, ${Math.max(0, (p.life / p.max) * 0.5)})`;
      ctx.beginPath();
      ctx.arc(p.x - cam.x, p.y - cam.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawNight(state) {
    const sun = sunFactor(state.solTime);
    if (sun < 1) {
      ctx.fillStyle = PALETTE.night;
      ctx.globalAlpha = 1 - sun;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      ctx.globalAlpha = 1;
    }
  }

  function drawStorm(state) {
    if (stormActive(state)) {
      ctx.fillStyle = PALETTE.storm;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    }
  }

  function drawHud(state, score, best, screen) {
    const { rover } = state;
    const catalog = state.anomalies.filter((a) => a.catalogued).length;
    // Top bar.
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(0, 0, VIEW.width, 48);
    ctx.fillStyle = PALETTE.panelEdge;
    ctx.fillRect(0, 48, VIEW.width, 2);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 20px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('DUSTLINE', 16, 31);
    ctx.font = `400 13px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Kepler-442b Surface Survey', 118, 30);
    // Battery.
    const battX = 330;
    const battW = 150;
    ctx.fillStyle = '#3a2c1c';
    ctx.fillRect(battX, 14, battW, 20);
    const battFrac = rover.battery / BATTERY.max;
    ctx.fillStyle = battFrac > 0.5 ? '#59e6a8' : battFrac > 0.25 ? PALETTE.warn : PALETTE.danger;
    ctx.fillRect(battX, 14, battW * battFrac, 20);
    ctx.strokeStyle = PALETTE.text;
    ctx.lineWidth = 1;
    ctx.strokeRect(battX, 14, battW, 20);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 13px ${FONT}`;
    ctx.fillText(`BAT ${Math.round(rover.battery)}%`, battX + battW + 10, 30);
    const sun = sunFactor(state.solTime);
    ctx.fillText(sun > 0.5 ? '☀ DAY' : sun > 0 ? '◐ DUSK' : '☾ NIGHT', 590, 30);
    ctx.fillText(clockText(state), 700, 30);
    // Samples, catalogue, score.
    ctx.textAlign = 'right';
    ctx.fillText(`SAMPLES ${rover.carried.length}/${ROVER.carryMax} · BANKED $${state.banked}`, 1030, 22);
    ctx.fillText(`CATALOGUE ${catalog}/8 · SCORE ${score}`, 1030, 39);
    ctx.textAlign = 'left';
    // Minimap.
    const sx = MINIMAP.w / WORLD.width;
    const sy = MINIMAP.h / WORLD.height;
    ctx.fillStyle = 'rgba(16, 12, 8, 0.6)';
    ctx.fillRect(MINIMAP.x - 4, MINIMAP.y - 4, MINIMAP.w + 8, MINIMAP.h + 8);
    ctx.fillStyle = '#7a4d24';
    ctx.fillRect(MINIMAP.x, MINIMAP.y, MINIMAP.w, MINIMAP.h);
    for (const node of state.nodes) {
      if (node.depleted) continue;
      ctx.fillStyle = node.mineral.color;
      ctx.fillRect(MINIMAP.x + node.x * sx - 2, MINIMAP.y + node.y * sy - 2, 4, 4);
    }
    for (const anomaly of state.anomalies) {
      ctx.fillStyle = anomaly.catalogued ? '#888' : '#fff';
      ctx.beginPath();
      ctx.arc(MINIMAP.x + anomaly.x * sx, MINIMAP.y + anomaly.y * sy, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.landerLight;
    ctx.fillRect(MINIMAP.x + LANDER.x * sx - 3, MINIMAP.y + LANDER.y * sy - 3, 6, 6);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(MINIMAP.x + rover.x * sx, MINIMAP.y + rover.y * sy, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = `600 11px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('MAP', MINIMAP.x, MINIMAP.y - 8);
    // Log, bottom left.
    const entries = state.log.slice(-5);
    ctx.font = `400 13px ${FONT}`;
    let ly = VIEW.height - 16 - (entries.length - 1) * 18;
    for (const entry of entries) {
      ctx.fillStyle = 'rgba(16, 12, 8, 0.6)';
      const w = ctx.measureText(`${entry.clock}  ${entry.text}`).width + 12;
      ctx.fillRect(12, ly - 13, w, 17);
      ctx.fillStyle = PALETTE.text;
      ctx.fillText(`${entry.clock}  ${entry.text}`, 18, ly);
      ly += 18;
    }
    // Storm warning banner (play screen only — it would clutter a title or end screen).
    if (screen === SCREEN_PLAY && stormWarning(state)) {
      ctx.fillStyle = PALETTE.warn;
      ctx.font = `700 22px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('⚠ DUST STORM APPROACHING — SHELTER OR PUSH THROUGH', VIEW.width / 2, 92);
      ctx.textAlign = 'left';
    } else if (screen === SCREEN_PLAY && stormActive(state)) {
      ctx.fillStyle = PALETTE.warn;
      ctx.font = `700 18px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('DUST STORM — VISIBILITY LOW', VIEW.width / 2, 92);
      ctx.textAlign = 'left';
    }
    // Depositing.
    if (screen === SCREEN_PLAY && state.depositProgress > 0) {
      ctx.fillStyle = PALETTE.landerLight;
      ctx.font = `700 16px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(`DEPOSITING SAMPLES… ${Math.round(state.depositProgress * 100)}%`, VIEW.width / 2, VIEW.height - 90);
      ctx.textAlign = 'left';
    }
    // Controls hint.
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `400 12px ${FONT}`;
    ctx.fillText('WASD / arrows drive · hold SPACE to drill · P pause', 16, 68);
    void best;
  }

  function overlay(title, lines, accent) {
    ctx.fillStyle = 'rgba(10, 8, 6, 0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = accent;
    ctx.font = `800 54px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(title, VIEW.width / 2, 250);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `400 19px ${FONT}`;
    let y = 300;
    for (const line of lines) {
      ctx.fillText(line, VIEW.width / 2, y);
      y += 30;
    }
    ctx.textAlign = 'left';
  }

  function draw(state, screen, best, score, time) {
    const cam = camera(state);
    ctx.clearRect(0, 0, VIEW.width, VIEW.height);
    drawTerrain(state, cam);
    drawLander(state, cam);
    drawSites(state, cam, time);
    drawDust(state, cam);
    drawNight(state);
    drawRover(state, cam, time);
    drawStorm(state);
    drawHud(state, score, best, screen);
    if (screen === SCREEN_TITLE) {
      overlay('DUSTLINE', [
        'Kepler-442b Surface Survey — rover MULE-7, 3 sols, 8 anomalies.',
        'Drive with WASD or arrows. Hold SPACE beside a glowing node to drill it.',
        'Haul samples back to the lander to bank them. Dock to recharge.',
        'Catalogue all 8 anomalies before Sol 3 ends. Dust storms drain the battery.',
        '',
        'Press Enter or click to start.',
      ], '#e07840');
    } else if (screen === SCREEN_PAUSED) {
      overlay('PAUSED', ['Press P or Enter to keep driving.'], '#e07840');
    } else if (screen === SCREEN_WIN) {
      const catalog = state.anomalies.filter((a) => a.catalogued).length;
      overlay('SURVEY COMPLETE', [
        `Catalogue ${catalog}/8 · Samples banked $${state.banked} · Score ${score}`,
        `Best ${best}. Press Enter to survey again.`,
      ], '#59e6a8');
    } else if (screen === SCREEN_OVER) {
      const reason = state.overReason === 'stranded'
        ? 'Battery flat, far from the lander. MULE-7 goes quiet in the dust.'
        : 'The survey window closed with the catalogue unfinished.';
      const catalog = state.anomalies.filter((a) => a.catalogued).length;
      overlay('SURVEY OVER', [
        reason,
        `Catalogue ${catalog}/8 · Samples banked $${state.banked} · Score ${score} · Best ${best}`,
        'Press Enter to try again.',
      ], '#ff5a3c');
    }
  }

  return { draw };
}
