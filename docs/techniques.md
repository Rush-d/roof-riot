## Part 3: Multiplayer rules

These come before looks. A beautiful game that jitters is broken.

- **The server decides.** Browsers send inputs, never positions, hits or scores. The server checks every input for sense and rate.
- **One set of rules.** Movement and game rules live in one shared module with a fixed time step, used by server and browser. No drawing code, no `Math.random()`, no clock time in it.
- **My own character reacts at once.** Predict it locally and correct it smoothly when the server disagrees. I should never feel the correction in normal play.
- **Others are shown slightly in the past,** about 100 ms to start with, and blended between updates. Tune it by looking at it.
- **Show fast, confirm slowly.** Movement, swing, sound and sparks start immediately. Damage, points, pickups and wins appear only when the server confirms them. Decide for each action what the player sees when the server says no.
- **Effects never change the rules.** A hit pause or slow motion happens in the picture of the players involved. The match keeps running.
- **Be fair about delay.** Decide who wins a close call, write it down, and test it. For example, whoever aimed correctly on their own screen, up to a fixed limit.
- **Send little.** Only what changed and what the other player can see. Measure bytes per second per player.
- **Joining is easy.** One link, a name, and you're in. Late joiners see the correct state. A short disconnect keeps your place. An empty match closes itself.
- **Alone is not empty.** Decide early what one waiting player does: practice, or simple bots that send the same inputs as a person.

## Part 4: Techniques

### References

Before the first effect or action of a new kind, study a good one. Use my links or recordings. If you can't open a video from where you work, ask me for a short screen recording, extract the frames with ffmpeg, and step through them.

Write down as numbers in seconds, in `docs/targets.md`: how long the warning is, which frame is brightest, where the dark parts are, what the silhouette is, what lights up around it, what stays behind and for how long, and for impacts the contact frame, the stall, the break and the camera. Take the craft, not the design. Never put pictures from a video into the game.

Then put your own frames next to the reference, same moment and size. Name the three biggest differences, fix them, and compare again.

### Impact, for anything that hits something

1. **Contact** where the visible shapes touch. Movement, particles and sound start in the same frame.
2. **Resistance.** Only the things involved stall briefly, for example 0.04-0.09 s, longer for harder material.
3. **Failure.** Things break or give way at the end of the stall. Break sound, splinters and camera kick belong here.
4. **Flight.** Direction, speed and spin come from the hit and the masses, never from chance.
5. **Aftermath.** Parts land with sound and dust, slightly later.

Check the path between steps, so fast things can't pass through each other. When goals conflict: direction, weight, timing and sound first, then the reaction of what was hit, then particles, and the camera last.

### Effects

- Hot things cool in steps: small white core for 1-3 frames, rich colour, dark, smoke. Never the same brightness from start to end.
- Dark next to bright. An effect that is bright everywhere looks flat.
- A clear silhouette, such as a cone, ball, ring or column, with hard edges inside and soft glow only outside.
- Order: warning, flash, burst, body, aftermath. Something stays for a moment, such as embers, a crack or a pile.
- A flash lights its surroundings, on instantly and off in 0.15-0.3 s. Use a few reused lights without shadows.
- Design each effect for the camera it's seen from, and check that eight at once still leave the players readable.
- Build a small library once (dust, sparks, smoke, flash, debris, trail) and compose everything from it. Draw many particles in one call and reuse them.
- Avoid flat discs that turn to the camera as the main shape, and unedited stock fire.

### What I control

- It's never a frozen picture, even when idle.
- Power comes from the whole body or machine, not one moving part. Weight shifts before the movement starts, and parts start one after another.
- Exaggerate the silhouette when the camera is far away.
- Keep timing and key poses in data files, so they can be tuned without touching code.
- Input rules are explicit. For example, whether a press during a cooldown is dropped or stored.
- Find out which combination of moves I enjoy most and never break it.

### Characters and other players

- What someone is about to do is readable before it happens, also at 100 ms delay.
- I can tell every player apart at a glance, by shape or marking and not only by colour.
- Walk and run share one step cycle and blend by speed. No sliding feet.
- Animated people are the most expensive part here. If the game allows it, prefer vehicles, creatures or simple figures that can be moved well by code. If it needs animated people, test one complete character from file to game before planning more.

### Models and world

- Sizes in metres. One style for everything.
- Large shapes first, then breakup, then small detail. Nothing perfectly straight or evenly coloured.
- Collision uses simple shapes, never the full model.
- Repeated things are drawn in one call.

### Sound

- Recordings, not synthesised beeps. Different sounds per material and strength, with several variations.
- Impacts in layers: attack, body, low end, tail. No silence at the start of the file.
- Sounds of other players come from where they are, and are quieter than mine.
- You can't hear, so sound stays "not checked" until I've listened.

### Speed

- Start with a budget of 150 draw calls and 300,000 triangles in view, and a first download under 10 MB.
- The goal is 60 fps on my devices. Only readings from my devices count, so show frame rate and delay in test builds.
- Create nothing new inside the game loop. Reuse it.

