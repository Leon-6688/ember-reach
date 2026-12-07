// main.js — the game itself: the loop, the state machine, and every rule that
// makes Ember Reach a game: scanning, mining, trading, jumping, flares,
// winning and losing.

import { CONFIG, CAPTAIN_RANKS } from './config.js';
import { buildGalaxy, planetPosition, asteroidPosition, hasLane } from './world.js';
import { Ship } from './ship.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';
import { Journal } from './journal.js';
import { Renderer } from './render.js';

const canvas = document.getElementById('game');
const renderer = new Renderer(canvas);
const input = new Input(canvas);
const sounds = new SoundBank();

class Game {
  constructor() {
    this.galaxy = buildGalaxy(CONFIG.galaxySeed);
    this.ship = new Ship();
    this.journal = new Journal();
    this.state = 'title'; // title | playing | map | paused | gameover | victory | stranded
    this.systemIndex = 0;
    this.missionTime = 0;
    this.camera = { x: this.ship.x, y: this.ship.y, zoom: CONFIG.zoomStart };
    this.shards = []; // drifting cargo: { x, y, vx, vy, kind, amount, life }
    this.particles = []; // engine exhaust: { x, y, vx, vy, life }
    this.autopilot = null; // { x, y, planet? }
    this.scanTarget = null;
    this.scanProgress = 0;
    this.pulseCooldown = 0;
    this.prompt = '';
    this.dockedHome = false;
    this.jumpFlash = 0;
    this.flareState = 'calm'; // calm | warn | active
    this.flareTimer = 70; // seconds until the first flare warning
    this.lastTickSecond = -1;
    this.journal.add('Expedition launched from Meridian Gate. The Reach is yours, Captain.');
    this.journal.add('Survey 14 planets, recover 3 relics, dock home to complete the mission.');
  }

  currentSystem() {
    return this.galaxy.systems[this.systemIndex];
  }

  canJumpTo(index) {
    return index !== this.systemIndex
      && hasLane(this.galaxy, this.systemIndex, index);
  }

  score() {
    const surveyBonus = Math.round(
      (this.journal.planetsScanned / CONFIG.winSurveyPlanets) * 100 * CONFIG.scorePerSurveyPercent,
    );
    const timeBonus = Math.round(
      CONFIG.scoreTimeBonusMax * Math.pow(0.5, this.missionTime / CONFIG.scoreTimeBonusHalfLife),
    );
    return this.ship.credits * CONFIG.scorePerCredit
      + surveyBonus
      + this.journal.relicsFound * CONFIG.scorePerRelic
      + timeBonus;
  }

  captainRank() {
    let rank = CAPTAIN_RANKS[0][1];
    for (const [floor, name] of CAPTAIN_RANKS) {
      if (this.score() >= floor) rank = name;
    }
    return rank;
  }

  // ---- actions ------------------------------------------------------------

  startGame() {
    this.state = 'playing';
    sounds.unlock();
    sounds.click();
  }

  restart() {
    const fresh = new Game();
    Object.assign(this, fresh);
    this.state = 'playing';
  }

  jumpTo(index) {
    if (!this.canJumpTo(index)) return;
    if (this.ship.fuel < CONFIG.fuelBurnJump) {
      this.journal.add(`Not enough fuel to jump — need ${CONFIG.fuelBurnJump}, have ${Math.floor(this.ship.fuel)}.`, 'warn');
      sounds.alarm();
      return;
    }
    this.ship.spendFuel(CONFIG.fuelBurnJump);
    this.systemIndex = index;
    this.ship.x = 420;
    this.ship.y = 60;
    this.ship.vx = 0;
    this.ship.vy = 0;
    this.autopilot = null;
    this.scanTarget = null;
    this.scanProgress = 0;
    this.jumpFlash = 0.9;
    this.state = 'playing';
    const system = this.currentSystem();
    this.journal.add(`Jumped to ${system.name}. ${system.planets.length} worlds to survey here.`);
    sounds.jump();
  }

