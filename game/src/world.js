// Bridgewright — the world: terrain, anchors, parts the player builds, and the cart.
// One job: hold the simulation state and the verbs that change it (add / remove /
// reset). Rendering reads this; physics.js steps it; tools.js calls these verbs.

import { Particle, Link, Segment, stepPhysics } from './physics.js';
import { WORLD, PHYSICS, COST, CHALLENGES } from './config.js';

export class World {
  constructor() {
    this.particles = [];
    this.links = [];
    this.segments = [];
    this.anchors = []; // pinned particles the player may build from
    this.parts = []; // player-built things, for budget + eraser + stars
    this.cart = null;
    this.mode = 'build'; // 'build' | 'run'
    this.time = 0;
    this.breaks = 0;
    this.challenge = CHALLENGES[0];
    this.setChallenge('creek');
  }

  // ---- terrain -----------------------------------------------------------

  setChallenge(id) {
    const def = CHALLENGES.find((c) => c.id === id) ?? CHALLENGES[0];
    this.challenge = def;
    this.buildTerrain();
    this.clearParts();
    this.spawnCart();
    this.mode = 'build';
    this.time = 0;
    this.breaks = 0;
  }

  buildTerrain() {
    const { leftEdge, rightEdge } = this.challenge;
    const g = WORLD.groundY;
    const f = WORLD.gorgeFloorY;
    this.segments = [
      // Left plateau top and its cliff face, right plateau top and its face.
      new Segment(-40, g, leftEdge, g),
      new Segment(leftEdge, g, leftEdge, f),
      new Segment(rightEdge, g, rightEdge, f),
      new Segment(rightEdge, g, WORLD.width + 40, g),
      // The gorge floor, so a fallen cart lands instead of falling forever.
      new Segment(leftEdge, f, rightEdge, f),
    ];
    this.anchors = [];
    const mkAnchor = (x, y) => {
      const p = new Particle(x, y, { pinned: true, kind: 'anchor' });
      this.anchors.push(p);
      return p;
    };
    // Bolt points on the plateau lips and down both cliff faces.
    mkAnchor(leftEdge - 50, g);
    mkAnchor(leftEdge, g);
    mkAnchor(leftEdge, g + 60);
    mkAnchor(leftEdge, g + 130);
    mkAnchor(rightEdge, g);
    mkAnchor(rightEdge + 50, g);
    mkAnchor(rightEdge, g + 60);
    mkAnchor(rightEdge, g + 130);
    this.particles = [...this.anchors];
    this.links = [];
  }

  // ---- parts ---------------------------------------------------------------

  /** A joint at (x, y): reuse an anchor / existing joint nearby, else create one. */
  jointAt(x, y) {
    for (const p of this.particles) {
      if (p.kind === 'anchor' || p.kind === 'joint') {
        if (Math.hypot(p.x - x, p.y - y) <= PHYSICS.snapRadius) return p;
      }
    }
    const p = new Particle(x, y, { kind: 'joint' });
    this.particles.push(p);
    return p;
  }

