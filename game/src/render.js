// Bridgewright — rendering: everything the player sees, drawn on one canvas.
// One job: turn the world state into a readable, textured scene. Canvas and CSS
// only; no images, no fonts loaded from the network.

import { WORLD, PALETTE, PHYSICS } from './config.js';

/** Small visual-only particles (dust, splinters) that never touch the physics. */
export class Dust {
  constructor() {
    this.bits = [];
  }

  burst(x, y, color, count = 14, speed = 160) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.3 + Math.random() * 0.7);
      this.bits.push({
        x, y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 60,
        life: 0.5 + Math.random() * 0.5,
        age: 0,
        size: 2 + Math.random() * 4,
        color,
      });
    }
  }

  step(dt) {
    for (const b of this.bits) {
      b.age += dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vy += 500 * dt;
      b.vx *= 0.98;
    }
    this.bits = this.bits.filter((b) => b.age < b.life);
  }

  draw(ctx) {
    for (const b of this.bits) {
      ctx.globalAlpha = Math.max(0, 1 - b.age / b.life);
      ctx.fillStyle = b.color;
      ctx.fillRect(b.x - b.size / 2, b.y - b.size / 2, b.size, b.size);
    }
    ctx.globalAlpha = 1;
  }
}

function lerpColor(c1, c2, t) {
  const a = parseInt(c1.slice(1), 16);
  const b = parseInt(c2.slice(1), 16);
  const r = Math.round(((a >> 16) & 255) + (((b >> 16) & 255) - ((a >> 16) & 255)) * t);
  const g = Math.round(((a >> 8) & 255) + (((b >> 8) & 255) - ((a >> 8) & 255)) * t);
  const bl = Math.round((a & 255) + ((b & 255) - (a & 255)) * t);
  return `rgb(${r},${g},${bl})`;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.dust = new Dust();
    // Pre-rendered speckle texture for the cliffs, drawn once.
    this.speckle = this.makeSpeckle();
  }

  makeSpeckle() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const g = c.getContext('2d');
    for (let i = 0; i < 260; i++) {
      const x = Math.random() * 128;
      const y = Math.random() * 128;
      g.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.08)';
      g.fillRect(x, y, 1 + Math.random() * 3, 1 + Math.random() * 3);
    }
    return c;
  }

  draw(world, ui) {
    const ctx = this.ctx;
    const W = WORLD.width;
    const H = WORLD.height;
    this.drawSky(ctx, W, H, world.time);
    this.drawHills(ctx, W, H);
    this.drawTerrain(ctx, world);
    this.drawBoxes(ctx, world);
    this.drawLinks(ctx, world);
    this.drawParticles(ctx, world);
    this.drawCart(ctx, world);
    this.dust.draw(ctx);
    if (ui.ghost) this.drawGhost(ctx, ui.ghost);
    if (ui.hover) this.drawHover(ctx, ui.hover);
  }

  drawSky(ctx, W, H, time) {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, PALETTE.skyTop);
    grad.addColorStop(0.7, PALETTE.skyBottom);
    grad.addColorStop(1, '#e8e2c8');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    // A slow sun and two drifting clouds, purely decorative.
    const sunX = 1080 + Math.sin(time * 0.02) * 8;
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath();
    ctx.arc(sunX, 90, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (const [cx, cy, s] of [[220, 110, 1], [640, 70, 0.7], [950, 160, 0.85]]) {
      const drift = ((time * 6 + cx) % (W + 240)) - 120;
      ctx.beginPath();
      ctx.ellipse(drift, cy, 52 * s, 16 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(drift + 30 * s, cy + 6, 36 * s, 12 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawHills(ctx, W, H) {
    ctx.fillStyle = PALETTE.hillFar;
    ctx.beginPath();
    ctx.moveTo(0, 520);
    for (let x = 0; x <= W; x += 80) ctx.lineTo(x, 500 + Math.sin(x * 0.008) * 26);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.hillNear;
    ctx.beginPath();
    ctx.moveTo(0, 560);
    for (let x = 0; x <= W; x += 80) ctx.lineTo(x, 545 + Math.sin(x * 0.011 + 2) * 18);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();
  }

  drawTerrain(ctx, world) {
    const g = WORLD.groundY;
    const f = WORLD.gorgeFloorY;
    const { leftEdge, rightEdge } = world.challenge;
    const W = WORLD.width;
    const H = WORLD.height;

    // Cliff bodies.
    ctx.fillStyle = PALETTE.cliff;
    ctx.fillRect(0, g, leftEdge, H - g);
    ctx.fillRect(rightEdge, g, W - rightEdge, H - g);
    // Gorge floor and shadow.
    ctx.fillStyle = PALETTE.gorge;
    ctx.fillRect(leftEdge, f - 8, rightEdge - leftEdge, H - f + 8);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(leftEdge, f - 8, rightEdge - leftEdge, 10);
    // Speckle texture clipped to the cliffs.
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, g, leftEdge, H - g);
    ctx.rect(rightEdge, g, W - rightEdge, H - g);
    ctx.clip();
    for (let x = 0; x < W; x += 128) {
      for (let y = g; y < H; y += 128) ctx.drawImage(this.speckle, x, y);
    }
    ctx.restore();
    // Cliff face shading: the inner faces are darker.
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(leftEdge - 14, g, 14, H - g);
    ctx.fillRect(rightEdge, g, 14, H - g);
    // Grass on top of both plateaus.
    ctx.fillStyle = PALETTE.grass;
    ctx.fillRect(0, g - 6, leftEdge, 12);
    ctx.fillRect(rightEdge, g - 6, W - rightEdge, 12);
    ctx.fillStyle = PALETTE.grassLight;
    ctx.fillRect(0, g - 6, leftEdge, 4);
    ctx.fillRect(rightEdge, g - 6, W - rightEdge, 4);
    // A wooden sign on the left plateau naming the gorge.
    ctx.fillStyle = PALETTE.woodDark;
    ctx.fillRect(70, g - 52, 6, 52);
    ctx.fillStyle = PALETTE.wood;
    ctx.fillRect(28, g - 84, 92, 34);
    ctx.strokeStyle = PALETTE.woodDark;
    ctx.lineWidth = 2;
    ctx.strokeRect(28, g - 84, 92, 34);
    ctx.fillStyle = PALETTE.paper;
    ctx.font = 'bold 12px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('THE GORGE', 74, g - 66);

    // Anchor bolts: steel rings the player builds from.
    for (const a of world.anchors) {
      ctx.fillStyle = PALETTE.steel;
      ctx.beginPath();
      ctx.arc(a.x, a.y, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d7dee3';
      ctx.beginPath();
      ctx.arc(a.x, a.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#39434b';
      ctx.beginPath();
      ctx.arc(a.x, a.y, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawBoxes(ctx, world) {
    // A crate is a filled wooden quad; its edges are links drawn later.
    for (const part of world.parts) {
      if (part.kind !== 'box' || !part.particles) continue;
      const [a, b, c, d] = part.particles;
      ctx.fillStyle = '#c89a5a';
      ctx.strokeStyle = '#8a6b3a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(c.x, c.y);
      ctx.lineTo(d.x, d.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Cross planks so the crate reads as wood, not a flat quad.
      ctx.strokeStyle = 'rgba(107,79,42,0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(c.x, c.y);
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(d.x, d.y);
      ctx.stroke();
    }
  }

  drawLinks(ctx, world) {
    for (const link of world.links) {
      if (link.broken) continue;
      if (link.kind === 'beam') this.drawBeam(ctx, link);
      else if (link.kind === 'rope') this.drawRope(ctx, link);
      else if (link.kind === 'spring') this.drawSpring(ctx, link);
      else if (link.material === 'crate') this.drawCrateEdge(ctx, link);
      else this.drawCartLink(ctx, link);
    }
  }

  drawBeam(ctx, link) {
    const { a, b } = link;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    // Strain colours the wood: pale honey at rest, amber under load, red near snap.
    // Both the stretch and the carried load count — load is what snaps wood.
    const strainT = Math.min(1, link.strain / PHYSICS.beamBreakStrain);
    const loadT = link.breakAtLoad === Infinity ? 0 : Math.min(1, link.load / link.breakAtLoad);
    const t = Math.max(strainT, loadT);
    const fill = lerpColor(PALETTE.wood, '#d9382b', t * t);
    ctx.strokeStyle = fill;
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    // Wood grain: a darker line down the middle, offset to one side.
    ctx.strokeStyle = 'rgba(90,55,20,0.45)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(a.x + nx * 2.5, a.y + ny * 2.5);
    ctx.lineTo(b.x + nx * 2.5, b.y + ny * 2.5);
    ctx.stroke();
    // Hot strain glow: a thin bright line when the beam is close to snapping.
    if (t > 0.55) {
      ctx.strokeStyle = `rgba(255,80,40,${(t - 0.55) * 1.6})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(a.x - nx * 6, a.y - ny * 6);
      ctx.lineTo(b.x - nx * 6, b.y - ny * 6);
      ctx.stroke();
    }
    this.drawRivet(ctx, a);
    this.drawRivet(ctx, b);
  }

  drawRivet(ctx, p) {
    ctx.fillStyle = '#5b3a1a';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8c88f';
    ctx.beginPath();
    ctx.arc(p.x - 1, p.y - 1, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }

  drawRope(ctx, link) {
    const { a, b } = link;
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const slack = Math.max(0, link.rest - len);
    // A rope sags when slack, pulls straight when taut.
    const sag = slack * 0.45 + (link.strain > 0.02 ? 0 : 6);
    ctx.strokeStyle = PALETTE.rope;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.quadraticCurveTo(mx, my + sag, b.x, b.y);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(120,95,50,0.6)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.quadraticCurveTo(mx, my + sag, b.x, b.y);
    ctx.stroke();
    this.drawRivet(ctx, a);
    this.drawRivet(ctx, b);
  }

  drawSpring(ctx, link) {
    const { a, b } = link;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const coils = 7;
    ctx.strokeStyle = PALETTE.spring;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    for (let i = 1; i < coils; i++) {
      const t = i / coils;
      const off = (i % 2 === 0 ? -7 : 7);
      ctx.lineTo(a.x + dx * t + nx * off, a.y + dy * t + ny * off);
    }
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    this.drawRivet(ctx, a);
    this.drawRivet(ctx, b);
  }

  drawCrateEdge(ctx, link) {
    ctx.strokeStyle = '#8a6b3a';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(link.a.x, link.a.y);
    ctx.lineTo(link.b.x, link.b.y);
    ctx.stroke();
  }

  drawCartLink(ctx, link) {
    ctx.strokeStyle = PALETTE.cartWood;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(link.a.x, link.a.y);
    ctx.lineTo(link.b.x, link.b.y);
    ctx.stroke();
  }

  drawParticles(ctx, world) {
    for (const p of world.particles) {
      if (p.kind === 'ball') this.drawBall(ctx, p);
      else if (p.kind === 'crate') this.drawCrateCorner(ctx, p);
      else if (p.kind === 'joint') this.drawRivet(ctx, p);
    }
  }

  drawBall(ctx, p) {
    const colors = [PALETTE.ballRed, PALETTE.ballBlue, PALETTE.ballGold];
    const color = colors[p.id % colors.length];
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
    // Gloss and a seam, so a rolling ball reads as rolling.
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.arc(p.x - 4, p.y - 5, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r - 1, 0.6, 2.4);
    ctx.stroke();
  }

  drawCrateCorner(ctx, p) {
    // Crates are drawn as a filled quad once, from their four corners;
    // here only the corner rivet is drawn per particle.
    ctx.fillStyle = '#6b4f2a';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  drawCart(ctx, world) {
    const cart = world.cart;
    if (!cart) return;
    const [wl, wr, body] = cart.particles;
    // Crate fill: the quad of the box parts.
    // Cart bed: a little wooden tub on the triangle frame.
    ctx.fillStyle = PALETTE.cartWood;
    ctx.strokeStyle = '#5b3a1a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(wl.x - 6, wl.y - 10);
    ctx.lineTo(wr.x + 6, wr.y - 10);
    ctx.lineTo(wr.x, body.y + 4);
    ctx.lineTo(wl.x, body.y + 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Cargo: a striped sack that rides in the bed.
    ctx.fillStyle = '#e8d27a';
    ctx.beginPath();
    ctx.arc(body.x, body.y - 8, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#b39b3a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(body.x - 10, body.y - 8);
    ctx.lineTo(body.x + 10, body.y - 8);
    ctx.stroke();
    for (const w of cart.wheels) {
      ctx.fillStyle = PALETTE.cartWheel;
      ctx.beginPath();
      ctx.arc(w.x, w.y, w.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#c9a86a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(w.x - w.r + 2, w.y);
      ctx.lineTo(w.x + w.r - 2, w.y);
      ctx.moveTo(w.x, w.y - w.r + 2);
      ctx.lineTo(w.x, w.y + w.r - 2);
      ctx.stroke();
      ctx.fillStyle = '#d9b878';
      ctx.beginPath();
      ctx.arc(w.x, w.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    // A little flag on the cart so its crossing reads at a glance.
    ctx.strokeStyle = '#3a2c1c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(body.x + 8, body.y - 14);
    ctx.lineTo(body.x + 8, body.y - 34);
    ctx.stroke();
    ctx.fillStyle = PALETTE.accent;
    ctx.beginPath();
    ctx.moveTo(body.x + 8, body.y - 34);
    ctx.lineTo(body.x + 24, body.y - 29);
    ctx.lineTo(body.x + 8, body.y - 24);
    ctx.closePath();
    ctx.fill();
  }

  drawGhost(ctx, ghost) {
    // The beam / spring / rope the player is dragging: a translucent preview
    // with its length, and red when it cannot be placed.
    ctx.save();
    ctx.globalAlpha = 0.75;
    ctx.strokeStyle = ghost.valid ? '#ffffff' : '#ff5040';
    ctx.lineWidth = ghost.kind === 'beam' ? 11 : 3;
    ctx.lineCap = 'round';
    ctx.setLineDash([10, 6]);
    ctx.beginPath();
    ctx.moveTo(ghost.x1, ghost.y1);
    ctx.lineTo(ghost.x2, ghost.y2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    ctx.fillStyle = ghost.valid ? '#ffffff' : '#ff5040';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const len = Math.round(Math.hypot(ghost.x2 - ghost.x1, ghost.y2 - ghost.y1));
    ctx.fillText(`${len}px`, (ghost.x1 + ghost.x2) / 2, (ghost.y1 + ghost.y2) / 2 - 12);
    ctx.restore();
  }

  drawHover(ctx, hover) {
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(hover.x, hover.y, 12, 0, Math.PI * 2);
    ctx.stroke();
  }
}