  dockAt(station) {
    const ship = this.ship;
    const sold = ship.sellAll(CONFIG.prices);
    if (sold > 0) this.journal.add(`Sold cargo at ${station.name} for ₡ ${sold}.`, 'sale');
    const fuelNeed = Math.floor(CONFIG.shipMaxFuel - ship.fuel);
    const fuelBuy = Math.min(fuelNeed, Math.floor(ship.credits / CONFIG.refuelCostPerFuel));
    if (fuelBuy > 0) {
      ship.fuel += fuelBuy;
      ship.credits -= fuelBuy * CONFIG.refuelCostPerFuel;
    }
    const hullNeed = Math.floor(CONFIG.shipMaxHull - ship.hull);
    const hullFix = Math.min(hullNeed, Math.floor(ship.credits / CONFIG.repairCostPerHull));
    if (hullFix > 0) {
      ship.hull += hullFix;
      ship.credits -= hullFix * CONFIG.repairCostPerHull;
    }
    this.journal.add(
      `Docked at ${station.name}: fuel ${Math.floor(ship.fuel)}, hull ${Math.floor(ship.hull)}, ₡ ${ship.credits}.`,
    );
    sounds.dock();
    if (station.name === 'Meridian Gate' && this.journal.surveyDone && this.journal.relicsDone) {
      this.dockedHome = true;
      this.state = 'victory';
      sounds.victory();
      this.journal.add('The Ember Survey is complete. Meridian Gate welcomes you home.', 'win');
    }
  }

  firePulse() {
    if (this.pulseCooldown > 0) return;
    this.pulseCooldown = CONFIG.pulseCooldown;
    sounds.pulse();
    const system = this.currentSystem();
    let broke = 0;
    for (const rock of system.asteroids) {
      if (!rock.alive) continue;
      const pos = asteroidPosition(rock, this.missionTime);
      const dist = Math.hypot(pos.x - this.ship.x, pos.y - this.ship.y);
      if (dist > CONFIG.pulseRange + rock.radius) continue;
      rock.hp -= CONFIG.pulseDamage;
      if (rock.hp > 0) continue;
      rock.alive = false;
      broke++;
      // Each rock breaks into ore, and sometimes ice.
      const drops = 2 + Math.floor(Math.random() * 2);
      for (let i = 0; i < drops; i++) {
        const kind = Math.random() < 0.3 ? 'ice' : 'ore';
        this.shards.push({
          x: pos.x + (Math.random() - 0.5) * 30,
          y: pos.y + (Math.random() - 0.5) * 30,
          vx: (Math.random() - 0.5) * 60,
          vy: (Math.random() - 0.5) * 60,
          kind,
          amount: 1,
          life: 45,
        });
      }
    }
    if (broke > 0) {
      sounds.breakRock();
      this.journal.add(`Mining pulse shattered ${broke} asteroid${broke > 1 ? 's' : ''} — scoop up the shards.`);
    }
  }

  rescue() {
    const cost = Math.floor(this.ship.credits / 2);
    this.ship.credits -= cost;
    this.ship.fuel = 40;
    this.ship.hull = Math.max(this.ship.hull, 50);
    this.systemIndex = 0;
    this.ship.x = 340;
    this.ship.y = -140;
    this.ship.vx = 0;
    this.ship.vy = 0;
    this.autopilot = null;
    this.state = 'playing';
    this.journal.add(`Rescue tug towed you home for ₡ ${cost}. Tanks refilled to 40.`, 'warn');
  }

  // ---- per-frame update ---------------------------------------------------

