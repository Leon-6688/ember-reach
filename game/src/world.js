// world.js — grows the galaxy from a seed: six star systems, their planets,
// asteroid belts, stations and the three lost relics. Positions of planets
// are functions of mission time, so orbits move while you fly.

import { CONFIG, PLANET_TYPES, PLANET_NAMES, SYSTEM_NAMES, RELIC_NAMES } from './config.js';
import { makeRandom } from './random.js';

/**
 * Build the whole galaxy. Returns { systems, lanes, totalPlanets }.
 * A system: { id, name, mapX, mapY, starColor, starRadius, planets, asteroids,
 *   station, relicSite }. A planet: { id, name, type, orbitRadius, orbitSpeed,
 *   angle0, radius, ore, ice, blurb, scanned }. A station: { name, x, y }.
 * A relicSite: { name, x, y, recovered }.
 */
export function buildGalaxy(seed) {
  const rng = makeRandom(seed);
  const usedNames = new Set();
  const takeName = () => {
    let name = rng.pick(PLANET_NAMES);
    while (usedNames.has(name)) name = rng.pick(PLANET_NAMES);
    usedNames.add(name);
    return name;
  };

  // Fixed map layout, so the galaxy map is readable at a glance.
  const layout = [
    { name: SYSTEM_NAMES[0], mapX: 170, mapY: 310, starColor: '#ffd27a', starRadius: 90 },
    { name: SYSTEM_NAMES[1], mapX: 420, mapY: 150, starColor: '#ff9a5c', starRadius: 70 },
    { name: SYSTEM_NAMES[2], mapX: 430, mapY: 470, starColor: '#9fd8ef', starRadius: 78 },
    { name: SYSTEM_NAMES[3], mapX: 680, mapY: 130, starColor: '#e2703a', starRadius: 84 },
    { name: SYSTEM_NAMES[4], mapX: 700, mapY: 480, starColor: '#b3a9ef', starRadius: 64 },
    { name: SYSTEM_NAMES[5], mapX: 920, mapY: 300, starColor: '#f2cd8a', starRadius: 72 },
  ];
  // Jump lanes: which systems you can jump between directly.
  const lanes = [
    [0, 1], [0, 2], [1, 3], [2, 4], [3, 5], [4, 5], [1, 2], [3, 4],
  ];

  const planetCounts = [3, 2, 2, 3, 2, 2]; // 14 planets in all
  const typeKeys = Object.keys(PLANET_TYPES);
  const blurbs = {
    ember: ['Cracked plains glow where the crust split open.', 'Old lava tubes run under a thin, hot sky.'],
    frost: ['Methane snow falls sideways in the high wind.', 'Glaciers hide deep crevasses of clear ice.'],
    verdant: ['Cloud bands drift over wide green seas.', 'The forests here breathe out oxygen by the tonne.'],
    barren: ['Dust storms scour the rock bare.', 'Nothing grows, but the ore runs close to the surface.'],
    gas: ['Storm bands wider than moons roll around the giant.', 'Its moons are rich; the giant itself is not.'],
    tide: ['One side always burns, the other always freezes.', 'The twilight band is the only place to land.'],
  };

  const systems = layout.map((spot, si) => {
    const planets = [];
    let orbit = 560;
    for (let pi = 0; pi < planetCounts[si]; pi++) {
      const type = rng.pick(typeKeys);
      const spec = PLANET_TYPES[type];
      orbit += rng.range(430, 620);
      planets.push({
        id: `p${si}-${pi}`,
        name: takeName(),
        type,
        label: spec.label,
        orbitRadius: orbit,
        orbitSpeed: rng.range(0.008, 0.02) * (rng.chance(0.5) ? 1 : -1),
        angle0: rng.angle(),
        radius: type === 'gas' ? rng.range(64, 84) : rng.range(34, 52),
        ore: spec.ore,
        ice: spec.ice,
        blurb: rng.pick(blurbs[type]),
        scanned: false,
      });
    }

    // An asteroid belt between the planets, denser further out.
    const asteroids = [];
    const beltCount = rng.int(14, 20);
    for (let ai = 0; ai < beltCount; ai++) {
      const orbitRadius = rng.range(700, 2900);
      asteroids.push({
        id: `a${si}-${ai}`,
        orbitRadius,
        angle: rng.angle(),
        orbitSpeed: rng.range(0.004, 0.012) * (rng.chance(0.5) ? 1 : -1),
        radius: rng.range(10, 26),
        spin: rng.range(-0.6, 0.6),
        spinAngle: rng.angle(),
        hp: 1,
        alive: true,
      });
    }

    const system = {
      id: `s${si}`,
      index: si,
      name: spot.name,
      mapX: spot.mapX,
      mapY: spot.mapY,
      starColor: spot.starColor,
      starRadius: spot.starRadius,
      planets,
      asteroids,
      station: null,
      relicSite: null,
    };
    return system;
  });

  // Home station in Meridian, a rough outpost in Kestrel Drift.
  systems[0].station = { name: 'Meridian Gate', x: 340, y: -260 };
  systems[2].station = { name: 'Kestrel Outpost', x: -300, y: 300 };

  // The three relics, one lost in each of the three far systems.
  const relicSystems = [3, 4, 5];
  relicSystems.forEach((si, ri) => {
    const angle = rng.angle();
    const radius = rng.range(1500, 2300);
    systems[si].relicSite = {
      name: RELIC_NAMES[ri],
      x: Math.cos(angle) * radius,
      y: Math.sin(angle) * radius,
      recovered: false,
    };
  });

  return { systems, lanes, totalPlanets: CONFIG.winSurveyPlanets };
}

/** Where a planet is right now, given the mission clock in seconds. */
export function planetPosition(planet, timeSeconds) {
  const angle = planet.angle0 + planet.orbitSpeed * timeSeconds;
  return {
    x: Math.cos(angle) * planet.orbitRadius,
    y: Math.sin(angle) * planet.orbitRadius,
    angle,
  };
}

/** Where an asteroid is right now. */
export function asteroidPosition(asteroid, timeSeconds) {
  const angle = asteroid.angle + asteroid.orbitSpeed * timeSeconds;
  return {
    x: Math.cos(angle) * asteroid.orbitRadius,
    y: Math.sin(angle) * asteroid.orbitRadius,
  };
}

/** Are two systems joined by a jump lane? */
export function hasLane(galaxy, a, b) {
  return galaxy.lanes.some(
    ([x, y]) => (x === a && y === b) || (x === b && y === a),
  );
}

/** Systems directly reachable from `index`. */
export function laneNeighbours(galaxy, index) {
  return galaxy.lanes
    .filter(([x, y]) => x === index || y === index)
    .map(([x, y]) => (x === index ? y : x));
}
