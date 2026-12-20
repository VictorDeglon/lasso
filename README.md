# LASSO

Loop out, close the loop, own the map. LASSO is a territory-capture arena game for the browser: leave your land, draw a trail, and get back home to claim everything you circled. If a rival touches your trail before you get back, you pop.

**Play:** https://victordeglon.github.io/lasso/
**Play offline:** download [`lasso-offline.html`](https://victordeglon.github.io/lasso/lasso-offline.html) (one file, about 400 KB). It runs from your phone's or computer's storage, and saves your progress on that device.

## What's in it

- **Modes:** Classic (one life, own 90%), Blitz (2:30, respawns), Royale (closing storm), Teams (two crews share land), Duel.
- **Maps:** 36 hand-made arenas, plus a Map Lab that mixes 15 shapes, 10 themes, 9 hazards and 7 rule sets. Hazards include ice, mud, boost pads, portals, black holes, pillars and mazes. The rule sets:
  - **Night:** you only see near you.
  - **Gold Rush:** loop up nuggets for bonus coins.
  - **Jetstream:** wind lanes push you along.
  - **Turbo, Arcade and Mega:** faster play, more power-ups, or a huge map with twice the rivals.
- **Bots:** four skill tiers (Rookie to Warlord) and five play styles. They plan loops, judge how long it takes them to get home against how close a rival is, and hunt open trails. They can be beaten: they blunder under pressure and lower tiers react slower. In Teams, bots are dealt out evenly and each crew gets a raider, a defender and a builder.
- **Progression:**
  - Levels and Ascension.
  - A Conquest campaign with stars and bosses.
  - Daily and weekly quests, a daily challenge map and nemesis bots that remember you.
  - Abilities and perks.
  - Capsules, a daily shop, shard crafting and 32 achievements.
  - Ten **signature sets** that only achievements unlock. Each has its own animated skin, trail and territory style. Bots never wear them, and online hosts only accept them from saves that pass the signature check.
- **Play with friends:**
  - **Online rooms:** share a 5-letter code. Your device hosts the match and the bots, and peers connect directly with WebRTC. The room code is announced on public WebTorrent trackers, which only pass along the connection handshake.
  - **Nearby party (no internet):** phones on the same Wi-Fi or hotspot pair by scanning QR codes. One phone is the captain and picks the game, and bots fill the empty seats.
  - **No connection:** if you're offline, Create room starts the match with bots playing the other seats.

## Controls

- **Touch:** drag anywhere to steer with a floating joystick. Settings also has a fixed stick and tap-to-turn. Tap the button or put a second finger down for your ability.
- **Keyboard:** arrows or WASD to steer, Space, Shift or E for the ability.
- **Mouse:** the head follows the pointer; click for the ability.

## Fair play

- The host runs the only real simulation. Clients send just their steering angle and ability presses, rate-limited and size-capped.
- Saves are signed, with a backup copy. A tampered save still loads, but earns half rewards and can't use earned cosmetics online.
- Rewards are capped by real match time, and rolling the clock back is detected.
- None of this makes cheating impossible in a game that runs entirely on your own device. It makes cheating unrewarding and keeps it out of other people's matches.

## Development

No dependencies. Node 18+.

```bash
npm run build   # writes docs/ (the site and the offline file) and build/dev (with debug hooks)
npm test        # build, then soak-test 15 bot-only matches across maps and modes
```

- `src/js/*.js`: the game, in load order. `00`–`04` are the pure simulation (no DOM), which is also bundled headless to `build/sim.mjs` for `tools/simtest.mjs`.
- `build.mjs` inlines everything into one HTML file, strips the `// @dev-start … // @dev-end` blocks from the shipped build, and fails if a debug hook leaks.
- `docs/` is what GitHub Pages serves: `index.html` (installable PWA with a service worker) and `lasso-offline.html` (the same game with no PWA links).
- `tools/icons.mjs` draws the app icons; `tools/simtest.mjs` checks the simulation's invariants (land counts, no land on walls, no stale trails, gold accounting) and its speed.
