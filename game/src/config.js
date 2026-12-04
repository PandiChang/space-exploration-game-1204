// Every tuning number and colour in one place. The world is a fixed 2560x1800 planetary
// surface; the camera follows the rover, so no rule below depends on the screen size.
// One sol is 120 seconds of play (80 day, 40 night); the survey lasts 3 sols.

export const WORLD = { width: 2560, height: 1800 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const SOL = { seconds: 120, daySeconds: 80, count: 3 };

export const ROVER = {
  radius: 16,
  accel: 320,
  reverseAccel: 200,
  maxSpeed: 265,
  turnRate: 2.6,
  friction: 0.9,
  carryMax: 6,
};

export const BATTERY = {
  max: 100,
  driveDrain: 1.6,
  drillDrain: 2.4,
  idleDrain: 0.12,
  nightDrain: 0.5,
  stormDrain: 1.0,
  solarDay: 1.6,
  solarDusk: 1.0,
};

export const DRILL = { nodeSeconds: 1.2, anomalySeconds: 2.5, range: 52 };
export const LANDER = { x: 1280, y: 900, depositRadius: 150, depositSeconds: 1.0 };

export const MINERALS = [
  { key: 'quartz', name: 'Ferric Quartz', color: '#e07840', value: 10 },
  { key: 'ice', name: 'Cryo Ice', color: '#7fd4e8', value: 15 },
  { key: 'basalt', name: 'Basalt Glass', color: '#9a8fd0', value: 20 },
  { key: 'helium', name: 'Helium-3 Sand', color: '#f2e06b', value: 25 },
  { key: 'cobalt', name: 'Cobalt Bloom', color: '#4f8ff7', value: 40 },
  { key: 'xeno', name: 'Xenocrystal', color: '#59e6a8', value: 60 },
];

export const ANOMALY_VALUE = 250;
export const WIN_BONUS = 500;

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'dustline.best';

export const PALETTE = {
  groundBase: '#b0703c',
  groundDark: '#8a5427',
  groundLight: '#c98a4e',
  crater: '#6e3f1d',
  craterRim: '#d99a5b',
  ridge: '#5e3418',
  rock: '#7d7468',
  dune: '#c08348',
  roverBody: '#e8e2d2',
  roverTrim: '#e07840',
  roverWheel: '#2a2620',
  lander: '#d8d3c4',
  landerLight: '#59e6a8',
  panel: 'rgba(16, 12, 8, 0.72)',
  panelEdge: '#e07840',
  text: '#f5efe4',
  muted: '#c9b69a',
  warn: '#ffb02e',
  danger: '#ff5a3c',
  night: 'rgba(8, 12, 38, 0.55)',
  storm: 'rgba(194, 120, 52, 0.35)',
  headlight: 'rgba(255, 236, 180, 0.20)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
