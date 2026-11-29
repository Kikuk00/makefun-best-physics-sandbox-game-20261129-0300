// Bridgewright — boot and game loop: wires the DOM toolbar to the world, runs the
// fixed-step simulation, and keeps the HUD honest. One job: glue. The physics
// lives in physics.js, the world in world.js, drawing in render.js.

import { World } from './world.js';
import { Renderer } from './render.js';
import { SoundBank } from './audio.js';
import { Toolbelt, TOOLS } from './tools.js';
import { Input } from './input.js';
import { applyShot } from './shots.js';
import { rateCrossing, runBanner } from './challenges.js';
import { PHYSICS } from './config.js';

const canvas = document.getElementById('game');
const world = new World();
const renderer = new Renderer(canvas);
const sounds = new SoundBank();
const tools = new Toolbelt(world, sounds);

const $ = (id) => document.getElementById(id);
const els = {
  banner: $('banner'),
  budget: $('budget'),
  budgetFill: $('budget-fill'),
  stars: $('stars'),
  status: $('status'),
  result: $('result'),
  resultTitle: $('result-title'),
  resultLines: $('result-lines'),
  resultStars: $('result-stars'),
  runBtn: $('run-cart'),
  playBtn: $('play-pause'),
  gravity: $('gravity'),
  wind: $('wind'),
  gravityVal: $('gravity-val'),
  windVal: $('wind-val'),
};

let lastVerdict = null; // 'crossed' | 'wrecked' | null, so the jingle plays once
let lastCreak = 0;
let hover = null;

// ---- HUD ---------------------------------------------------------------

function starText(n) {
  return '★'.repeat(n) + '☆'.repeat(3 - n);
}

function refreshHud() {
  const budget = world.challenge.budget;
  const used = world.costUsed();
  if (Number.isFinite(budget)) {
    els.budget.textContent = `Materials ${used} / ${budget}`;
    els.budgetFill.style.width = `${Math.min(100, (used / budget) * 100)}%`;
    els.budgetFill.style.background = used > budget ? '#e05252' : '#ffb347';
  } else {
    els.budget.textContent = `Materials ${used} — free build`;
    els.budgetFill.style.width = '0%';
  }
  const earned = world.cart?.crossed ? rateCrossing(world).stars : 0;
  els.stars.textContent = earned > 0 ? starText(earned) : '☆☆☆';
  els.stars.title = earned > 0 ? `${earned} star${earned > 1 ? 's' : ''} earned` : 'No stars yet — get the cart across';
  els.banner.textContent = runBanner(world);
  els.playBtn.textContent = world.mode === 'run' ? '⏸ Pause' : '▶ Run sim';
  els.runBtn.disabled = world.mode === 'run' && world.cart?.running;
  document.querySelectorAll('[data-challenge]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.challenge === world.challenge.id);
  });
  document.querySelectorAll('[data-tool]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tool === tools.tool);
    btn.disabled = world.mode === 'run' && btn.dataset.tool !== 'eraser';
  });
}

function showResult(kind) {
  if (kind === 'crossed') {
    const rating = rateCrossing(world);
    els.resultTitle.textContent = 'The cart made it across!';
    els.resultStars.textContent = starText(rating.stars);
    els.resultLines.innerHTML = rating.lines.map((l) => `<div>${l}</div>`).join('');
    sounds.win();
  } else {
    els.resultTitle.textContent = 'Down it goes…';
    els.resultStars.textContent = '☆☆☆';
    els.resultLines.innerHTML = '<div>The cart ended up in the gorge. Strengthen the weak span and run it again.</div>';
    sounds.fail();
  }
  els.result.classList.remove('hidden');
}

function hideResult() {
  els.result.classList.add('hidden');
  lastVerdict = null;
}

function say(message) {
  if (message) {
    els.status.textContent = message;
    els.banner.textContent = message;
  }
}

// ---- commands ------------------------------------------------------------

function runCart() {
  sounds.unlock();
  if (world.mode !== 'run') world.mode = 'run';
  world.cart.running = true;
  hideResult();
  say('Cart rolling — watch the bridge hold (or not).');
  refreshHud();
}

function toggleSim() {
  sounds.unlock();
  if (world.mode === 'run') {
    world.mode = 'build';
    world.resetRun();
    say('Back to build mode — the bridge is whole again.');
  } else {
    world.mode = 'run';
    say('Simulation running.');
  }
  hideResult();
  refreshHud();
}

function resetRun() {
  world.resetRun();
  hideResult();
  say('Bridge reset to how you built it.');
  refreshHud();
}

function clearAll() {
  world.clearParts();
  world.resetCart();
  world.mode = 'build';
  hideResult();
  say('Cleared. A fresh gorge awaits.');
  refreshHud();
}

function pickChallenge(id) {
  world.setChallenge(id);
  els.gravity.value = '1';
  els.wind.value = String(world.challenge.wind);
  updateSliderLabels();
  hideResult();
  say(`${world.challenge.name} — ${world.challenge.tagline}`);
  refreshHud();
}

