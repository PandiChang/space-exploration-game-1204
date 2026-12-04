// The screenshot scenes behind ?shot=start|play|drill|end. Each one plays the real rules
// forward from a fresh world for a fixed stretch, steered by a simple autopilot (head for
// the nearest uncatalogued anomaly, drill it, haul samples to the lander when the rack is
// full, dock to recharge below 30%), so every frame is what a real game really looks
// like and the same seed always gives the same frame.

import { DRILL, LANDER, ROVER, STEP } from './config.js';
import { EVENT_OVER, EVENT_WIN, isNight } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

const START_SECONDS = 2;
const PLAY_SECONDS = 45;
const DRILL_NIGHT_AT = 95;
const END_LIMIT_SECONDS = 600;
const SAMPLE = STEP;

function angleTo(state, x, y) {
  return Math.atan2(y - state.rover.y, x - state.rover.x);
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** Where the autopilot wants to go next: the lander when the rack is full or the battery is low. */
function pickTarget(state, anomaliesOnly = false) {
  const { rover } = state;
  // Battery discipline: night driving burns 2.2%/s, so head home early after dark —
  // a rover that strands a kilometre out never comes back.
  const lowBattery = rover.battery < 45 || (isNight(state) && rover.battery < 60);
  if (rover.carried.length >= ROVER.carryMax || lowBattery) {
    return { x: LANDER.x, y: LANDER.y, kind: 'lander' };
  }
  // Nearest uncatalogued anomaly, unless an undrilled node is closer: the autopilot
  // fills the rack on the way, so samples get banked as well as anomalies catalogued.
  let best = null;
  let bestD = Infinity;
  for (const anomaly of state.anomalies) {
    if (anomaly.catalogued) continue;
    const d = Math.hypot(anomaly.x - rover.x, anomaly.y - rover.y);
    if (d < bestD) {
      bestD = d;
      best = { x: anomaly.x, y: anomaly.y, kind: 'anomaly' };
    }
  }
  for (const node of state.nodes) {
    if (anomaliesOnly || node.depleted || state.sol >= 3) continue;
    const d = Math.hypot(node.x - rover.x, node.y - rover.y);
    if (d < bestD) {
      bestD = d;
      best = { x: node.x, y: node.y, kind: 'node' };
    }
  }
  return best ?? { x: LANDER.x, y: LANDER.y, kind: 'lander' };
}

function autopilot(state, anomaliesOnly = false) {
  const { rover } = state;
  // Opportunistic: a mineral node right under the wheels is worth the 1.2 seconds.
  if (!anomaliesOnly) {
    for (const node of state.nodes) {
      if (node.depleted) continue;
      if (Math.hypot(node.x - rover.x, node.y - rover.y) < DRILL.range) {
        return { throttle: 0, steer: 0, drill: true };
      }
    }
  }
  const target = pickTarget(state, anomaliesOnly);
  const d = Math.hypot(target.x - rover.x, target.y - rover.y);
  const nearDrillable = target.kind !== 'lander' && d < DRILL.range;
  if (nearDrillable) return { throttle: 0, steer: 0, drill: true };
  const want = angleTo(state, target.x, target.y);
  const diff = angleDiff(want, rover.heading);
  const steer = diff > 0.15 ? 1 : diff < -0.15 ? -1 : 0;
  // Creep in close so the rover stops on the target instead of sailing past it.
  const throttle = d < DRILL.range * 1.4 ? 0.2 : Math.abs(diff) < 0.6 ? 1 : 0.35;
  return { throttle, steer, drill: false };
}

/**
 * Set `world` to the named scene (start, play, drill or end; any other name is start)
 * and return the screen to draw over it.
 */
export function stageShot(name, world) {
  world.reset();
  const state = world.state();
  if (name !== 'play' && name !== 'drill' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / SAMPLE; i += 1) world.step(SAMPLE, { throttle: 0, steer: 0, drill: false });
    return { screen: SCREEN_TITLE };
  }
  if (name === 'drill') {
    // Night on Sol 1: the rover is drilling an anomaly by headlight.
    state.solTime = DRILL_NIGHT_AT;
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  const anomaliesOnly = name === 'drill';
  for (let i = 0; i < limit / SAMPLE; i += 1) {
    const events = world.step(SAMPLE, autopilot(world.state(), anomaliesOnly));
    if (events & EVENT_WIN) return { screen: SCREEN_WIN };
    if (events & EVENT_OVER) return { screen: SCREEN_OVER };
    if (name === 'play' && world.state().anomalies.some((a) => a.catalogued)) {
      // One anomaly catalogued and the log filling: a mid-game frame.
      for (let j = 0; j < 3 / SAMPLE; j += 1) world.step(SAMPLE, autopilot(world.state()));
      return { screen: SCREEN_PLAY };
    }
    if (name === 'drill' && world.state().drill.target) {
      // Caught mid-drill under the headlights: let the drill run halfway first,
      // so the progress ring and the CATALOGUING label read in the frame.
      for (let j = 0; j < 1.2 / SAMPLE; j += 1) world.step(SAMPLE, autopilot(world.state(), true));
      return { screen: SCREEN_PLAY };
    }
  }
  return { screen: SCREEN_PLAY };
}
