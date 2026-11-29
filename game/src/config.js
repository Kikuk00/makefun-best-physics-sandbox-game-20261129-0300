// Bridgewright — shared constants: world size, physics tuning, palette, challenges.
// One job: every number the rest of the game agrees on lives here.

export const WORLD = {
  width: 1280,
  height: 800,
  groundY: 600,
  gorgeFloorY: 782,
  // Gorge edges per challenge are set by challenges.js; these are the free-build defaults.
  leftEdge: 430,
  rightEdge: 850,
};

export const PHYSICS = {
  gravity: 1500, // px / s^2 at gravity scale 1
  fixedDt: 1 / 60,
  solverIterations: 8,
  damping: 0.999, // verlet velocity retention per step (air drag)
  groundFriction: 0.86, // tangential velocity kept after a ground bounce
  bounce: 0.25, // normal velocity kept after a ground bounce
  // Beam strain (fraction of rest length) at which wood snaps.
  beamBreakStrain: 0.16,
  ropeBreakStrain: 0.4,
  springBreakStrain: 0.7,
  // Sustained load (solver correction per step) at which a part snaps.
  // Measured, 6 consecutive steps over the limit: a truss deck under a heavy
  // cart peaks near 13 but never sustains it, a flat deck under the same
  // cart sustains past 12, and under a doubled load far past it — so 12
  // lets good trusses hold and bad decks fail.
  beamBreakLoad: 12,
  beamBreakAfterSteps: 6,
  springBreakLoad: 30,
  ropeBreakLoad: 25,
  // A beam longer than this cannot be placed: trusses, not single planks.
  maxBeamLength: 210,
  minBeamLength: 24,
  snapGrid: 10,
  snapRadius: 20,
};

// Cost of each part, in budget points.
export const COST = { beam: 1, spring: 1, rope: 1, ball: 1, box: 2 };

export const PALETTE = {
  skyTop: '#7ec8e3',
  skyBottom: '#d8f0e4',
  hillFar: '#9ccb9a',
  hillNear: '#6fae6d',
  cliff: '#8a6b4f',
  cliffDark: '#6b4f38',
  cliffLight: '#a8875f',
  grass: '#5da24a',
  grassLight: '#7cbf62',
  gorge: '#3d2c1e',
  wood: '#b07a3e',
  woodDark: '#7d5527',
  woodLight: '#d9a45e',
  rope: '#c9b083',
  spring: '#4a6fa5',
  steel: '#5b6770',
  ballRed: '#e05252',
  ballBlue: '#4a90d9',
  ballGold: '#e8b93c',
  cartWood: '#a0622d',
  cartWheel: '#3a2c1c',
  ink: '#22303a',
  paper: '#fff8e7',
  toolbar: 'rgba(24, 38, 48, 0.92)',
  accent: '#ffb347',
  danger: '#e05252',
  good: '#4caf50',
};

// Challenge definitions: span, budget, cart weight, wind, and the flavour text.
export const CHALLENGES = [
  {
    id: 'creek',
    name: 'Creek Crossing',
    tagline: 'Span the creek. Get the cart across.',
    leftEdge: 430,
    rightEdge: 850,
    budget: 10,
    cartMass: 1,
    wind: 0,
    gust: 0,
    stars: { three: { maxCost: 6, maxBreaks: 0 }, two: { maxCost: 10, maxBreaks: 0 } },
  },
  {
    id: 'wide',
    name: 'Wide Gap',
    tagline: 'A longer drop, a thinner purse. Ropes love a truss.',
    leftEdge: 370,
    rightEdge: 910,
    budget: 18,
    cartMass: 1,
    wind: 0.15,
    gust: 0,
    stars: { three: { maxCost: 12, maxBreaks: 0 }, two: { maxCost: 18, maxBreaks: 0 } },
  },
  {
    id: 'heavy',
    name: 'Heavy Haul',
    tagline: 'A loaded cart, and the wind has opinions.',
    leftEdge: 430,
    rightEdge: 850,
    budget: 16,
    cartMass: 2.6,
    wind: 0.25,
    gust: 0.55,
    stars: { three: { maxCost: 11, maxBreaks: 0 }, two: { maxCost: 16, maxBreaks: 0 } },
  },
  {
    id: 'free',
    name: 'Free Build',
    tagline: 'No budget, no clock. Stack it, drop it, break it.',
    leftEdge: 430,
    rightEdge: 850,
    budget: Infinity,
    cartMass: 1,
    wind: 0,
    gust: 0,
    stars: null,
  },
];