  update(dt) {
    if (this.state === 'title') {
      this.missionTime += dt;
      if (input.pressed('enter') || input.clicked) this.startGame();
      return;
    }
    if (this.state === 'paused') {
      if (input.pressed('p') || input.pressed('escape')) this.state = 'playing';
      if (input.pressed('r')) this.restart();
      return;
    }
    if (this.state === 'gameover' || this.state === 'victory') {
      if (input.pressed('r')) this.restart();
      return;
    }
    if (this.state === 'stranded') {
      if (input.pressed('r')) this.rescue();
      return;
    }

    // Galaxy map: time freezes, clicks pick a system.
    if (this.state === 'map') {
      if (input.pressed('m') || input.pressed('escape')) this.state = 'playing';
      if (input.clicked) {
        const mapW = 1000;
        const ox = (renderer.width - mapW) / 2;
        const oy = 110;
        const mx = input.clicked.x - ox;
        const my = input.clicked.y - oy;
        this.galaxy.systems.forEach((system, i) => {
          if (Math.hypot(mx - system.mapX, my - system.mapY) < 34) this.jumpTo(i);
        });
      }
      return;
    }

    // ---- playing ----
    this.missionTime += dt;
    if (this.jumpFlash > 0) this.jumpFlash -= dt * 1.4;
    if (this.pulseCooldown > 0) this.pulseCooldown -= dt;

    // Global keys.
    if (input.pressed('p') || input.pressed('escape')) {
      this.state = 'paused';
      sounds.click();
      return;
    }
    if (input.pressed('m')) {
      this.state = 'map';
      sounds.click();
      return;
    }
    if (input.pressed('n')) {
      const muted = sounds.toggleMute();
      this.journal.add(muted ? 'Sound off.' : 'Sound on.');
    }
    if (input.pressed('r')) {
      this.restart();
      return;
    }
    if (input.pressed(' ')) this.firePulse();

    // Mouse wheel zooms the camera.
    if (input.wheelDelta !== 0) {
      this.camera.zoom = Math.max(
        CONFIG.zoomMin,
        Math.min(CONFIG.zoomMax, this.camera.zoom * (input.wheelDelta > 0 ? 0.92 : 1.09)),
      );
    }

    // Click to set the autopilot; any manual key cancels it.
    const controls = input.flightControls();
    if (controls.turn !== 0 || controls.thrust || controls.brake) this.autopilot = null;
    if (input.clicked) {
      const world = renderer.toWorld(this.camera, input.clicked.x, input.clicked.y);
      // Clicking a planet targets the planet itself (autopilot + auto-scan).
      let planet = null;
      for (const candidate of this.currentSystem().planets) {
        const pos = planetPosition(candidate, this.missionTime);
        if (Math.hypot(world.x - pos.x, world.y - pos.y) < candidate.radius + 30) {
          planet = candidate;
          break;
        }
      }
      if (planet) {
        const pos = planetPosition(planet, this.missionTime);
        this.autopilot = { x: pos.x, y: pos.y, planet };
        this.journal.add(`Autopilot set: ${planet.name}. It will scan on arrival.`);
      } else {
        this.autopilot = { x: world.x, y: world.y, planet: null };
      }
      sounds.click();
    }

    // Fly the ship.
    if (this.autopilot) {
      const target = this.autopilot.planet
        ? planetPosition(this.autopilot.planet, this.missionTime)
        : this.autopilot;
      const dist = this.ship.autopilotStep(dt, target.x, target.y);
      if (dist < 40) {
        if (!this.autopilot.planet) this.autopilot = null;
        // Planet target stays: the ship holds station and scans.
      }
    } else {
      this.ship.step(dt, controls);
    }

    // Engine sound + exhaust particles.
    if (this.ship.thrusting) {
      sounds.unlock();
      sounds.startThrust();
      const back = this.ship.angle + Math.PI;
      this.particles.push({
        x: this.ship.x + Math.cos(back) * 14,
        y: this.ship.y + Math.sin(back) * 14,
        vx: Math.cos(back) * 60 + (Math.random() - 0.5) * 30,
        vy: Math.sin(back) * 60 + (Math.random() - 0.5) * 30,
        life: 0.5,
      });
    } else {
      sounds.stopThrust();
    }
    for (const particle of this.particles) {
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);

    this.updateInteractions(dt);
    this.updateHazards(dt);
    this.updateShards(dt);

    // Camera follows the ship.
    this.camera.x = this.ship.x;
    this.camera.y = this.ship.y;

    // Stranded: no fuel, barely moving, nowhere to dock.
    if (this.ship.fuel <= 0 && this.ship.speed < 5) {
      const station = this.currentSystem().station;
      const nearStation = station
        && Math.hypot(this.ship.x - station.x, this.ship.y - station.y) < 160;
      if (!nearStation) {
        this.state = 'stranded';
        sounds.alarm();
      }
    }
  }

