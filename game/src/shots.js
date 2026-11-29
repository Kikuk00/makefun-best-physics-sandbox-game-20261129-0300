// Bridgewright — screenshot scenes: deterministic builds driven by `?shot=`.
// One job: put the game into a photogenic, reproducible state so a screenshot
// shows a complete sandbox (toolbar, built parts in motion, a structure under
// load) without a human having to play it first. Only used when the URL asks.

/**
 * An under-deck truss across the gorge: the cart rolls on the deck at y=600
 * and every other member hangs below it, so nothing crosses the cart's path.
 * Exactly 10 beams: the whole Creek Crossing budget, well spent.
 */
export function buildTrussBridge(world) {
  const deck = [430, 570, 710, 850];
  for (let i = 0; i < deck.length - 1; i++) world.addBeam(deck[i], 600, deck[i + 1], 600);
  // Lower chord, 50 px under the deck.
  world.addBeam(510, 650, 640, 650);
  world.addBeam(640, 650, 770, 650);
  // Verticals from deck joints down to the lower chord.
  world.addBeam(570, 600, 510, 650);
  world.addBeam(710, 600, 770, 650);
  // Diagonals: deck ends down to the chord, and one long diagonal per half.
  world.addBeam(430, 600, 510, 650);
  world.addBeam(770, 650, 850, 600);
  world.addBeam(510, 650, 710, 600);
}

/** A flat deck of two long planks and no truss: it will sag and snap. */
export function buildFlatDeck(world) {
  world.addBeam(430, 600, 640, 600);
  world.addBeam(640, 600, 850, 600);
}

/** A cable-stayed span for the wide gap: deck, a king-post peak, rope stays. */
export function buildCableSpan(world) {
  const deck = [370, 478, 586, 694, 802, 910];
  for (let i = 0; i < deck.length - 1; i++) world.addBeam(deck[i], 600, deck[i + 1], 600);
  world.addBeam(478, 600, 640, 470);
  world.addBeam(802, 600, 640, 470);
  world.addRope(640, 470, 586, 600);
  world.addRope(640, 470, 694, 600);
  world.addRope(640, 470, 370, 600);
  world.addRope(640, 470, 910, 600);
}

/**
 * A crate pyramid on the right plateau with balls dropping onto it. The cart
 * stays on the left plateau, out of the way, so the shot is chaos — not a
 * wrecked cart and a modal covering the scene.
 */
export function buildTower(world) {
  world.addBox(960, 577);
  world.addBox(1010, 577);
  world.addBox(1060, 577);
  world.addBox(985, 531);
  world.addBox(1035, 531);
  world.addBox(1010, 485);
  world.addBall(960, 140);
  world.addBall(1010, 90);
  world.addBall(1060, 150);
  world.addBall(150, 200);
  world.addBall(200, 120);
}

/**
 * Set up a shot scene. Returns { run: boolean } — whether the simulation
 * should start running immediately (cart shots) or stay paused (build shots).
 */
export function applyShot(world, name) {
  if (name === 'bridge') {
    world.setChallenge('creek');
    buildTrussBridge(world);
    world.mode = 'run';
    world.cart.running = true;
    return { run: true };
  }
  if (name === 'collapse') {
    world.setChallenge('creek');
    // A doubled load on a flat deck: the planks sag, strain, and snap.
    world.challenge = { ...world.challenge, cartMass: 5 };
    world.spawnCart();
    buildFlatDeck(world);
    world.mode = 'run';
    world.cart.running = true;
    return { run: true };
  }
  if (name === 'tower') {
    world.setChallenge('free');
    buildTower(world);
    world.mode = 'run';
    return { run: true };
  }
  if (name === 'ropes') {
    world.setChallenge('wide');
    buildCableSpan(world);
    world.mode = 'build';
    return { run: false };
  }
  return { run: false };
}
