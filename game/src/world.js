// The whole game as pure logic: no DOM, no canvas, so Node can import it and play-test it
// headlessly. A rover surveys a planetary surface over 3 sols: drive, drill mineral nodes,
// catalogue 8 anomalies, and haul every sample back to the lander before the battery dies.

import {
  ANOMALY_VALUE,
  BATTERY,
  DRILL,
  LANDER,
  MINERALS,
  ROVER,
  SOL,
  WIN_BONUS,
  WORLD,
} from './config.js';

export const EVENT_NODE = 1;
export const EVENT_ANOMALY = 2;
export const EVENT_DEPOSIT = 4;
export const EVENT_STORM = 8;
export const EVENT_WIN = 16;
export const EVENT_OVER = 32;

const ANOMALY_NAMES = [
  'The Listening Stone',
  'Choir Monolith',
  'The Hollow Tooth',
  'Signal Spire',
  'The Patient Door',
  'Glass Obelisk',
  'The Cartographer',
  'Whisper Pillar',
];

/** 0..1 sunlight for a sol time: full mid-day, ramping at dawn and dusk, zero at night. */
export function sunFactor(solTime) {
  if (solTime >= SOL.daySeconds) return 0;
  if (solTime < 10) return solTime / 10;
  if (solTime > SOL.daySeconds - 10) return (SOL.daySeconds - solTime) / 10;
  return 1;
}

export function isNight(state) {
  return state.solTime >= SOL.daySeconds;
}

export function stormActive(state) {
  const storm = state.storms[state.sol - 1];
  return storm !== undefined && state.solTime >= storm.start && state.solTime < storm.start + storm.duration;
}

export function stormWarning(state) {
  const storm = state.storms[state.sol - 1];
  return (
    storm !== undefined &&
    !stormActive(state) &&
    state.solTime >= storm.start - 5 &&
    state.solTime < storm.start
  );
}

