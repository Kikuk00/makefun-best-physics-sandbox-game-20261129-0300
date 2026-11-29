// Bridgewright — tools: what the toolbar offers and what a drag on the canvas does.
// One job: turn pointer gestures into world verbs (beam / spring / rope / ball /
// box / eraser) and enforce the budget. Placement math lives here, not in main.js.

import { PHYSICS, COST } from './config.js';

export const TOOLS = [
  { id: 'beam', label: 'Beam', key: '1', hint: 'Drag between two points to lay a wooden beam' },
  { id: 'spring', label: 'Spring', key: '2', hint: 'Drag to place a stretchy steel spring' },
  { id: 'rope', label: 'Rope', key: '3', hint: 'Drag to hang a rope — it pulls, never pushes' },
  { id: 'ball', label: 'Ball', key: '4', hint: 'Click to drop a bouncy ball' },
  { id: 'box', label: 'Crate', key: '5', hint: 'Click to drop a wooden crate' },
  { id: 'eraser', label: 'Eraser', key: '6', hint: 'Click a part to remove it' },
];

export function snap(v) {
  return Math.round(v / PHYSICS.snapGrid) * PHYSICS.snapGrid;
}

export class Toolbelt {
  constructor(world, sounds) {
    this.world = world;
    this.sounds = sounds;
    this.tool = 'beam';
    // Drag state for beam / spring / rope.
    this.dragStart = null;
    this.dragNow = null;
  }

  select(toolId) {
    if (TOOLS.some((t) => t.id === toolId)) {
      this.tool = toolId;
      this.dragStart = null;
      this.dragNow = null;
      return true;
    }
    return false;
  }

  /** A drag tool's preview line, or null when not dragging. */
  ghost() {
    if (!this.dragStart || !this.dragNow) return null;
    const len = Math.hypot(this.dragNow.x - this.dragStart.x, this.dragNow.y - this.dragStart.y);
    const max = this.tool === 'rope' ? PHYSICS.maxBeamLength * 1.6 : PHYSICS.maxBeamLength;
    return {
      kind: this.tool,
      x1: this.dragStart.x,
      y1: this.dragStart.y,
      x2: this.dragNow.x,
      y2: this.dragNow.y,
      valid: len >= PHYSICS.minBeamLength && len <= max && this.canAfford(this.tool),
    };
  }

  canAfford(kind) {
    const cost = COST[kind];
    return this.world.budgetLeft() >= cost;
  }

  /** Pointer down on the canvas. Returns a message for the status line. */
  press(x, y) {
    const sx = snap(x);
    const sy = snap(y);
    if (this.tool === 'ball') {
      if (!this.canAfford('ball')) return 'Out of budget — erase something or switch challenge.';
      this.world.addBall(sx, sy);
      this.sounds.place();
      return 'Ball dropped.';
    }
    if (this.tool === 'box') {
      if (!this.canAfford('box')) return 'Out of budget — a crate costs 2.';
      this.world.addBox(sx, sy);
      this.sounds.place();
      return 'Crate dropped.';
    }
    if (this.tool === 'eraser') {
      const removed = this.world.eraseAt(x, y);
      if (removed) {
        this.sounds.erase();
        return `Removed a ${removed.kind}.`;
      }
      return 'Nothing there to erase.';
    }
    // Beam / spring / rope: start a drag from the snapped point.
    this.dragStart = { x: sx, y: sy };
    this.dragNow = { x: sx, y: sy };
    return null;
  }

  move(x, y) {
    if (this.dragStart) this.dragNow = { x: snap(x), y: snap(y) };
  }

  /** Pointer up: finish the drag. Returns a status message. */
  release() {
    if (!this.dragStart || !this.dragNow) return null;
    const g = this.ghost();
    this.dragStart = null;
    this.dragNow = null;
    if (!g || !g.valid) {
      if (g && !this.canAfford(this.tool)) return 'Out of budget — erase something first.';
      return 'Too short or too long — beams span 24 to 210 px.';
    }
    const made = this.tool === 'beam'
      ? this.world.addBeam(g.x1, g.y1, g.x2, g.y2)
      : this.tool === 'spring'
        ? this.world.addSpring(g.x1, g.y1, g.x2, g.y2)
        : this.world.addRope(g.x1, g.y1, g.x2, g.y2);
    if (!made) return 'That connection already exists.';
    this.sounds.place();
    const left = this.world.budgetLeft();
    return Number.isFinite(left)
      ? `${this.tool === 'beam' ? 'Beam' : this.tool === 'spring' ? 'Spring' : 'Rope'} placed — budget ${left} left.`
      : `${this.tool === 'beam' ? 'Beam' : this.tool === 'spring' ? 'Spring' : 'Rope'} placed.`;
  }

  cancel() {
    this.dragStart = null;
    this.dragNow = null;
  }
}