  updateInteractions(dt) {
    const system = this.currentSystem();
    const ship = this.ship;
    this.prompt = '';

    // Nearest unscanned planet in scan range.
    let nearest = null;
    let nearestDist = Infinity;
    for (const planet of system.planets) {
      const pos = planetPosition(planet, this.missionTime);
      const dist = Math.hypot(pos.x - ship.x, pos.y - ship.y) - planet.radius;
      if (dist < nearestDist) {
        nearestDist = dist;
        nearest = planet;
      }
    }
    // A scan in progress latches on: it keeps going a little further out,
    // and progress fades instead of vanishing when the ship is knocked away.
    const latchRange = this.scanProgress > 0 ? CONFIG.scanRange * 1.4 : CONFIG.scanRange;
    const autoScan = this.autopilot && this.autopilot.planet === nearest
      && nearestDist < latchRange;
    const scanning = nearest && !nearest.scanned && nearestDist < latchRange
      && (input.held('e') || autoScan);
    if (nearest && !nearest.scanned && nearestDist < latchRange) {
      this.scanTarget = nearest;
      if (scanning) {
        // Ride the planet's orbit while scanning, so it cannot drift away:
        // blend the ship's velocity toward the planet's orbital velocity.
        const pos = planetPosition(nearest, this.missionTime);
        const ang = Math.atan2(pos.y, pos.x);
        const pvx = -Math.sin(ang) * nearest.orbitSpeed * nearest.orbitRadius;
        const pvy = Math.cos(ang) * nearest.orbitSpeed * nearest.orbitRadius;
        const blend = Math.min(1, dt * 3);
        this.ship.vx += (pvx - this.ship.vx) * blend;
        this.ship.vy += (pvy - this.ship.vy) * blend;
        this.scanProgress += dt / CONFIG.scanSeconds;
        const second = Math.floor(this.missionTime * 4);
        if (second !== this.lastTickSecond) {
          this.lastTickSecond = second;
          sounds.scanTick(this.scanProgress);
        }
        if (this.scanProgress >= 1) {
          nearest.scanned = true;
          this.scanProgress = 0;
          this.scanTarget = null;
          this.journal.planetsScanned++;
          sounds.scanDone();
          this.journal.add(
            `Scanned ${nearest.name} (${nearest.label}): ${nearest.blurb} Ore ${'⬡'.repeat(nearest.ore)} Ice ${'❄'.repeat(nearest.ice)}.`,
            'find',
          );
        }
      } else {
        this.scanProgress = Math.max(0, this.scanProgress - dt * 0.5);
        this.prompt = `Hold E to scan ${nearest.name} — ${nearest.label}`;
      }
    } else {
      this.scanTarget = null;
      this.scanProgress = Math.max(0, this.scanProgress - dt * 0.5);
    }

    // Relic recovery.
    if (system.relicSite && !system.relicSite.recovered) {
      const dist = Math.hypot(system.relicSite.x - ship.x, system.relicSite.y - ship.y);
      if (dist < 110) {
        this.prompt = `Press E to recover ${system.relicSite.name}`;
        if (input.pressed('e')) {
          system.relicSite.recovered = true;
          ship.stow('relic', 1);
          this.journal.relicsFound++;
          sounds.relic();
          this.journal.add(`Recovered ${system.relicSite.name} — it hums with old starlight.`, 'find');
        }
      }
    }

    // Station docking.
    if (system.station) {
      const dist = Math.hypot(system.station.x - ship.x, system.station.y - ship.y);
      if (dist < 130) {
        this.prompt = `Press E to dock at ${system.station.name} — sell, refuel, repair`;
        if (input.pressed('e')) this.dockAt(system.station);
      }
    }

    // Collisions with planets: bounce off, take a knock.
    for (const planet of system.planets) {
      const pos = planetPosition(planet, this.missionTime);
      const dx = ship.x - pos.x;
      const dy = ship.y - pos.y;
      const dist = Math.hypot(dx, dy);
      const minDist = planet.radius + CONFIG.shipRadius;
      if (dist < minDist && dist > 0) {
        ship.x = pos.x + (dx / dist) * minDist;
        ship.y = pos.y + (dy / dist) * minDist;
        const into = (ship.vx * dx + ship.vy * dy) / dist;
        if (into < 0) {
          ship.vx -= (dx / dist) * into * 1.6;
          ship.vy -= (dy / dist) * into * 1.6;
          if (ship.damage(4)) this.onDestroyed();
          else sounds.thud();
        }
      }
    }

    // The star burns: keep clear.
    const starDist = Math.hypot(ship.x, ship.y);
    const starMin = system.starRadius + CONFIG.shipRadius + 10;
    if (starDist < starMin && starDist > 0) {
      ship.x = (ship.x / starDist) * starMin;
      ship.y = (ship.y / starDist) * starMin;
      ship.vx *= -0.4;
      ship.vy *= -0.4;
      if (ship.damage(12)) this.onDestroyed();
      else sounds.thud();
    }
  }

