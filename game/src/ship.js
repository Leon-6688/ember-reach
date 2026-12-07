// ship.js — the survey ship: Newtonian flight, fuel, hull and cargo.
// Nothing here knows about the screen; it only moves and spends.

import { CONFIG } from './config.js';

export class Ship {
  constructor() {
    this.reset();
  }

  reset() {
    this.x = 340;
    this.y = -140; // parked just off Meridian Gate
    this.vx = 0;
    this.vy = 0;
    this.angle = -Math.PI / 2; // nose up
    this.fuel = CONFIG.shipMaxFuel;
    this.hull = CONFIG.shipMaxHull;
    this.credits = 40; // a small starting stake
    this.cargo = { ore: 0, ice: 0, relic: 0 };
    this.cargoUsed = 0;
    this.thrusting = false;
    this.braking = false;
    this.turning = 0; // -1 left, 0 none, +1 right
    this.alive = true;
    this.invulnerableSeconds = 0; // brief grace after a hard hit
  }

  get speed() {
    return Math.hypot(this.vx, this.vy);
  }

  get cargoFree() {
    return CONFIG.shipMaxCargo - this.cargoUsed;
  }

  /** Spend fuel, never below zero. Returns what was actually spent. */
  spendFuel(amount) {
    const spent = Math.min(this.fuel, amount);
    this.fuel -= spent;
    return spent;
  }

  /** True when the hold has room for `amount` more units. */
  canStow(amount) {
    return this.cargoFree >= amount;
  }

  /** Add cargo of one kind; returns how many units actually fit. */
  stow(kind, amount) {
    const room = Math.min(amount, this.cargoFree);
    if (room > 0) {
      this.cargo[kind] += room;
      this.cargoUsed += room;
    }
    return room;
  }

  /** Sell everything in the hold at station prices. Returns credits earned. */
  sellAll(prices) {
    let earned = 0;
    for (const kind of Object.keys(this.cargo)) {
      if (kind === 'relic') continue; // relics are the mission, not merchandise
      earned += this.cargo[kind] * prices[kind];
      this.cargoUsed -= this.cargo[kind];
      this.cargo[kind] = 0;
    }
    this.credits += earned;
    return earned;
  }

  /** Lose hull; returns true when the ship is destroyed. */
  damage(amount) {
    if (this.invulnerableSeconds > 0 || !this.alive) return false;
    this.hull = Math.max(0, this.hull - amount);
    this.invulnerableSeconds = 1.2;
    if (this.hull <= 0) {
      this.alive = false;
      return true;
    }
    return false;
  }

  /** One physics step, dt in seconds. */
  step(dt, controls) {
    if (!this.alive) return;
    if (this.invulnerableSeconds > 0) this.invulnerableSeconds -= dt;

    this.turning = controls.turn;
    this.angle += controls.turn * CONFIG.shipTurnRate * dt;

    this.thrusting = controls.thrust && this.fuel > 0;
    if (this.thrusting) {
      this.vx += Math.cos(this.angle) * CONFIG.shipThrust * dt;
      this.vy += Math.sin(this.angle) * CONFIG.shipThrust * dt;
      this.spendFuel(CONFIG.fuelBurnThrust * dt);
    }

    this.braking = controls.brake;
    if (controls.brake) {
      const speed = this.speed;
      if (speed > 0) {
        const drop = Math.min(speed, CONFIG.shipBrake * dt);
        this.vx -= (this.vx / speed) * drop;
        this.vy -= (this.vy / speed) * drop;
      }
    }

    // Gentle drag keeps drift controllable without killing the feel.
    const drag = Math.pow(0.995, dt * 60);
    this.vx *= drag;
    this.vy *= drag;

    // Cap top speed.
    const speed = this.speed;
    if (speed > CONFIG.shipMaxSpeed) {
      this.vx = (this.vx / speed) * CONFIG.shipMaxSpeed;
      this.vy = (this.vy / speed) * CONFIG.shipMaxSpeed;
    }

    this.x += this.vx * dt;
    this.y += this.vy * dt;

    // Life support always sips fuel.
    this.spendFuel(CONFIG.fuelIdleDrain * dt);
  }

  /** Point the nose at a target and thrust toward it (autopilot). */
  autopilotStep(dt, targetX, targetY) {
    const dx = targetX - this.x;
    const dy = targetY - this.y;
    const dist = Math.hypot(dx, dy);
    const wantAngle = Math.atan2(dy, dx);
    let diff = wantAngle - this.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;

    const controls = { turn: 0, thrust: false, brake: false };
    if (Math.abs(diff) > 0.12) {
      controls.turn = diff > 0 ? 1 : -1;
    }
    // Ease off as we arrive, and brake hard when close.
    if (dist > 120) {
      controls.thrust = Math.abs(diff) < 0.9 && this.fuel > 0;
    } else if (dist > 40) {
      controls.thrust = Math.abs(diff) < 0.5 && this.speed < 90 && this.fuel > 0;
    } else {
      controls.brake = this.speed > 25;
    }
    this.step(dt, controls);
    return dist;
  }
}
