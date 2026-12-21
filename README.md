# LASSO

Loop out, close the loop, own the map. LASSO is a territory-capture arena game for the browser: leave your land, draw a trail, and get back home to claim everything you circled. If a rival runs right through your trail before you get back, you pop. Brushing past it isn't enough: their head has to cross the line. Crossing your own trail is fine.

**Play:** https://victordeglon.github.io/lasso/
**Play offline:** download [`lasso-offline.html`](https://victordeglon.github.io/lasso/lasso-offline.html) (one file, about 400 KB). It runs from your phone's or computer's storage, and saves your progress on that device.

## What's in it

- **Live arenas:** three bot matches that never stop, running on your device. Press Drop in and you join one of them at random. The bots fight each other as hard as they fight you, the leaderboard expands with a tap, and whoever owns 100% wins the arena, which then restarts on a new map.
- **Land stays whole:** if your land is cut in two, you keep the side you're standing in (or set out from) and the rest goes blank. A pocket your land rings all the way round fills in as yours. Nobody spawns on anyone's land: bots wait for open ground, and if an arena is full when you drop in, a bot or two leaves to make room. Combos only count real loops, not a few cells nipped off a bumpy edge. Territory, floor patches and the arena rim are drawn as straight runs and round corners.
- **Modes:** Classic (one life, own 90%), Blitz (2:30, respawns), Royale (closing storm), Teams (two crews share land), Duel.
- **Maps:** 36 hand-made arenas with soft, rounded edges that you slide along instead of sticking to. Some have extra detail: boulders, mixed hazards and denser ground art. There's also a Map Lab that mixes 15 shapes, 10 themes, 9 hazards and 7 rule sets. Hazards include ice, mud, boost pads, portals, black holes, pillars and mazes. The rule sets:
  - **Night:** you only see near you.
  - **Gold Rush:** loop up nuggets for bonus coins.
  - **Jetstream:** wind lanes push you along.
  - **Turbo, Arcade and Mega:** faster play, more power-ups, or a huge map with twice the rivals.
- **Bots:** four skill tiers (Rookie to Warlord) and five play styles. They plan loops, judge how long it takes them to get home against how close a rival is, and hunt open trails, each other's included. They can be beaten: they blunder under pressure and lower tiers react slower. Only a few may chase the same player at once, and they spawn spread out. Settings has their difficulty (Chill to Brutal), their aggression (Calm to Fierce) and how many fill each live arena. In Teams, bots are dealt out evenly and each crew gets a raider, a defender and a builder.
- **Sound:** soft mallet and bell effects and a generative lo-fi soundtrack, all synthesized in the browser. Capture chimes follow the music's current chord, and the track picks up while your trail is out.
- **Progression:**
  - Levels and Ascension.
  - A Conquest campaign with stars and bosses.
  - Daily and weekly quests, a daily challenge map and nemesis bots that remember you.
  - Abilities and perks.
  - Capsules, a daily shop, shard crafting and 32 achievements.
  - The Locker's Skins tab: swipe through all 67 skins on an animated stage with their trails and rarity effects, see exactly how each locked one unlocks, and equip from there.
  - Ten **signature sets** that only achievements unlock. Each has its own animated skin, trail and territory style. Bots never wear them, and online hosts only accept them from saves that pass the signature check.
- **Play with friends:**
  - **Online rooms:** rooms run on the LASSO server, so friends can join from any network: the website, a phone, or the downloaded file. Share a 5-letter code, or make the room public so it shows up in everyone's list. If the server can't be reached, your device hosts the room instead and friends connect to it directly (the room code is announced on public WebTorrent trackers, which only pass along the connection handshake).
  - **Public rooms:** three always-on rooms (The Plaza, Grand Arena, Rumble) run arena rounds back to back with bots in the empty seats. Star any public room to keep it in your list. A public room you make is saved to your device, so you can reopen it later under the same code and run it again.
  - **Pausing online:** with other people in the match, pausing takes you and your trail off the field and keeps your land. When you come back you reappear where your trail started. With only bots, the match waits for you. A dropped connection keeps your seat for 30 seconds.
  - **Nearby party (no internet, airplane mode is fine):** the captain shows a QR code, a friend scans it and shows a reply code, and the captain scans that back. The phones need Wi-Fi switched on and a shared Wi-Fi network or hotspot. They connect directly, without the internet. The page asks before it opens the camera. If a browser won't run the camera live, for example from the downloaded file, you can take a photo of the code or paste it as text instead. The captain picks the game, and bots fill the empty seats.
  - **No connection:** if you're offline, Create room starts the match with bots playing the other seats.

## Controls

- **Touch:** drag anywhere to steer with a small, faint floating joystick that fades further while you hold still. Settings can make it bold or hide it, and also offers a fixed stick and tap-to-turn. Tap the button or put a second finger down for your ability.
- **Keyboard:** arrows or WASD to steer, Space, Shift or E for the ability.
- **Mouse:** the head follows the pointer; click for the ability.

## Fair play

- The server (or the hosting device) runs the only real simulation. Clients send just their steering angle and ability presses, rate-limited and size-capped. The server also refuses other websites, malformed or oversized messages and floods, and its logs keep no addresses or names.
- Saves are signed, with a backup copy. A tampered save still loads, but earns half rewards and can't use earned cosmetics online.
- Rewards are capped by real match time, and rolling the clock back is detected.
- None of this makes cheating impossible in a game that runs entirely on your own device. It makes cheating unrewarding and keeps it out of other people's matches.

## Development

No dependencies. Node 18+.

```bash
npm run build   # writes docs/ (the site and the offline file) and build/dev (with debug hooks)
npm test        # build, land-rule scenarios, room and server checks, then soak-test 15 bot-only matches
npm run soak    # three live arenas headless for 10 sim-minutes with a stand-in player dropping in: glitch watch
```

- `src/js/*.js`: the game, in load order. `00`–`04` are the pure simulation (no DOM), which is also bundled headless to `build/sim.mjs` for `tools/simtest.mjs`.
- `build.mjs` inlines everything into one HTML file, strips the `// @dev-start … // @dev-end` blocks from the shipped build, and fails if a debug hook leaks.
- `docs/` is what GitHub Pages serves: `index.html` (installable PWA with a service worker) and `lasso-offline.html` (the same game with no PWA links).
- `server/` is the rooms server: `rooms.mjs` (lobby, public rooms, saved rooms, the match clock) and `ws.mjs` (a small WebSocket server), running the same `Room` (`src/js/04n-room.js`) a hosting browser runs. `server/deploy.sh [ssh-target] [remove]` puts it on a Linux box with Node 18+ behind Tailscale Funnel. `tools/roomtest.mjs` checks the room engine and `tools/servertest.mjs` plays a local copy of the server.
- `tools/icons.mjs` draws the app icons. `tools/checks.mjs` holds the glitch checks: land counts, no land on walls, no stale trails, no floating islands, no unfilled pockets, spawns only on open ground, no combo from a nibble, and heads that are on the map, out of walls and moving. `tools/simtest.mjs` runs them over 15 matches with gold accounting and speed; `tools/scenarios.mjs` builds boards by hand for each land rule; `tools/arenasoak.mjs` runs the live arenas for as long as you like (`node tools/arenasoak.mjs <minutes> [seed]`).