  addBeam(x1, y1, x2, y2) {
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len < PHYSICS.minBeamLength || len > PHYSICS.maxBeamLength) return null;
    const a = this.jointAt(x1, y1);
    const b = this.jointAt(x2, y2);
    if (a === b) return null;
    if (this.links.some((l) => !l.broken && ((l.a === a && l.b === b) || (l.a === b && l.b === a)))) return null;
    const link = new Link(a, b, { kind: 'beam', stiffness: 1, breakAt: PHYSICS.beamBreakStrain, breakAtLoad: PHYSICS.beamBreakLoad, material: 'wood' });
    this.links.push(link);
    this.parts.push({ kind: 'beam', link, cost: COST.beam, placed: { ax: a.x, ay: a.y, bx: b.x, by: b.y } });
    return link;
  }

  addSpring(x1, y1, x2, y2) {
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len < PHYSICS.minBeamLength || len > PHYSICS.maxBeamLength) return null;
    const a = this.jointAt(x1, y1);
    const b = this.jointAt(x2, y2);
    if (a === b) return null;
    const link = new Link(a, b, { kind: 'spring', stiffness: 0.35, breakAt: PHYSICS.springBreakStrain, breakAtLoad: PHYSICS.springBreakLoad, material: 'steel' });
    this.links.push(link);
    this.parts.push({ kind: 'spring', link, cost: COST.spring, placed: { ax: a.x, ay: a.y, bx: b.x, by: b.y } });
    return link;
  }

  addRope(x1, y1, x2, y2) {
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len < PHYSICS.minBeamLength || len > PHYSICS.maxBeamLength * 1.6) return null;
    const a = this.jointAt(x1, y1);
    const b = this.jointAt(x2, y2);
    if (a === b) return null;
    const link = new Link(a, b, { kind: 'rope', stiffness: 1, breakAt: PHYSICS.ropeBreakStrain, breakAtLoad: PHYSICS.ropeBreakLoad, material: 'rope', rest: len * 0.98 });
    this.links.push(link);
    this.parts.push({ kind: 'rope', link, cost: COST.rope, placed: { ax: a.x, ay: a.y, bx: b.x, by: b.y } });
    return link;
  }

  addBall(x, y) {
    const p = new Particle(x, y, { kind: 'ball', r: 14, solid: true, mass: 1.5 });
    this.particles.push(p);
    this.parts.push({ kind: 'ball', particle: p, cost: COST.ball, placed: { x, y } });
    return p;
  }

  addBox(x, y) {
    const s = 23;
    const corners = [
      new Particle(x - s, y - s, { kind: 'crate', r: 5, solid: true, mass: 0.5 }),
      new Particle(x + s, y - s, { kind: 'crate', r: 5, solid: true, mass: 0.5 }),
      new Particle(x + s, y + s, { kind: 'crate', r: 5, solid: true, mass: 0.5 }),
      new Particle(x - s, y + s, { kind: 'crate', r: 5, solid: true, mass: 0.5 }),
    ];
    const links = [];
    const pairs = [[0, 1], [1, 2], [2, 3], [3, 0], [0, 2], [1, 3]];
    for (const [i, j] of pairs) {
      const link = new Link(corners[i], corners[j], { kind: 'cart', stiffness: 1, breakAt: Infinity, material: 'crate' });
      links.push(link);
      this.links.push(link);
    }
    this.particles.push(...corners);
    this.parts.push({ kind: 'box', particles: corners, links, cost: COST.box, placed: { x, y } });
    return corners;
  }

  /** Remove the part nearest (x, y) within 26 px. Returns the removed part or null. */
  eraseAt(x, y) {
    let best = null;
    let bestDist = 26;
    for (const part of this.parts) {
      const d = this.partDistance(part, x, y);
      if (d < bestDist) {
        bestDist = d;
        best = part;
      }
    }
    if (!best) return null;
    this.removePart(best);
    return best;
  }

  partDistance(part, x, y) {
    if (part.link) {
      const a = part.link.a;
      const b = part.link.b;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const lenSq = dx * dx + dy * dy || 0.0001;
      let t = ((x - a.x) * dx + (y - a.y) * dy) / lenSq;
      t = Math.max(0, Math.min(1, t));
      return Math.hypot(x - (a.x + dx * t), y - (a.y + dy * t));
    }
    if (part.particle) return Math.hypot(x - part.particle.x, y - part.particle.y);
    if (part.particles) {
      return Math.min(...part.particles.map((p) => Math.hypot(x - p.x, y - p.y)));
    }
    return Infinity;
  }

  removePart(part) {
    const drop = (arr, item) => {
      const i = arr.indexOf(item);
      if (i !== -1) arr.splice(i, 1);
    };
    if (part.link) drop(this.links, part.link);
    if (part.particle) drop(this.particles, part.particle);
    if (part.particles) for (const p of part.particles) drop(this.particles, p);
    if (part.links) for (const l of part.links) drop(this.links, l);
    drop(this.parts, part);
    // Drop joints nothing uses any more (anchors stay).
    this.particles = this.particles.filter(
      (p) => p.kind === 'anchor' || p.kind === 'ball' || p.kind === 'crate' || p.kind === 'cart' || this.links.some((l) => l.a === p || l.b === p),
    );
  }

  clearParts() {
    this.parts = [];
    this.particles = [...this.anchors];
    this.links = [];
    if (this.cart) {
      this.particles.push(...this.cart.particles);
      this.links.push(...this.cart.links);
    }
    this.breaks = 0;
  }

  costUsed() {
    return this.parts.reduce((sum, p) => sum + p.cost, 0);
  }

  budgetLeft() {
    const b = this.challenge.budget;
    return Number.isFinite(b) ? b - this.costUsed() : Infinity;
  }

  // ---- the cart ------------------------------------------------------------

  spawnCart() {
    // A re-spawn drops the old cart first, so a shot can change the load.
    if (this.cart) {
      for (const p of this.cart.particles) {
        const i = this.particles.indexOf(p);
        if (i !== -1) this.particles.splice(i, 1);
      }
      for (const l of this.cart.links) {
        const i = this.links.indexOf(l);
        if (i !== -1) this.links.splice(i, 1);
      }
    }
    const startX = this.challenge.leftEdge - 150;
    const g = WORLD.groundY;
    const mass = this.challenge.cartMass;
    const wheelL = new Particle(startX - 26, g - 13, { kind: 'cart', r: 13, solid: true, mass });
    const wheelR = new Particle(startX + 26, g - 13, { kind: 'cart', r: 13, solid: true, mass });
    const body = new Particle(startX, g - 44, { kind: 'cart', r: 6, solid: false, mass: mass * 1.4 });
    const links = [
      new Link(wheelL, wheelR, { kind: 'cart', stiffness: 1, breakAt: Infinity, material: 'cart' }),
      new Link(wheelL, body, { kind: 'cart', stiffness: 1, breakAt: Infinity, material: 'cart' }),
      new Link(wheelR, body, { kind: 'cart', stiffness: 1, breakAt: Infinity, material: 'cart' }),
    ];
    this.cart = {
      particles: [wheelL, wheelR, body],
      links,
      wheels: [wheelL, wheelR],
      body,
      running: false,
      crossed: false,
      wrecked: false,
      startX,
    };
    this.particles.push(...this.cart.particles);
    this.links.push(...links);
  }

  resetCart() {
    if (!this.cart) return;
    const startX = this.challenge.leftEdge - 150;
    const g = WORLD.groundY;
    const [wheelL, wheelR, body] = this.cart.particles;
    wheelL.x = startX - 26; wheelL.y = g - 13; wheelL.ox = wheelL.x; wheelL.oy = wheelL.y;
    wheelR.x = startX + 26; wheelR.y = g - 13; wheelR.ox = wheelR.x; wheelR.oy = wheelR.y;
    body.x = startX; body.y = g - 44; body.ox = body.x; body.oy = body.y;
    this.cart.running = false;
    this.cart.crossed = false;
    this.cart.wrecked = false;
  }

  resetRun() {
    this.mode = 'build';
    this.time = 0;
    this.breaks = 0;
    // Re-lay every part exactly where the player placed it, un-snapped and whole.
    this.rebuildParts();
    this.resetCart();
  }

  rebuildParts() {
    // Remember every part's construction, then re-lay it exactly as placed.
    const saved = this.parts.map((part) => {
      if (part.link) {
        const pl = part.placed ?? { ax: part.link.a.x, ay: part.link.a.y, bx: part.link.b.x, by: part.link.b.y };
        return { kind: part.kind, ax: pl.ax, ay: pl.ay, bx: pl.bx, by: pl.by, rest: part.link.rest };
      }
      if (part.particle) {
        const pl = part.placed ?? { x: part.particle.x, y: part.particle.y };
        return { kind: 'ball', x: pl.x, y: pl.y };
      }
      if (part.particles) {
        const pl = part.placed ?? { x: part.particles[0].x, y: part.particles[0].y };
        return { kind: 'box', x: pl.x, y: pl.y };
      }
      return null;
    });
    this.parts = [];
    this.particles = [...this.anchors, ...(this.cart ? this.cart.particles : [])];
    this.links = this.cart ? [...this.cart.links] : [];
    // Re-create joints at their placed spots so beams reconnect identically.
    const jointBySpot = new Map();
    const jointAtSpot = (x, y) => {
      const key = `${Math.round(x)},${Math.round(y)}`;
      if (!jointBySpot.has(key)) {
        const p = new Particle(x, y, { kind: 'joint' });
        jointBySpot.set(key, p);
        this.particles.push(p);
      }
      return jointBySpot.get(key);
    };
    for (const s of saved) {
      if (!s) continue;
      if (s.kind === 'beam' || s.kind === 'spring' || s.kind === 'rope') {
        const a = jointAtSpot(s.ax, s.ay);
        const b = jointAtSpot(s.bx, s.by);
        const opts = s.kind === 'beam'
          ? { kind: 'beam', stiffness: 1, breakAt: PHYSICS.beamBreakStrain, breakAtLoad: PHYSICS.beamBreakLoad, material: 'wood' }
          : s.kind === 'spring'
            ? { kind: 'spring', stiffness: 0.35, breakAt: PHYSICS.springBreakStrain, breakAtLoad: PHYSICS.springBreakLoad, material: 'steel' }
            : { kind: 'rope', stiffness: 1, breakAt: PHYSICS.ropeBreakStrain, breakAtLoad: PHYSICS.ropeBreakLoad, material: 'rope', rest: s.rest };
        const link = new Link(a, b, opts);
        this.links.push(link);
        this.parts.push({ kind: s.kind, link, cost: COST[s.kind] });
      } else if (s.kind === 'ball') {
        const p = new Particle(s.x, s.y, { kind: 'ball', r: 14, solid: true, mass: 1.5 });
        this.particles.push(p);
        this.parts.push({ kind: 'ball', particle: p, cost: COST.ball });
      } else if (s.kind === 'box') {
        this.addBox(s.x, s.y);
      }
    }
  }

  // ---- stepping ------------------------------------------------------------

  step(env) {
    if (this.mode !== 'run') return [];
    this.time += PHYSICS.fixedDt;
    // The cart motor: push the wheels forward while they touch something.
    if (this.cart && this.cart.running && !this.cart.crossed && !this.cart.wrecked) {
      for (const w of this.cart.wheels) {
        if (w.grounded) w.nudge(0.55, 0);
      }
    }
    const snapped = stepPhysics(this, env);
    for (const link of snapped) {
      if (link.kind === 'beam' || link.kind === 'rope' || link.kind === 'spring') this.breaks++;
    }
    if (this.cart) {
      const body = this.cart.body;
      if (!this.cart.crossed && body.x > this.challenge.rightEdge + 40 && body.y < WORLD.groundY + 30) {
        this.cart.crossed = true;
        this.cart.running = false;
      }
      if (!this.cart.wrecked && (body.y > WORLD.groundY + 120 || this.cart.links.some((l) => l.broken))) {
        this.cart.wrecked = true;
        this.cart.running = false;
      }
    }
    return snapped;
  }
}