function updateSliderLabels() {
  els.gravityVal.textContent = `${Number(els.gravity.value).toFixed(1)}×`;
  const w = Number(els.wind.value);
  els.windVal.textContent = w === 0 ? 'calm' : w > 0 ? `→ ${w.toFixed(2)}` : `← ${Math.abs(w).toFixed(2)}`;
}

// ---- wiring --------------------------------------------------------------

document.querySelectorAll('[data-tool]').forEach((btn) => {
  btn.addEventListener('click', () => {
    sounds.unlock();
    sounds.click();
    tools.select(btn.dataset.tool);
    say(TOOLS.find((t) => t.id === btn.dataset.tool)?.hint ?? '');
    refreshHud();
  });
});
document.querySelectorAll('[data-challenge]').forEach((btn) => {
  btn.addEventListener('click', () => {
    sounds.unlock();
    sounds.click();
    pickChallenge(btn.dataset.challenge);
  });
});
els.runBtn.addEventListener('click', runCart);
els.playBtn.addEventListener('click', toggleSim);
$('reset').addEventListener('click', () => { sounds.click(); resetRun(); });
$('clear').addEventListener('click', () => { sounds.click(); clearAll(); });
$('result-again').addEventListener('click', () => { sounds.click(); resetRun(); });
$('sound').addEventListener('click', (event) => {
  sounds.unlock();
  sounds.enabled = !sounds.enabled;
  event.currentTarget.textContent = sounds.enabled ? '🔊 Sound' : '🔇 Muted';
});
els.gravity.addEventListener('input', updateSliderLabels);
els.wind.addEventListener('input', updateSliderLabels);

// ---- canvas input ----------------------------------------------------------

new Input(canvas, {
  press(x, y) {
    sounds.unlock();
    if (world.mode === 'run' && tools.tool !== 'eraser') {
      say('Pause the sim to build — or erase while it runs.');
      return;
    }
    say(tools.press(x, y));
    refreshHud();
  },
  move(x, y, down) {
    hover = { x, y };
    if (down) tools.move(x, y);
  },
  release() {
    say(tools.release());
    refreshHud();
  },
  cancel() {
    tools.cancel();
  },
  key(key, event) {
    const tool = TOOLS.find((t) => t.key === key);
    if (tool) {
      tools.select(tool.id);
      say(tool.hint);
      refreshHud();
      return;
    }
    if (key === ' ') {
      event.preventDefault();
      toggleSim();
    } else if (key === 'r') runCart();
    else if (key === 'escape') tools.cancel();
  },
});

// ---- loop ------------------------------------------------------------------

let last = performance.now();
let acc = 0;

function env() {
  const gust = world.challenge.gust * Math.sin(world.time * 1.4);
  return {
    gravityScale: Number(els.gravity.value),
    wind: Number(els.wind.value) + gust,
  };
}

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  acc += dt;
  const step = PHYSICS.fixedDt;
  let guard = 0;
  while (acc >= step && guard < 5) {
    acc -= step;
    guard++;
    const snapped = world.step(env());
    for (const link of snapped) {
      const mx = (link.a.x + link.b.x) / 2;
      const my = (link.a.y + link.b.y) / 2;
      renderer.dust.burst(mx, my, '#8a6b3f', 16, 200);
      sounds.snap();
    }
    // A stressed beam groans before it goes.
    if (now - lastCreak > 500) {
      const stressed = world.links.some((l) => !l.broken && l.kind === 'beam' && l.strain > PHYSICS.beamBreakStrain * 0.6);
      if (stressed) {
        sounds.creak();
        lastCreak = now;
      }
    }
    if (world.cart?.crossed && lastVerdict !== 'crossed') {
      lastVerdict = 'crossed';
      showResult('crossed');
      refreshHud();
    } else if (world.cart?.wrecked && lastVerdict !== 'wrecked') {
      lastVerdict = 'wrecked';
      showResult('wrecked');
      refreshHud();
    }
  }
  renderer.dust.step(dt);
  renderer.draw(world, { ghost: tools.ghost(), hover });
  requestAnimationFrame(frame);
}

// ---- screenshot scenes -----------------------------------------------------

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) {
  applyShot(world, shot);
  updateSliderLabels();
  refreshHud();
} else {
  say('Build mode — drag beams between the anchor bolts, then run the cart.');
  updateSliderLabels();
  refreshHud();
}

// ---- driver hook (screenshots + determinism checks read this) --------------

window.__bw = {
  world,
  ready: true,
  shot: shot ?? null,
  state() {
    return {
      mode: world.mode,
      challenge: world.challenge.id,
      cartX: world.cart ? Math.round(world.cart.body.x) : null,
      cartY: world.cart ? Math.round(world.cart.body.y) : null,
      breaks: world.breaks,
      crossed: Boolean(world.cart?.crossed),
      wrecked: Boolean(world.cart?.wrecked),
      running: Boolean(world.cart?.running),
      cost: world.costUsed(),
      time: Number(world.time.toFixed(2)),
    };
  },
};

requestAnimationFrame(frame);