/** "SOL 1 14:32" style clock: a sol runs 06:00 to 06:00. */
export function clockText(state) {
  const hours = 6 + (state.solTime / SOL.seconds) * 24;
  const h = Math.floor(hours) % 24;
  const m = Math.floor((hours - Math.floor(hours)) * 60);
  return `SOL ${state.sol} ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function farFromAll(x, y, points, min) {
  return points.every((p) => dist(x, y, p.x, p.y) >= min);
}

export function createWorld(random) {
  const seed = random;
  let state = null;

  function buildTerrain() {
    const craters = [];
    const ridges = [];
    const dunes = [];
    const rocks = [];
    for (let i = 0; i < 14; i += 1) {
      const x = seed.range(80, WORLD.width - 80);
      const y = seed.range(80, WORLD.height - 80);
      if (dist(x, y, LANDER.x, LANDER.y) < 220) continue;
      craters.push({ x, y, r: seed.range(40, 130) });
    }
    for (let i = 0; i < 10; i += 1) {
      const x = seed.range(100, WORLD.width - 100);
      const y = seed.range(100, WORLD.height - 100);
      const angle = seed.range(0, Math.PI * 2);
      const len = seed.range(180, 420);
      ridges.push({ x1: x, y1: y, x2: x + Math.cos(angle) * len, y2: y + Math.sin(angle) * len, w: seed.range(6, 14) });
    }
    for (let i = 0; i < 26; i += 1) {
      dunes.push({ x: seed.range(60, WORLD.width - 60), y: seed.range(60, WORLD.height - 60), rx: seed.range(50, 150), ry: seed.range(24, 60), rot: seed.range(0, Math.PI) });
    }
    for (let i = 0; i < 40; i += 1) {
      const x = seed.range(60, WORLD.width - 60);
      const y = seed.range(60, WORLD.height - 60);
      if (dist(x, y, LANDER.x, LANDER.y) < 200) continue;
      rocks.push({ x, y, r: seed.range(8, 22) });
    }
    return { craters, ridges, dunes, rocks };
  }

  function buildSites(terrain) {
    const nodes = [];
    const placed = [{ x: LANDER.x, y: LANDER.y }];
    for (let i = 0; i < 18; i += 1) {
      let x = 0;
      let y = 0;
      for (let tries = 0; tries < 40; tries += 1) {
        x = seed.range(80, WORLD.width - 80);
        y = seed.range(80, WORLD.height - 80);
        if (farFromAll(x, y, placed, 130) && dist(x, y, LANDER.x, LANDER.y) > 260) break;
      }
      placed.push({ x, y });
      nodes.push({ id: i, x, y, mineral: MINERALS[i % MINERALS.length], depleted: false });
    }
    const anomalies = [];
    const aPlaced = [{ x: LANDER.x, y: LANDER.y }, ...nodes.map((n) => ({ x: n.x, y: n.y }))];
    for (let i = 0; i < 8; i += 1) {
      let x = 0;
      let y = 0;
      for (let tries = 0; tries < 60; tries += 1) {
        x = seed.range(120, WORLD.width - 120);
        y = seed.range(120, WORLD.height - 120);
        if (farFromAll(x, y, aPlaced, 300) && dist(x, y, LANDER.x, LANDER.y) > 400) break;
      }
      aPlaced.push({ x, y });
      anomalies.push({ id: i, x, y, name: ANOMALY_NAMES[i], catalogued: false });
    }
    return { nodes, anomalies };
  }

  function buildStorms() {
    const storms = [];
    for (let sol = 0; sol < SOL.count; sol += 1) {
      storms.push({ start: seed.range(30, 70), duration: seed.range(12, 18) });
    }
    return storms;
  }

  function reset() {
    const terrain = buildTerrain();
    const sites = buildSites(terrain);
    state = {
      phase: 'play',
      overReason: null,
      sol: 1,
      solTime: 0,
      totalTime: 0,
      rover: {
        x: LANDER.x + 90,
        y: LANDER.y + 60,
        heading: -Math.PI / 4,
        speed: 0,
        battery: BATTERY.max,
        carried: [],
      },
      terrain,
      nodes: sites.nodes,
      anomalies: sites.anomalies,
      storms: buildStorms(),
      log: [{ sol: 1, clock: 'SOL 1 06:00', text: 'Touchdown on Kepler-442b. Survey the surface: 8 anomalies, 3 sols.' }],
      banked: 0,
      samplesBanked: 0,
      drill: { target: null, kind: null, progress: 0 },
      depositProgress: 0,
      dust: [],
      dockedNote: false,
    };
    return state;
  }

  function addLog(text) {
    state.log.push({ sol: state.sol, clock: clockText(state), text });
    if (state.log.length > 40) state.log.shift();
  }

  function score() {
    const catalog = state.anomalies.filter((a) => a.catalogued).length;
    let total = state.banked + catalog * ANOMALY_VALUE;
    if (state.phase === 'won') {
      const remaining = (SOL.count - state.sol) * SOL.seconds + (SOL.seconds - state.solTime);
      total += WIN_BONUS + Math.round(remaining * 2);
    }
    return total;
  }

  function nearestDrillable() {
    const { rover } = state;
    let best = null;
    let bestD = DRILL.range;
    for (const node of state.nodes) {
      if (node.depleted) continue;
      const d = dist(rover.x, rover.y, node.x, node.y);
      if (d < bestD) {
        bestD = d;
        best = { kind: 'node', target: node };
      }
    }
    for (const anomaly of state.anomalies) {
      if (anomaly.catalogued) continue;
      const d = dist(rover.x, rover.y, anomaly.x, anomaly.y);
      if (d < bestD) {
        bestD = d;
        best = { kind: 'anomaly', target: anomaly };
      }
    }
    return best;
  }

  /**
   * One fixed step. `input` is { throttle: -1..1, steer: -1..1, drill: boolean }.
   * Returns an event bitmask (EVENT_NODE, EVENT_ANOMALY, EVENT_DEPOSIT, EVENT_STORM,
   * EVENT_WIN, EVENT_OVER).
   */
  function step(dt, input) {
    if (state.phase !== 'play') return 0;
    let events = 0;
    const { rover } = state;
    const wasStorm = stormActive(state);

    // --- clock ---
    state.solTime += dt;
    state.totalTime += dt;
    if (state.solTime >= SOL.seconds) {
      state.sol += 1;
      state.solTime = 0;
      if (state.sol > SOL.count) {
        state.phase = 'over';
        state.overReason = 'window';
        addLog('Survey window closed. The lander lifts without a full catalogue.');
        return events | EVENT_OVER;
      }
      addLog(`Sol ${state.sol} begins. ${SOL.count - state.sol + 1} sol${SOL.count - state.sol + 1 === 1 ? '' : 's'} left.`);
    }
    if (stormActive(state) && !wasStorm) {
      events |= EVENT_STORM;
      addLog('Dust storm! Visibility down, battery draining faster. Shelter or push through.');
    }

    // --- drive ---
    const docked = dist(rover.x, rover.y, LANDER.x, LANDER.y) < LANDER.depositRadius;
    const accel = input.throttle >= 0 ? ROVER.accel : ROVER.reverseAccel;
    rover.speed += input.throttle * accel * dt;
    rover.speed -= rover.speed * 1.15 * dt;
    // Lifting off the throttle brakes hard: a rover that cannot stop cannot drill.
    if (input.throttle === 0) rover.speed -= rover.speed * 2.5 * dt;
    const max = input.throttle >= 0 ? ROVER.maxSpeed : ROVER.maxSpeed * 0.55;
    rover.speed = Math.max(-max, Math.min(max, rover.speed));
    const turnAuthority = Math.min(1, Math.abs(rover.speed) / 80);
    rover.heading += input.steer * ROVER.turnRate * turnAuthority * Math.sign(rover.speed || 1) * dt;
    rover.x += Math.cos(rover.heading) * rover.speed * dt;
    rover.y += Math.sin(rover.heading) * rover.speed * dt;
    rover.x = Math.max(ROVER.radius, Math.min(WORLD.width - ROVER.radius, rover.x));
    rover.y = Math.max(ROVER.radius, Math.min(WORLD.height - ROVER.radius, rover.y));
    for (const rock of state.terrain.rocks) {
      const d = dist(rover.x, rover.y, rock.x, rock.y);
      const min = ROVER.radius + rock.r;
      if (d < min && d > 0.01) {
        const push = (min - d) / d;
        rover.x += (rover.x - rock.x) * push;
        rover.y += (rover.y - rock.y) * push;
        rover.speed *= 0.5;
      }
    }

    // --- battery ---
    const sun = sunFactor(state.solTime);
    let drain = BATTERY.idleDrain + Math.abs(input.throttle) * BATTERY.driveDrain;
    if (isNight(state)) drain += BATTERY.nightDrain;
    if (stormActive(state)) drain += BATTERY.stormDrain;
    const charge = sun >= 1 ? BATTERY.solarDay : sun > 0 ? BATTERY.solarDusk : 0;
    if (docked) {
      rover.battery = Math.min(BATTERY.max, rover.battery + 8 * dt);
      if (!state.dockedNote) {
        state.dockedNote = true;
        addLog('Docked at the lander. Batteries recharging.');
      }
    } else {
      state.dockedNote = false;
      if (input.drill && state.drill.target) drain += BATTERY.drillDrain;
      rover.battery = Math.max(0, Math.min(BATTERY.max, rover.battery + (charge - drain) * dt));
    }

    // --- drill ---
    // A drill already in progress keeps its target: a nearer node wandering into
    // range must not steal it halfway through.
    let active = null;
    if (state.drill.target) {
      const t = state.drill.target;
      const done = state.drill.kind === 'node' ? t.depleted : t.catalogued;
      if (!done && dist(rover.x, rover.y, t.x, t.y) < DRILL.range) {
        active = { kind: state.drill.kind, target: t };
      }
    }
    if (!active) active = nearestDrillable();
    const drillable = active;
    if (input.drill && drillable) {
      if (state.drill.target !== drillable.target) state.drill = { target: drillable.target, kind: drillable.kind, progress: 0 };
      const seconds = drillable.kind === 'anomaly' ? DRILL.anomalySeconds : DRILL.nodeSeconds;
      state.drill.progress += dt / seconds;
      if (state.drill.progress >= 1) {
        if (drillable.kind === 'node') {
          drillable.target.depleted = true;
          rover.carried.push({ key: drillable.target.mineral.key, value: drillable.target.mineral.value });
          addLog(`Drilled ${drillable.target.mineral.name} (+$${drillable.target.mineral.value}). Carrying ${rover.carried.length}/${ROVER.carryMax}.`);
          events |= EVENT_NODE;
        } else {
          drillable.target.catalogued = true;
          addLog(`Catalogued anomaly: ${drillable.target.name} (+$${ANOMALY_VALUE}).`);
          events |= EVENT_ANOMALY;
          state.drill = { target: null, kind: null, progress: 0 };
          if (state.anomalies.every((a) => a.catalogued)) {
            state.phase = 'won';
            addLog('Catalogue complete! Survey done — the lander is coming home.');
            return events | EVENT_WIN;
          }
        }
        state.drill = { target: null, kind: null, progress: 0 };
      }
    } else {
      state.drill = { target: null, kind: null, progress: 0 };
    }

    // --- deposit at the lander ---
    if (docked && rover.carried.length > 0) {
      state.depositProgress += dt / LANDER.depositSeconds;
      if (state.depositProgress >= 1) {
        const value = rover.carried.reduce((sum, s) => sum + s.value, 0);
        state.banked += value;
        state.samplesBanked += rover.carried.length;
        addLog(`Banked ${rover.carried.length} samples (+$${value}). Total banked $${state.banked}.`);
        rover.carried = [];
        state.depositProgress = 0;
        events |= EVENT_DEPOSIT;
      }
    } else {
      state.depositProgress = 0;
    }

    // --- dust motes behind the rover, and storm streaks ---
    if (Math.abs(rover.speed) > 40 && state.dust.length < 80) {
      state.dust.push({
        x: rover.x - Math.cos(rover.heading) * 18,
        y: rover.y - Math.sin(rover.heading) * 18,
        vx: -Math.cos(rover.heading) * rover.speed * 0.2 + (seed.next() - 0.5) * 30,
        vy: -Math.sin(rover.heading) * rover.speed * 0.2 + (seed.next() - 0.5) * 30,
        life: seed.range(0.4, 0.9),
        max: 0.9,
      });
    }
    if (stormActive(state) && state.dust.length < 120) {
      state.dust.push({
        x: rover.x + seed.range(-500, 500),
        y: rover.y + seed.range(-350, 350),
        vx: seed.range(180, 320),
        vy: seed.range(-20, 20),
        life: seed.range(0.3, 0.7),
        max: 0.7,
      });
    }
    for (let i = state.dust.length - 1; i >= 0; i -= 1) {
      const p = state.dust[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) state.dust.splice(i, 1);
    }

    // --- stranded? ---
    if (rover.battery <= 0 && !docked) {
      state.phase = 'over';
      state.overReason = 'stranded';
      addLog('Battery flat, far from the lander. MULE-7 goes quiet in the dust.');
      return events | EVENT_OVER;
    }
    return events;
  }

  reset();
  return { state: () => state, reset, step, score, clockText: () => clockText(state) };
}