  updateHazards(dt) {
    // Asteroid collisions.
    const system = this.currentSystem();
    for (const rock of system.asteroids) {
      if (!rock.alive) continue;
      const pos = asteroidPosition(rock, this.missionTime);
      const dx = this.ship.x - pos.x;
      const dy = this.ship.y - pos.y;
      const dist = Math.hypot(dx, dy);
      const minDist = rock.radius + CONFIG.shipRadius;
      if (dist < minDist && dist > 0) {
        this.ship.x = pos.x + (dx / dist) * minDist;
        this.ship.y = pos.y + (dy / dist) * minDist;
        const into = (this.ship.vx * dx + this.ship.vy * dy) / dist;
        if (into < 0) {
          this.ship.vx -= (dx / dist) * into * (1 + CONFIG.asteroidBounce);
          this.ship.vy -= (dy / dist) * into * (1 + CONFIG.asteroidBounce);
          if (this.ship.damage(CONFIG.asteroidHitDamage)) {
            this.onDestroyed();
            return;
          }
          sounds.thud();
          this.journal.add('Asteroid strike — hull took a hit.', 'warn');
        }
      }
    }

    // Solar flares: warning, then damage, then calm.
    this.flareTimer -= dt;
    if (this.flareState === 'calm' && this.flareTimer <= 0) {
      this.flareState = 'warn';
      this.flareTimer = CONFIG.flareWarnSeconds;
      this.journal.add('Solar flare warning — find shelter or ride it out.', 'warn');
      sounds.alarm();
    } else if (this.flareState === 'warn' && this.flareTimer <= 0) {
      this.flareState = 'active';
      this.flareTimer = CONFIG.flareActiveSeconds;
    } else if (this.flareState === 'active') {
      if (this.flareTimer <= 0) {
        this.flareState = 'calm';
        this.flareTimer = CONFIG.flareMinGapSeconds
          + Math.random() * (CONFIG.flareMaxGapSeconds - CONFIG.flareMinGapSeconds);
        this.journal.add('The flare has passed. Skies are clear.');
      } else if (this.ship.damage(CONFIG.flareHullPerSecond * dt)) {
        this.onDestroyed();
      }
    }
  }

