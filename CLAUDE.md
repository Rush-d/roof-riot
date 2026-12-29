# Roof Riot: multiplayer parkour racing (three.js, PeerJS/WebRTC, no server: same setup as Fort Wizards)
- `npm run dev` starts the game (5173). `npm test` checks types, plays 6 bot races without graphics and a simulated online race with delay and loss.
- `shared/` holds the rules and the course. No drawing, clock or Math.random in `sim.ts`: captain and guests both run it, one input per 1/60 s step. All feel numbers are in `T` in `sim.ts`; the course is data in `track.ts`.
- Every new field of a racer that `step` reads or writes must also be in `shared/wire.ts`, or prediction drifts (startup throws if forgotten).
- One player's device is the captain (`HostSession` in `client/net.ts`): it runs `Match` and decides hits, pickups, places. Guests predict their own runner and repeat unanswered inputs on top of the captain's word (`GuestSession.fix`); others are drawn 100 ms in the past. `client/peer.ts` finds people by four letter code; if the captain leaves, the next in line reopens the code one generation later and a new race starts.
- Publishing: `npm run build`, then the contents of `dist` go to the `gh-pages` branch (`tools/publish.sh`), which GitHub Pages serves.
- Close calls: a disc bends towards the racer the thrower aimed at (`homing`), and the captain's positions decide.
- Look before saying done: `node tools/look.mjs`, `tools/moments.mjs`, `tools/poses.mjs`; phone screens: `tools/phone.mjs`; three real browsers over WebRTC: `node tools/pilot.mjs <lag ms> <seconds> [leave|cut]` (SMALL=1 for speed; build first; its ping reads far too high whenever lag > 0, because timers starve at 10 fps); many guests on a pretend clock: `tsx tools/net.ts <lag> <guests> <seconds> <loss> [--cut]`.
- Sound has never been heard by Claude: it stays "not checked" until the owner has listened.
- Working rules in full: docs/techniques.md
