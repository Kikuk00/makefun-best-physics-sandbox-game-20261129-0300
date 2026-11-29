// Bridgewright — the physics core: verlet particles, links (beam / spring / rope),
// and collision against static segments and other links. Pure simulation, no DOM:
// main.js renders it, and the determinism check runs it headlessly in Node.
// Every function here is written for this game; no physics engine is vendored.

import { PHYSICS } from './config.js';

let nextParticleId = 1;
let nextLinkId = 1;

/** A point mass. `ox, oy` is the previous position: velocity is implicit. */
export class Particle {
  constructor(x, y, options = {}) {
    this.id = nextParticleId++;
    this.x = x;
    this.y = y;
    this.ox = x;
    this.oy = y;
    this.pinned = Boolean(options.pinned);
    this.r = options.r ?? 4;
    this.mass = options.mass ?? 1;
    // Radius used for collisions; 0 means "a joint", never collided as a ball.
    this.solid = options.solid ?? false;
    this.kind = options.kind ?? 'joint';
    // Set by the collision pass when this particle touched a segment this step.
    this.grounded = false;
    // Extra acceleration applied this step (cart motor, wind gusts).
    this.ax = 0;
    this.ay = 0;
  }

  /** Current velocity, derived from the verlet pair. */
  velocity() {
    return { vx: this.x - this.ox, vy: this.y - this.oy };
  }

  /** Push the particle so its implied velocity gains `dv` (used by the motor). */
  nudge(dvx, dvy) {
    this.ox -= dvx;
    this.oy -= dvy;
  }
}

/** A distance constraint between two particles. */
export class Link {
  constructor(a, b, options = {}) {
    this.id = nextLinkId++;
    this.a = a;
    this.b = b;
    this.rest = options.rest ?? Math.hypot(b.x - a.x, b.y - a.y);
    this.kind = options.kind ?? 'beam'; // 'beam' | 'spring' | 'rope'
    // 1 = rigid, lower = stretchy. Ropes only pull, never push.
    this.stiffness = options.stiffness ?? 1;
    this.breakAt = options.breakAt ?? Infinity;
    this.broken = false;
    this.strain = 0;
    this.maxStrain = 0;
    // Load carried this step: the total correction the solver applied to this
    // link. A beam under a heavy cart carries far more load than one at rest,
    // even though verlet links barely stretch — this is what snaps wood.
    this.load = 0;
    this.maxLoad = 0;
    // Sustained overload: how many steps in a row this link carried more
    // than its breakAtLoad. Wood fails under a held load, not a 1/60s spike.
    this.overloadSteps = 0;
    this.breakAtLoad = options.breakAtLoad ?? Infinity;
    this.breakAfterSteps = options.breakAfterSteps ?? PHYSICS.beamBreakAfterSteps;
    // Visual identity: 'wood' | 'rope' | 'steel' | 'cart' | 'crate'.
    this.material = options.material ?? 'wood';
  }

  length() {
    return Math.hypot(this.b.x - this.a.x, this.b.y - this.a.y);
  }

  /** Enforce the rest length once. Returns true if the link snapped. */
  solve() {
    if (this.broken) return false;
    const dx = this.b.x - this.a.x;
    const dy = this.b.y - this.a.y;
    const dist = Math.hypot(dx, dy) || 0.0001;
    const strain = Math.abs(dist - this.rest) / this.rest;
    this.strain = strain;
    if (strain > this.maxStrain) this.maxStrain = strain;
    if (strain > this.breakAt) {
      this.broken = true;
      return true;
    }
    // A rope goes slack instead of pushing its ends apart.
    if (this.kind === 'rope' && dist < this.rest) return false;
    const diff = ((dist - this.rest) / dist) * this.stiffness;
    // The correction this iteration applies is the link's carried load.
    this.load += Math.abs(diff) * this.rest;
    const wA = this.a.pinned ? 0 : 1 / this.a.mass;
    const wB = this.b.pinned ? 0 : 1 / this.b.mass;
    const wSum = wA + wB;
    if (wSum === 0) return false;
    const offX = dx * diff;
    const offY = dy * diff;
    this.a.x += offX * (wA / wSum);
    this.a.y += offY * (wA / wSum);
    this.b.x -= offX * (wB / wSum);
    this.b.y -= offY * (wB / wSum);
    return false;
  }
}