  updateShards(dt) {
    for (const shard of this.shards) {
      shard.x += shard.vx * dt;
      shard.y += shard.vy * dt;
      shard.life -= dt;
      const dx = this.ship.x - shard.x;
      const dy = this.ship.y - shard.y;
      const dist = Math.hypot(dx, dy);
      // The scoop tractor pulls nearby shards toward the ship.
      if (dist < 170 && dist > 1) {
        shard.vx += (dx / dist) * 160 * dt;
        shard.vy += (dy / dist) * 160 * dt;
      }
      if (dist < CONFIG.collectRange) {
        const stowed = this.ship.stow(shard.kind, shard.amount);
        if (stowed > 0) {
          shard.life = 0;
          sounds.pickup();
          if (shard.kind === 'ice') {
            // Ice can be cracked for emergency fuel.
            this.ship.fuel = Math.min(CONFIG.shipMaxFuel, this.ship.fuel + 2);
          }
        }
      }
    }
    this.shards = this.shards.filter((s) => s.life > 0);
  }

  onDestroyed() {
    this.state = 'gameover';
    sounds.stopThrust();
    this.journal.add('The Ember Reach is lost. The expedition ends here.', 'warn');
  }

  // ---- drawing -------------------------------------------------------------

  draw() {
    if (this.state === 'title') {
      renderer.drawTitle(this);
    } else if (this.state === 'map') {
      renderer.drawGalaxyMap(this);
    } else if (this.state === 'paused') {
      renderer.drawSystem(this);
      renderer.drawHud(this);
      renderer.drawPaused();
    } else if (this.state === 'gameover') {
      renderer.clear();
      renderer.drawGameOver(this);
    } else if (this.state === 'victory') {
      renderer.clear();
      renderer.drawVictory(this);
    } else if (this.state === 'stranded') {
      renderer.clear();
      renderer.drawStranded(this);
    } else {
      renderer.clear();
      renderer.drawStarfield(this.camera, this.missionTime);
      renderer.drawSystem(this);
      renderer.drawHud(this);
    }
  }

  /** Test hook: place the ship somewhere. The game itself never calls this. */
  debugWarp(systemIndex, x, y) {
    this.systemIndex = systemIndex;
    this.ship.x = x;
    this.ship.y = y;
    this.ship.vx = 0;
    this.ship.vy = 0;
    this.camera.x = x;
    this.camera.y = y;
    this.autopilot = null;
    this.state = 'playing';
  }
}

const game = new Game();

// A small handle for automated play-testing: state, and a warp for screenshots.
window.__ember = {
  game,
  version: '1.0.0',
  state() {
    return {
      state: game.state,
      system: game.currentSystem().name,
      ship: { x: game.ship.x, y: game.ship.y, fuel: game.ship.fuel, hull: game.ship.hull },
      cargo: { ...game.ship.cargo },
      credits: game.ship.credits,
      scanned: game.journal.planetsScanned,
      relics: game.journal.relicsFound,
      score: game.score(),
      shards: game.shards.length,
      log: game.journal.entries.map((e) => e.text),
      planets: game.currentSystem().planets.map((p) => {
        const pos = planetPosition(p, game.missionTime);
        return { name: p.name, x: pos.x, y: pos.y, radius: p.radius, scanned: p.scanned };
      }),
      asteroids: game.currentSystem().asteroids.filter((a) => a.alive).map((a) => {
        const pos = asteroidPosition(a, game.missionTime);
        return { x: pos.x, y: pos.y, radius: a.radius };
      }),
      station: game.currentSystem().station,
      relicSite: game.currentSystem().relicSite,
      flare: game.flareState,
    };
  },
};

let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  try {
    game.update(dt);
    game.draw();
  } catch (err) {
    // Never let one frame kill the game: log it and keep flying.
    console.error('Ember Reach frame error:', err);
  }
  input.endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
