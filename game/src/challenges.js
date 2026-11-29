// Bridgewright — goals and scoring: what counts as a crossing, and how many stars
// it earns. One job: turn a finished cart run into a verdict the player can read.

/**
 * Rate a crossing. `world` holds the budget spent and how many links snapped.
 * Returns { stars, lines } — lines are the human-readable reasons.
 */
export function rateCrossing(world) {
  const def = world.challenge;
  const used = world.costUsed();
  const lines = [`Crossed in ${world.time.toFixed(1)}s`, `Materials used: ${used} / ${def.budget}`];
  if (!def.stars) {
    return { stars: 3, lines: [...lines, 'Free build — no stars, just style.'] };
  }
  const { three, two } = def.stars;
  if (used <= three.maxCost && world.breaks <= three.maxBreaks) {
    lines.push(world.breaks === 0 ? 'Nothing snapped. A clean, cheap bridge.' : 'Nothing snapped.');
    return { stars: 3, lines };
  }
  if (used <= two.maxCost && world.breaks <= two.maxBreaks) {
    lines.push('Solid crossing — trim the materials for three stars.');
    return { stars: 2, lines };
  }
  lines.push(world.breaks > 0 ? `${world.breaks} piece${world.breaks > 1 ? 's' : ''} snapped on the way — rebuild stronger.` : 'Crossed, but over budget — rebuild leaner.');
  return { stars: 1, lines };
}

/** The one-line banner text for the current run state. */
export function runBanner(world) {
  if (world.cart?.crossed) return 'CROSSED! The cart made it over.';
  if (world.cart?.wrecked) return 'The cart went down. Rebuild and try again.';
  if (world.mode === 'run') return world.cart?.running ? 'Cart rolling…' : 'Simulation running — watch it hold (or not).';
  return 'Build mode — drag beams between the anchor bolts, then run the cart.';
}