/** A static line segment the world collides with (cliff tops, gorge floor). */
export class Segment {
  constructor(x1, y1, x2, y2, options = {}) {
    this.x1 = x1;
    this.y1 = y1;
    this.x2 = x2;
    this.y2 = y2;
    this.friction = options.friction ?? PHYSICS.groundFriction;
    this.bounce = options.bounce ?? PHYSICS.bounce;
  }
}

/**
 * Push a solid particle out of a segment, with friction and a small bounce.
 * Returns true when a collision happened. Two subtleties matter for a fast
 * sandbox: a particle whose centre crossed the segment line in one step is
 * resolved back to the side it came from (otherwise a fast ball is pushed
 * *through* the ground), and one that jumped clean past the segment is
 * caught the same way instead of tunnelling.
 */
export function collideParticleSegment(p, seg) {
  const dx = seg.x2 - seg.x1;
  const dy = seg.y2 - seg.y1;
  const lenSq = dx * dx + dy * dy || 0.0001;
  const closest = (x, y) => {
    let t = ((x - seg.x1) * dx + (y - seg.y1) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
    return { x: seg.x1 + dx * t, y: seg.y1 + dy * t, t };
  };
  // The segment's fixed side normal: which side of the line a point is on.
  const sl = Math.sqrt(lenSq);
  const sx = -dy / sl;
  const sy = dx / sl;
  const side = (x, y) => (x - seg.x1) * sx + (y - seg.y1) * sy;

  const c = closest(p.x, p.y);
  let nx = p.x - c.x;
  let ny = p.y - c.y;
  const dist = Math.hypot(nx, ny);
  // Did the centre cross the segment's line this step (mid-segment, not past an end)?
  const crossed = side(p.x, p.y) * side(p.ox, p.oy) < 0 && c.t > 0 && c.t < 1;

  if (dist >= p.r) {
    if (!crossed) return false;
    // Jumped clean through: land on the surface, on the side it came from.
    const s = Math.sign(side(p.ox, p.oy)) || 1;
    p.x = c.x + sx * s * p.r;
    p.y = c.y + sy * s * p.r;
    nx = sx * s;
    ny = sy * s;
  } else if (dist === 0) {
    return false;
  } else {
    nx /= dist;
    ny /= dist;
    // Landed inside the radius but on the far side: push back out the way it came.
    if (crossed) {
      nx = -nx;
      ny = -ny;
    }
    const push = p.r - dist;
    p.x += nx * push;
    p.y += ny * push;
  }
  // Split the implied velocity into normal and tangential parts.
  const vx = p.x - p.ox;
  const vy = p.y - p.oy;
  const vn = vx * nx + vy * ny;
  const tx = -ny;
  const ty = nx;
  const vt = vx * tx + vy * ty;
  const newVn = -vn * seg.bounce;
  const newVt = vt * seg.friction;
  const nvx = nx * newVn + tx * newVt;
  const nvy = ny * newVn + ty * newVt;
  p.ox = p.x - nvx;
  p.oy = p.y - nvy;
  p.grounded = true;
  return true;
}

/**
 * Collide a solid particle with a live link treated as a thin segment
 * (a ball rolling along a beam, a wheel on a plank). Links thinner than
 * the particle still stop it: the link has an effective radius of 3.
 * Two-way: the particle's weight presses the beam down where it sits,
 * scaled by the particle's mass — a bridge must feel its cart.
 */
export function collideParticleLink(p, link) {
  if (link.broken) return false;
  const dx = link.b.x - link.a.x;
  const dy = link.b.y - link.a.y;
  const lenSq = dx * dx + dy * dy || 0.0001;
  let t = ((p.x - link.a.x) * dx + (p.y - link.a.y) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const cx = link.a.x + dx * t;
  const cy = link.a.y + dy * t;
  let nx = p.x - cx;
  let ny = p.y - cy;
  const dist = Math.hypot(nx, ny);
  const radius = p.r + 3;
  if (dist >= radius || dist === 0) return false;
  nx /= dist;
  ny /= dist;
  const push = radius - dist;
  p.x += nx * push;
  p.y += ny * push;
  // Velocity response: a little bounce, mostly friction along the beam.
  const vx = p.x - p.ox;
  const vy = p.y - p.oy;
  const vn = vx * nx + vy * ny;
  const tx = -ny;
  const ty = nx;
  const vt = vx * tx + vy * ty;
  const nvx = nx * -vn * 0.1 + tx * vt * 0.94;
  const nvy = ny * -vn * 0.1 + ty * vt * 0.94;
  p.ox = p.x - nvx;
  p.oy = p.y - nvy;
  p.grounded = true;
  // Reaction: press the beam's ends down, weighted by where the load sits.
  // Pinned ends take nothing; a heavier wheel presses harder.
  const wA = link.a.pinned ? 0 : 1 - t;
  const wB = link.b.pinned ? 0 : t;
  const wSum = wA + wB;
  if (wSum > 0) {
    const press = push * 0.5 * p.mass;
    link.a.x -= nx * press * (wA / wSum);
    link.a.y -= ny * press * (wA / wSum);
    link.b.x -= nx * press * (wB / wSum);
    link.b.y -= ny * press * (wB / wSum);
  }
  return true;
}

/**
 * One fixed step of the whole simulation.
 * `world` carries particles, links, segments; `env` carries gravity scale and wind.
 * Returns the list of links that snapped during this step.
 */
export function stepPhysics(world, env) {
  const dt = PHYSICS.fixedDt;
  const dtSq = dt * dt;
  const gravity = PHYSICS.gravity * (env.gravityScale ?? 1);
  const wind = (env.wind ?? 0) * 900; // wind scale -1..1 maps to px/s^2

  for (const p of world.particles) {
    p.grounded = false;
    if (p.pinned) {
      p.ox = p.x;
      p.oy = p.y;
      continue;
    }
    const vx = (p.x - p.ox) * PHYSICS.damping;
    const vy = (p.y - p.oy) * PHYSICS.damping;
    // Cap the speed: a particle moving further than twice its own radius in
    // one step can tunnel through a thin beam or the gorge floor. 18 px/step
    // is still over 1,000 px/s, plenty fast for this game.
    const speed = Math.hypot(vx, vy);
    const maxStep = 18;
    const scale = speed > maxStep ? maxStep / speed : 1;
    p.ox = p.x;
    p.oy = p.y;
    p.x += vx * scale + (p.ax + wind) * dtSq;
    p.y += vy * scale + (p.ay + gravity) * dtSq;
    p.ax = 0;
    p.ay = 0;
  }

  const snapped = [];
  for (let i = 0; i < PHYSICS.solverIterations; i++) {
    for (const link of world.links) {
      if (link.solve()) snapped.push(link);
    }
  }
  // Book the step's load, then check the load limit: a link carrying too much
  // for too long snaps, even though it barely stretched.
  for (const link of world.links) {
    if (!link.broken && link.breakAtLoad !== Infinity) {
      if (link.load > link.breakAtLoad) link.overloadSteps++;
      else link.overloadSteps = 0;
      if (link.overloadSteps >= link.breakAfterSteps) {
        link.broken = true;
        snapped.push(link);
      }
    }
    if (link.load > link.maxLoad) link.maxLoad = link.load;
    link.load = 0;
  }

  // Static terrain first, then the beams themselves, so wheels roll on planks.
  for (const p of world.particles) {
    if (p.pinned || !p.solid) continue;
    for (const seg of world.segments) collideParticleSegment(p, seg);
  }
  for (const p of world.particles) {
    if (p.pinned || !p.solid) continue;
    for (const link of world.links) {
      if (link.kind === 'beam' || link.kind === 'cart') collideParticleLink(p, link);
    }
  }
  return snapped;
}

/** A small, stable snapshot of the dynamic state, for the determinism check. */
export function stateHash(world) {
  let hash = 2166136261;
  const mix = (n) => {
    const v = Math.round(n * 1000);
    hash ^= v & 0xffff;
    hash = Math.imul(hash, 16777619) >>> 0;
    hash ^= (v >> 16) & 0xffff;
    hash = Math.imul(hash, 16777619) >>> 0;
  };
  for (const p of world.particles) {
    mix(p.x);
    mix(p.y);
    mix(p.pinned ? 1 : 0);
  }
  for (const link of world.links) {
    mix(link.broken ? 1 : 0);
    mix(link.strain);
  }
  return hash.toString(16).padStart(8, '0');
}
