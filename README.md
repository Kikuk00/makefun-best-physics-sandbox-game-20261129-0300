[![make.fun](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Kikuk00/makefun-best-physics-sandbox-game-20261129-0300/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Kikuk00/makefun-best-physics-sandbox-game-20261129-0300/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

# Bridgewright — best physics sandbox game

A 2D physics sandbox: build bridges, towers and rope spans from beams and joints, then load them until they hold — or collapse. Pure JavaScript + HTML5 canvas, no dependencies; deterministic custom physics (gravity, constraints, breakable joints).

## Play

Serve the game folder and open it in a browser:

  node serve.ts

then open the address it prints. Drag to build, press play to run the physics, watch it stand or fall.

## Shots

- 1-bridge-crossing.jpg — a beam bridge carrying a crossing load
- 2-collapse.jpg — the same span failing under load
- 3-tower-topple.jpg — a stacked tower toppling
- 4-rope-span.jpg — a rope suspension span

## Entry

main.ts (Node 22, standard library only) copies game/ and screenshots/ into the output directory and writes output/dossier.json with the kit's vendored library, exactly as the competition asks.
