// render.js — everything the player sees: the starfield, the system, the
// ship, the HUD, the galaxy map and every screen state. It only draws; the
// game loop in main.js decides what is true.

import { CONFIG, PLANET_TYPES } from './config.js';
import { planetPosition, asteroidPosition } from './world.js';

const TAU = Math.PI * 2;

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = CONFIG.viewWidth;
    this.height = CONFIG.viewHeight;
    // A fixed field of background stars, so the sky never flickers.
    this.stars = [];
    let seed = 1234567;
    const next = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 220; i++) {
      this.stars.push({
        x: next() * this.width * 1.6,
        y: next() * this.height * 1.6,
        r: 0.4 + next() * 1.5,
        tw: next() * TAU,
        depth: 0.25 + next() * 0.75,
      });
    }
  }

  // ---- coordinate helpers -------------------------------------------------

  /** World point -> screen point, given the camera. */
  toScreen(cam, x, y) {
    return {
      x: (x - cam.x) * cam.zoom + this.width / 2,
      y: (y - cam.y) * cam.zoom + this.height / 2,
    };
  }

  /** Screen point -> world point. */
  toWorld(cam, sx, sy) {
    return {
      x: (sx - this.width / 2) / cam.zoom + cam.x,
      y: (sy - this.height / 2) / cam.zoom + cam.y,
    };
  }

  clear() {
    const ctx = this.ctx;
    ctx.fillStyle = '#05070f';
    ctx.fillRect(0, 0, this.width, this.height);
  }

  // ---- the system view ----------------------------------------------------

  drawStarfield(cam, timeSeconds) {
    const ctx = this.ctx;
    for (const star of this.stars) {
      // Parallax: far stars barely move with the camera.
      const px = (((star.x - cam.x * star.depth * 0.12) % (this.width * 1.6)) + this.width * 1.6) % (this.width * 1.6) - this.width * 0.3;
      const py = (((star.y - cam.y * star.depth * 0.12) % (this.height * 1.6)) + this.height * 1.6) % (this.height * 1.6) - this.height * 0.3;
      const alpha = 0.35 + 0.4 * (0.5 + 0.5 * Math.sin(timeSeconds * 0.8 + star.tw));
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#dfe8ff';
      ctx.beginPath();
      ctx.arc(px, py, star.r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawSystem(game) {
    const ctx = this.ctx;
    const cam = game.camera;
    const system = game.currentSystem();
    const time = game.missionTime;

    // Orbit rings, faint, so routes read at a glance.
    ctx.strokeStyle = 'rgba(160, 190, 255, 0.13)';
    ctx.lineWidth = 1;
    for (const planet of system.planets) {
      const c = this.toScreen(cam, 0, 0);
      ctx.beginPath();
      ctx.arc(c.x, c.y, planet.orbitRadius * cam.zoom, 0, TAU);
      ctx.stroke();
    }

    // The star, glowing.
    const star = this.toScreen(cam, 0, 0);
    const starR = system.starRadius * cam.zoom;
    const glow = ctx.createRadialGradient(star.x, star.y, starR * 0.2, star.x, star.y, starR * 3.2);
    glow.addColorStop(0, system.starColor);
    glow.addColorStop(0.25, system.starColor + '55');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(star.x, star.y, starR * 3.2, 0, TAU);
    ctx.fill();
    ctx.fillStyle = system.starColor;
    ctx.beginPath();
    ctx.arc(star.x, star.y, starR, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(star.x - starR * 0.25, star.y - starR * 0.25, starR * 0.55, 0, TAU);
    ctx.fill();
    this.label(star.x, star.y + starR + 18, system.name.toUpperCase() + ' STAR', '#ffd27a', 12);

    // Planets.
    for (const planet of system.planets) {
      const pos = planetPosition(planet, time);
      const p = this.toScreen(cam, pos.x, pos.y);
      const r = planet.radius * cam.zoom;
      if (r < 2) continue;
      const spec = PLANET_TYPES[planet.type];
      const grad = ctx.createRadialGradient(p.x - r * 0.3, p.y - r * 0.3, r * 0.1, p.x, p.y, r);
      grad.addColorStop(0, spec.glow);
      grad.addColorStop(0.55, spec.color);
      grad.addColorStop(1, '#0a0d18');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, TAU);
      ctx.fill();
      // Atmosphere rim for scanned worlds, dashed ring for unscanned ones.
      ctx.lineWidth = planet.scanned ? 2 : 1.5;
      ctx.strokeStyle = planet.scanned ? 'rgba(140, 255, 170, 0.9)' : 'rgba(190, 210, 255, 0.55)';
      ctx.setLineDash(planet.scanned ? [] : [6, 6]);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 5, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      if (r > 14) {
        this.label(p.x, p.y + r + 16, planet.scanned ? `✓ ${planet.name}` : planet.name, planet.scanned ? '#8cffb0' : '#dfe8ff', 12);
        if (!planet.scanned && r > 22) {
          this.label(p.x, p.y + r + 32, planet.label, '#8fa3c8', 10);
        }
      }
    }

    // Asteroids.
    for (const rock of system.asteroids) {
      if (!rock.alive) continue;
      const pos = asteroidPosition(rock, time);
      const p = this.toScreen(cam, pos.x, pos.y);
      const r = rock.radius * cam.zoom;
      if (r < 1.5) continue;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(rock.spinAngle + rock.spin * time);
      ctx.fillStyle = '#8a7f74';
      ctx.strokeStyle = '#5d554c';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      const n = 7;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU;
        const rr = r * (0.75 + 0.25 * Math.sin(i * 2.7 + rock.id.length));
        if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Relic anomaly.
    if (system.relicSite && !system.relicSite.recovered) {
      const p = this.toScreen(cam, system.relicSite.x, system.relicSite.y);
      const pulse = 1 + 0.25 * Math.sin(time * 3);
      ctx.strokeStyle = 'rgba(255, 215, 120, 0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 26 * pulse * cam.zoom, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = '#ffd778';
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('◆', p.x, p.y + 7);
      this.label(p.x, p.y + 34, 'ANOMALY — something old is here', '#ffd778', 11);
    }

    // Station.
    if (system.station) {
      const p = this.toScreen(cam, system.station.x, system.station.y);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.sin(time * 0.2) * 0.1);
      ctx.fillStyle = '#c8d4e8';
      ctx.strokeStyle = '#7e93b8';
      ctx.lineWidth = 2;
      ctx.fillRect(-34 * cam.zoom, -8 * cam.zoom, 68 * cam.zoom, 16 * cam.zoom);
      ctx.strokeRect(-34 * cam.zoom, -8 * cam.zoom, 68 * cam.zoom, 16 * cam.zoom);
      ctx.beginPath();
      ctx.arc(0, 0, 12 * cam.zoom, 0, TAU);
      ctx.fillStyle = '#3f5a86';
      ctx.fill();
      ctx.restore();
      this.label(p.x, p.y + 34, '⛽ ' + system.station.name.toUpperCase(), '#9fd8ef', 12);
    }

    // Drifting cargo shards.
    for (const shard of game.shards) {
      const p = this.toScreen(cam, shard.x, shard.y);
      ctx.fillStyle = shard.kind === 'ice' ? '#bfe9ff' : '#ffb37a';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5 * cam.zoom + 2, 0, TAU);
      ctx.fill();
    }

    // Ship, particles, autopilot line, scan ring.
    this.drawShip(game);
    this.drawScan(game);
  }

  drawShip(game) {
    const ctx = this.ctx;
    const ship = game.ship;
    const cam = game.camera;
    const p = this.toScreen(cam, ship.x, ship.y);
    const blink = ship.invulnerableSeconds > 0 && Math.floor(game.missionTime * 12) % 2 === 0;
    if (blink) return; // hit flash

    // Engine flame.
    if (ship.thrusting) {
      const back = ship.angle + Math.PI;
      const flameLen = 22 + Math.random() * 14;
      ctx.strokeStyle = '#ffb347';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(p.x + Math.cos(back) * 12, p.y + Math.sin(back) * 12);
      ctx.lineTo(p.x + Math.cos(back) * (12 + flameLen), p.y + Math.sin(back) * (12 + flameLen));
      ctx.stroke();
      ctx.strokeStyle = '#ffe08a';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(p.x + Math.cos(back) * 12, p.y + Math.sin(back) * 12);
      ctx.lineTo(p.x + Math.cos(back) * (12 + flameLen * 0.7), p.y + Math.sin(back) * (12 + flameLen * 0.7));
      ctx.stroke();
    }

    // Engine exhaust particles.
    for (const particle of game.particles) {
      const pp = this.toScreen(cam, particle.x, particle.y);
      ctx.globalAlpha = Math.max(0, particle.life * 1.6);
      ctx.fillStyle = '#ffb347';
      ctx.beginPath();
      ctx.arc(pp.x, pp.y, 2.5, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Hull: a long-nose survey ship, unmistakable at any zoom.
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(ship.angle);
    ctx.fillStyle = '#e8eefc';
    ctx.strokeStyle = '#5f7396';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(-10, -11);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-10, 11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#58c8f8';
    ctx.beginPath();
    ctx.arc(6, 0, 3.5, 0, TAU);
    ctx.fill();
    ctx.restore();

    // Autopilot guide line.
    if (game.autopilot) {
      const t = this.toScreen(cam, game.autopilot.x, game.autopilot.y);
      ctx.strokeStyle = 'rgba(120, 220, 255, 0.5)';
      ctx.setLineDash([8, 8]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(t.x, t.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(120, 220, 255, 0.9)';
      ctx.beginPath();
      ctx.arc(t.x, t.y, 10, 0, TAU);
      ctx.stroke();
    }
  }

  drawScan(game) {
    const ctx = this.ctx;
    if (!game.scanTarget) return;
    const cam = game.camera;
    const pos = planetPosition(game.scanTarget, game.missionTime);
    const p = this.toScreen(cam, pos.x, pos.y);
    const r = (game.scanTarget.radius + 26) * cam.zoom;
    ctx.strokeStyle = 'rgba(140, 255, 170, 0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = '#8cffb0';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, -Math.PI / 2, -Math.PI / 2 + TAU * game.scanProgress);
    ctx.stroke();
    this.label(p.x, p.y - r - 12, `SCANNING ${game.scanTarget.name.toUpperCase()} — ${Math.round(game.scanProgress * 100)}%`, '#8cffb0', 12);
  }

  label(x, y, text, color, size) {
    // World labels never draw over the HUD top bar or off the screen edge.
    if (y < 74 || y > this.height - 6 || x < 30 || x > this.width - 30) return;
    const ctx = this.ctx;
    ctx.font = `${size}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }

  // ---- HUD ----------------------------------------------------------------

  bar(x, y, w, h, fraction, fill, labelText) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(10, 16, 32, 0.72)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = fill;
    ctx.fillRect(x + 1, y + 1, (w - 2) * Math.max(0, Math.min(1, fraction)), h - 2);
    ctx.strokeStyle = 'rgba(200, 220, 255, 0.5)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, w, h);
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'left';
    // Dark outline keeps the label readable over its own fill colour.
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(5, 10, 24, 0.9)';
    ctx.strokeText(labelText, x + 6, y + h - 5);
    ctx.fillStyle = '#e8eefc';
    ctx.fillText(labelText, x + 6, y + h - 5);
  }

  drawHud(game) {
    const ctx = this.ctx;
    const ship = game.ship;
    const W = this.width;

    // Top bar.
    ctx.fillStyle = 'rgba(5, 10, 24, 0.78)';
    ctx.fillRect(0, 0, W, 64);
    ctx.fillStyle = 'rgba(120, 160, 255, 0.35)';
    ctx.fillRect(0, 64, W, 1);
    ctx.font = 'bold 17px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd27a';
    ctx.fillText('EMBER REACH', 16, 26);
    ctx.font = '11px sans-serif';
    ctx.fillStyle = '#8fa3c8';
    ctx.fillText(game.currentSystem().name.toUpperCase(), 16, 45);

    this.bar(190, 14, 170, 18, ship.fuel / CONFIG.shipMaxFuel,
      ship.fuel < 25 ? '#ff5d5d' : '#58c8f8', `FUEL ${Math.floor(ship.fuel)}`);
    this.bar(190, 38, 170, 18, ship.hull / CONFIG.shipMaxHull,
      ship.hull < 30 ? '#ff5d5d' : '#7ddb8a', `HULL ${Math.floor(ship.hull)}`);
    this.bar(380, 14, 170, 18, ship.cargoUsed / CONFIG.shipMaxCargo,
      '#ffb37a', `CARGO ${ship.cargoUsed}/${CONFIG.shipMaxCargo}  ·  ⬡${ship.cargo.ore} ore  ❄${ship.cargo.ice} ice`);
    this.bar(380, 38, 170, 18, game.journal.planetsScanned / CONFIG.winSurveyPlanets,
      '#b3a9ef', `SURVEY ${game.journal.planetsScanned}/${CONFIG.winSurveyPlanets}  ·  ◆ ${game.journal.relicsFound}/${CONFIG.winRelics}`);

    // Credits + clock, right side.
    ctx.textAlign = 'right';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillStyle = '#ffd27a';
    ctx.fillText(`₡ ${ship.credits}`, W - 16, 28);
    ctx.font = '12px sans-serif';
    ctx.fillStyle = '#dfe8ff';
    const mins = Math.floor(game.missionTime / 60);
    const secs = Math.floor(game.missionTime % 60);
    ctx.fillText(`T+ ${mins}:${String(secs).padStart(2, '0')}   SCORE ${game.score()}`, W - 16, 48);

    // Objectives, top right under the bar.
    const objectives = game.journal.objectives();
    ctx.textAlign = 'left';
    ctx.font = '12px sans-serif';
    let oy = 84;
    ctx.fillStyle = 'rgba(5, 10, 24, 0.66)';
    ctx.fillRect(W - 268, 72, 252, 22 + objectives.length * 20);
    ctx.fillStyle = '#ffd27a';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('MISSION — THE EMBER SURVEY', W - 256, 88);
    ctx.font = '12px sans-serif';
    objectives.forEach((obj, i) => {
      const done = obj.label === 'Dock at Meridian Gate'
        ? game.dockedHome
        : obj.done >= obj.total;
      ctx.fillStyle = done ? '#8cffb0' : '#dfe8ff';
      ctx.fillText(
        `${done ? '✓' : '○'} ${obj.label}  ${obj.done}/${obj.total}`,
        W - 256, 108 + i * 20,
      );
    });

    // Captain's log, bottom left (ends above the controls hint line).
    const log = game.journal.entries;
    const logH = 24 + log.length * 20;
    const logTop = this.height - 34 - logH;
    ctx.fillStyle = 'rgba(5, 10, 24, 0.66)';
    ctx.fillRect(12, logTop, 470, logH);
    ctx.font = 'bold 12px sans-serif';
    ctx.fillStyle = '#ffd27a';
    ctx.fillText('CAPTAIN’S LOG', 24, logTop + 15);
    ctx.font = '12px sans-serif';
    log.forEach((entry, i) => {
      ctx.fillStyle = entry.kind === 'warn' ? '#ff9a7a'
        : entry.kind === 'find' ? '#8cffb0'
        : entry.kind === 'sale' ? '#ffd27a' : '#c8d4e8';
      ctx.fillText(`› ${entry.text}`, 24, logTop + 35 + i * 20);
    });

    // Controls hint, bottom centre.
    ctx.textAlign = 'center';
    ctx.font = '11px sans-serif';
    ctx.fillStyle = 'rgba(200, 215, 240, 0.75)';
    ctx.fillText('W thrust · A/D turn · S brake · SPACE mining pulse · E scan / dock · M galaxy map · click to autopilot · wheel zoom · P pause · N sound', W / 2, this.height - 8);

    // Interaction prompt, centre bottom.
    if (game.prompt) {
      ctx.font = 'bold 15px sans-serif';
      const tw = ctx.measureText(game.prompt).width;
      ctx.fillStyle = 'rgba(5, 10, 24, 0.8)';
      ctx.fillRect(W / 2 - tw / 2 - 14, this.height - 108, tw + 28, 30);
      ctx.fillStyle = '#8cffb0';
      ctx.fillText(game.prompt, W / 2, this.height - 88);
    }

    // Flare warning.
    if (game.flareState === 'warn' || game.flareState === 'active') {
      const active = game.flareState === 'active';
      ctx.font = 'bold 16px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = active ? '#ff5d5d' : '#ffb37a';
      ctx.fillText(
        active ? '⚠ SOLAR FLARE — HULL TAKING DAMAGE — DOCK TO SHELTER ⚠'
          : `⚠ SOLAR FLARE INCOMING — ${Math.ceil(game.flareTimer)}s ⚠`,
        W / 2, 92,
      );
    }

    // Jump flash.
    if (game.jumpFlash > 0) {
      ctx.fillStyle = `rgba(180, 220, 255, ${Math.min(0.85, game.jumpFlash)})`;
      ctx.fillRect(0, 0, W, this.height);
    }

    this.drawRadar(game);
  }

  /** Small system radar, bottom right: planets, station, relic, ship. */
  drawRadar(game) {
    const ctx = this.ctx;
    const size = 150;
    const x0 = this.width - size - 14;
    const y0 = this.height - size - 30;
    const range = 3200; // world units across the radar
    const toRadar = (wx, wy) => ({
      x: x0 + size / 2 + (wx / range) * size,
      y: y0 + size / 2 + (wy / range) * size,
    });
    ctx.fillStyle = 'rgba(5, 10, 24, 0.66)';
    ctx.fillRect(x0, y0, size, size);
    ctx.strokeStyle = 'rgba(160, 190, 255, 0.5)';
    ctx.strokeRect(x0, y0, size, size);
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#8fa3c8';
    ctx.fillText('SYSTEM RADAR', x0 + 4, y0 + 12);

    const system = game.currentSystem();
    const star = toRadar(0, 0);
    ctx.fillStyle = system.starColor;
    ctx.beginPath();
    ctx.arc(star.x, star.y, 4, 0, TAU);
    ctx.fill();
    for (const planet of system.planets) {
      const pos = planetPosition(planet, game.missionTime);
      const p = toRadar(pos.x, pos.y);
      ctx.fillStyle = planet.scanned ? '#8cffb0' : '#dfe8ff';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.5, 0, TAU);
      ctx.fill();
    }
    if (system.station) {
      const p = toRadar(system.station.x, system.station.y);
      ctx.fillStyle = '#58c8f8';
      ctx.fillRect(p.x - 3, p.y - 3, 6, 6);
    }
    if (system.relicSite && !system.relicSite.recovered) {
      const p = toRadar(system.relicSite.x, system.relicSite.y);
      ctx.fillStyle = '#ffd778';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('◆', p.x, p.y + 4);
    }
    const shipP = toRadar(game.ship.x, game.ship.y);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(shipP.x, shipP.y, 3, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath();
    ctx.arc(shipP.x, shipP.y, 6, 0, TAU);
    ctx.stroke();
  }

  // ---- galaxy map ---------------------------------------------------------

  drawGalaxyMap(game) {
    const ctx = this.ctx;
    const W = this.width;
    const H = this.height;
    ctx.fillStyle = 'rgba(3, 6, 16, 0.92)';
    ctx.fillRect(0, 0, W, H);

    ctx.textAlign = 'center';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillStyle = '#ffd27a';
    ctx.fillText('GALAXY MAP — THE EMBER REACH', W / 2, 64);
    ctx.font = '13px sans-serif';
    ctx.fillStyle = '#c8d4e8';
    ctx.fillText('Click a connected system to jump there  ·  each jump burns 25 fuel  ·  M or Esc to close', W / 2, 90);

    // Map area: 1000 x 620 world units mapped onto the screen.
    const mapW = 1000;
    const mapH = 560;
    const ox = (W - mapW) / 2;
    const oy = 110;
    const toMap = (mx, my) => ({ x: ox + mx, y: oy + my });

    // Lanes.
    ctx.strokeStyle = 'rgba(140, 180, 255, 0.4)';
    ctx.lineWidth = 2;
    for (const [a, b] of game.galaxy.lanes) {
      const pa = toMap(game.galaxy.systems[a].mapX, game.galaxy.systems[a].mapY);
      const pb = toMap(game.galaxy.systems[b].mapX, game.galaxy.systems[b].mapY);
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.stroke();
    }

    // Systems.
    game.galaxy.systems.forEach((system, i) => {
      const p = toMap(system.mapX, system.mapY);
      const here = i === game.systemIndex;
      const reachable = game.canJumpTo(i);
      const r = 26;
      const glow = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, r * 2.2);
      glow.addColorStop(0, system.starColor);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * 2.2, 0, TAU);
      ctx.fill();
      ctx.fillStyle = system.starColor;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * 0.55, 0, TAU);
      ctx.fill();
      ctx.lineWidth = here ? 3 : 1.5;
      ctx.strokeStyle = here ? '#ffffff' : reachable ? '#8cffb0' : 'rgba(200, 220, 255, 0.45)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, TAU);
      ctx.stroke();

      ctx.font = 'bold 14px sans-serif';
      ctx.fillStyle = '#e8eefc';
      ctx.fillText(system.name.toUpperCase(), p.x, p.y + r + 22);
      const scanned = system.planets.filter((pl) => pl.scanned).length;
      ctx.font = '12px sans-serif';
      ctx.fillStyle = '#8fa3c8';
      ctx.fillText(
        `${scanned}/${system.planets.length} surveyed${system.station ? ' · ⛽ ' + system.station.name : ''}${system.relicSite && !system.relicSite.recovered ? ' · ◆ anomaly' : ''}`,
        p.x, p.y + r + 40,
      );
      if (here) {
        ctx.font = 'bold 12px sans-serif';
        ctx.fillStyle = '#ffffff';
        ctx.fillText('◀ YOU ARE HERE', p.x, p.y - r - 10);
      }
    });

    ctx.font = '13px sans-serif';
    ctx.fillStyle = '#8fa3c8';
    ctx.fillText(`Fuel ${Math.floor(game.ship.fuel)} — a jump costs ${CONFIG.fuelBurnJump}. Survey ${game.journal.planetsScanned}/${CONFIG.winSurveyPlanets} planets, recover ${game.journal.relicsFound}/${CONFIG.winRelics} relics, then dock at Meridian Gate.`, W / 2, H - 26);
  }

  // ---- full-screen states -------------------------------------------------

  panel(title, lines, accent) {
    const ctx = this.ctx;
    const W = this.width;
    const H = this.height;
    ctx.fillStyle = 'rgba(3, 6, 16, 0.88)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.font = 'bold 40px sans-serif';
    ctx.fillStyle = accent;
    ctx.fillText(title, W / 2, 190);
    ctx.font = '16px sans-serif';
    ctx.fillStyle = '#dfe8ff';
    lines.forEach((line, i) => {
      ctx.fillText(line, W / 2, 250 + i * 30);
    });
  }

  drawTitle(game) {
    const ctx = this.ctx;
    this.clear();
    this.drawStarfield({ x: 0, y: 0 }, game.missionTime);
    // A drifting hero ship on the title screen.
    ctx.save();
    ctx.translate(this.width / 2, 300);
    ctx.rotate(-0.5 + Math.sin(game.missionTime * 0.3) * 0.06);
    ctx.scale(3.2, 3.2);
    ctx.fillStyle = '#e8eefc';
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(-10, -11);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-10, 11);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#58c8f8';
    ctx.beginPath();
    ctx.arc(6, 0, 3.5, 0, TAU);
    ctx.fill();
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.font = 'bold 64px sans-serif';
    ctx.fillStyle = '#ffd27a';
    ctx.fillText('EMBER REACH', this.width / 2, 150);
    ctx.font = '19px sans-serif';
    ctx.fillStyle = '#dfe8ff';
    ctx.fillText('A deep-space survey expedition across six star systems', this.width / 2, 195);
    ctx.font = '15px sans-serif';
    ctx.fillStyle = '#c8d4e8';
    const lines = [
      'Survey all 14 planets. Recover the 3 lost relics. Dock home at Meridian Gate.',
      'Mine asteroids for ore and ice, sell at stations, watch your fuel — the Reach is wide',
      'and the dark between stars is very, very cold.',
      '',
      'W thrust · A/D turn · S brake · SPACE mining pulse · E scan / dock · M galaxy map',
      'Click anywhere in space to set the autopilot · mouse wheel zooms',
    ];
    lines.forEach((line, i) => ctx.fillText(line, this.width / 2, 420 + i * 26));
    if (Math.floor(game.missionTime * 1.4) % 2 === 0) {
      ctx.font = 'bold 20px sans-serif';
      ctx.fillStyle = '#8cffb0';
      ctx.fillText('— press ENTER or click to launch —', this.width / 2, 620);
    }
  }

  drawPaused() {
    this.panel('PAUSED', ['The Reach waits for no one — except right now.', '', 'P or Esc to resume · R to restart the expedition'], '#9fd8ef');
  }

  drawGameOver(game) {
    this.panel('THE SHIP IS LOST', [
      `Hull integrity reached zero in ${game.currentSystem().name}.`,
      `Survey ${game.journal.planetsScanned}/${CONFIG.winSurveyPlanets} · Relics ${game.journal.relicsFound}/${CONFIG.winRelics} · ₡ ${game.ship.credits} earned`,
      '',
      'Press R to fly the expedition again',
    ], '#ff5d5d');
  }

  drawVictory(game) {
    const ctx = this.ctx;
    this.panel('THE EMBER SURVEY IS COMPLETE', [
      `All ${CONFIG.winSurveyPlanets} planets charted, all ${CONFIG.winRelics} relics home, docked at Meridian Gate.`,
      `Final score ${game.score()} — rank: ${game.captainRank()}`,
      `Mission time ${Math.floor(game.missionTime / 60)}:${String(Math.floor(game.missionTime % 60)).padStart(2, '0')} · ₡ ${game.ship.credits} in the hold`,
      '',
      'Press R to fly again — the Reach always has one more secret',
    ], '#8cffb0');
    void ctx;
  }

  drawStranded(game) {
    this.panel('OUT OF FUEL — ADRIFT', [
      'The tanks are dry and the ship is drifting cold.',
      `A rescue tug can tow you home for half your credits (₡ ${Math.floor(game.ship.credits / 2)}).`,
      '',
      'Press R to call the rescue tug',
    ], '#ffb37a');
  }
}
