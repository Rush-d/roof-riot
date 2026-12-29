# Roof Riot: multiplayer parkour racing (three.js, Colyseus 0.18)
- `npm run dev` starts server (2567) and game (5173). `npm test` checks types and plays 6 bot races without graphics.
- `shared/` holds the rules and the course. No drawing, clock or Math.random in `sim.ts`: server and browser both run it, one input per 1/60 s step. All feel numbers are in `T` in `sim.ts`; the course is data in `track.ts`.
- Every new field of a racer that `step` reads or writes must also be in `shared/schema.ts`, or prediction drifts (startup throws if forgotten).
- The server decides hits, pickups, places. Own movement is predicted with Colyseus `predict.reconciler`; others are drawn 100 ms in the past.
- Close calls: a disc bends towards the racer the thrower aimed at (`homing`), and the server's positions decide.
- Look before saying done: `node tools/look.mjs`, `tools/moments.mjs`, `tools/poses.mjs`; two real browsers: `node tools/pilot.mjs <lag ms> <seconds> [1 = cut the connection]`; many clients: `tsx tools/net.ts <lag> <clients> <seconds>`.
- Sound has never been heard by Claude: it stays "not checked" until Andreas has listened.
- Working rules in full: docs/techniques.md
