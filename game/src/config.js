// config.js — every tunable number of Ember Reach lives here, so balancing
// the game means editing one file and nothing else.

export const CONFIG = {
  // Canvas the game draws into (CSS scales it to the window).
  viewWidth: 1280,
  viewHeight: 720,

  // The galaxy is generated from this seed, so every playthrough (and every
  // screenshot) sees the same star systems, planets and relics.
  galaxySeed: 20261204,

  // Ship handling.
  shipThrust: 260, // acceleration units per second^2 while thrusting
  shipTurnRate: 3.4, // radians per second
  shipBrake: 220, // deceleration while braking
  shipMaxSpeed: 420,
  shipRadius: 14,
  shipMaxHull: 100,
  shipMaxFuel: 100,
  shipMaxCargo: 40, // cargo units the hold can carry

  // Fuel economy: thrust burns fuel, jumping between systems burns a lot.
  fuelBurnThrust: 1.6, // per second of thrust
  fuelBurnJump: 25, // per jump, same for every lane
  fuelIdleDrain: 0.12, // per second, life support

  // Scanning: hold E near a planet and the ring fills.
  scanRange: 220, // distance from planet centre where scanning works
  scanSeconds: 3.2, // hold time to finish a scan

  // Mining: the pulse breaks asteroids, the shards drift and are collected.
  pulseRange: 260,
  pulseCooldown: 0.55, // seconds between pulses
  pulseDamage: 1,
  collectRange: 30, // distance at which a shard is scooped up
  asteroidHitDamage: 9, // hull lost on a hard collision
  asteroidBounce: 0.55, // how much speed survives a bounce

  // Economy: what a unit of each cargo is worth at a station.
  prices: { ore: 12, ice: 9, relic: 150 },
  repairCostPerHull: 2, // credits per hull point restored
  refuelCostPerFuel: 1, // credits per fuel unit bought

  // Solar flares: a warning, then hull drains while the flare rages.
  flareWarnSeconds: 10,
  flareActiveSeconds: 8,
  flareHullPerSecond: 1.6,
  flareMinGapSeconds: 55,
  flareMaxGapSeconds: 95,

  // The mission: scan every planet, recover every relic, dock home.
  winSurveyPlanets: 14,
  winRelics: 3,

  // Scoring.
  scorePerCredit: 1,
  scorePerSurveyPercent: 12,
  scorePerRelic: 400,
  scoreTimeBonusMax: 1500, // shrinks as the mission clock grows
  scoreTimeBonusHalfLife: 900, // seconds for the time bonus to halve

  // Camera.
  zoomMin: 0.35,
  zoomMax: 1.6,
  zoomStart: 0.85,
};

// Planet flavour: name pools, palettes and what each world hides.
export const PLANET_TYPES = {
  ember: { label: 'Ember world', ore: 3, ice: 0, color: '#e2703a', glow: '#ff9a5c' },
  frost: { label: 'Frost world', ore: 1, ice: 3, color: '#9fd8ef', glow: '#cfeeff' },
  verdant: { label: 'Verdant world', ore: 2, ice: 1, color: '#5fae62', glow: '#9be29b' },
  barren: { label: 'Barren world', ore: 2, ice: 0, color: '#b09a7a', glow: '#d8c49a' },
  gas: { label: 'Gas giant', ore: 1, ice: 2, color: '#d8a35c', glow: '#f2cd8a' },
  tide: { label: 'Tide-locked world', ore: 2, ice: 2, color: '#8a7fd8', glow: '#b3a9ef' },
};

export const PLANET_NAMES = [
  'Veyra', 'Kestrel', 'Ostrum', 'Nyx', 'Halcyon', 'Tarn', 'Ilyra', 'Bexar',
  'Solenne', 'Mire', 'Caldwen', 'Rook', 'Alder', 'Sable',
];

export const SYSTEM_NAMES = [
  'Meridian', 'Veyra Reach', 'Kestrel Drift', 'Ostrum Deep', 'Nyx Hollow', 'Halcyon Rim',
];

export const RELIC_NAMES = [
  'the Cartographer’s Lens',
  'the Silent Choir Engine',
  'the First Star Chart',
];

export const CAPTAIN_RANKS = [
  [0, 'Stowaway'],
  [1500, 'Prospector'],
  [3000, 'Surveyor'],
  [5000, 'Starfarer'],
  [7500, 'Master of the Reach'],
];
