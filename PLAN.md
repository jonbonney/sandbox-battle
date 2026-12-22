# Sandbox Battle

A single-player browser game set in a backyard sandbox. You pack a sandcastle, then defend it from the inside.

## Fantasy

It is a bright afternoon in a real kid's sandbox: wooden planks, dry sand, a plastic bucket, a shovel, and army men left on the rim. There are two ways to play in that same box.

- **Build.** You stay above the sandbox and sculpt a castle with semi-realistic sand. The bucket is the main tool. You stamp packed towers, and sand that is piled too steep slumps instead of hovering in perfect stacks.
- **Battle.** You shrink to toy size and play as a plastic soldier inside the castle you just made. Other toys climb in off the grass. Survive the waves.

Saves and controls are local. Battle can also be played as peer-to-peer co-op for up to four players; see **Multiplayer** below. There is still no game server and no account.

## Pillars

1. The castle you build is the level you fight in. There is one sandbox, not a separate editor map and a separate shooter map.
2. Sand behaves like sand. Volume is added and removed, and steep slopes relax toward a rest angle.
3. The tone stays a backyard. Wood, sand, and primary-colored plastic. No magic UI, no health potions, no loot.
4. The menus stay plain HTML, CSS, and JavaScript. The 3D world uses Three.js. No UI framework and no game engine beyond that renderer. Save/load and game rules stay our code.

## Modes

### The yard (main menu)

The menu is the backyard itself: sky, grass, and the sandbox. From here the player picks Build, Battle, or How to play. Battle always loads the last castle saved in this browser. If they have never built one, Battle uses a small default castle (a keep, four corner towers, and a moat) so the mode can be tried immediately.

### Build

The build camera floats above the sandbox. It is not first person and it is not locked to an orbit. WASD moves it, the mouse looks around, Space rises, and Shift descends. The player can fly in close to a tower or pull back and see the whole box.

The world is a heightmap:

| | |
| --- | --- |
| Sandbox | 2.4 m by 1.8 m, the size of a real plastic or wooden play box |
| Grid | 48 by 36 cells, 5 cm each |
| Height | Stored per cell in millimeters. 0 is the wooden floor. Towers top out around 400 mm so a bucket tower is tall next to an army man |

**Tower.** Equipped with `1` or the hotbar. It leaves a turret with feet that stay inside the tower wall.

**Wall.** Equipped with `2` or the hotbar. It is smaller than the tower and flat on top, so dragged dumps read as a wall.

**Ramp.** Equipped with `3` or the hotbar. It slopes up, away from the camera, until it reaches the wall height.

**Hill.** Equipped with `4` or the hotbar. It is a sand mound with a rounded top and a base that slopes out onto the sand. The scroll wheel sets its height, from nearly flat up to the height of a tower.

**Fence.** Equipped with `5` or the hotbar. Press `R` to turn the popsicle-stick fence in 45° steps. Click for a single segment or drag along the rails to extend a straight run in either direction.

**NPC.** Equipped with `6` or the hotbar. Click to place a standing toy avatar for scale. The avatar and fence are both about half the visible height of a sand wall.

The cursor shows where the next piece will land, and click or drag places it. The first version is one height only: a second piece on the same spot does not stack higher. Overlapping pieces are left overlapping.

**Shovel (second tool).** The shovel subtracts a scoop and runs the same relax step, so a moat has crumbled edges instead of a perfect trench.

**Hand (later).** A pat that lowers a peak and spreads it, for walks and ramparts.

The player marks one cell as the keep (a little paper flag). That cell is what the attackers want. If they never place it, the keep defaults to the highest cell.

Build controls, once the mode exists:

| Input | Action |
| --- | --- |
| WASD | Move the floating camera |
| Mouse | Look around |
| Space / Shift | Rise / descend |
| Right-drag | Look around |
| 1 | Equip or put away the tower |
| 2 | Equip or put away the wall |
| 3 | Equip or put away the ramp |
| 4 | Equip or put away the hill |
| 5 | Equip or put away the fence |
| 6 | Equip or put away the NPC |
| R | Rotate the fence or NPC preview 45° |
| Scroll wheel | Change the hill height while the hill tool is equipped |
| Left click / drag | Place pieces with the equipped tool |
| 4 | Shovel |
| F | Plant or move the keep flag |
| Ctrl+Z / Ctrl+Y | Undo / redo |
| Esc | Open the build menu: Resume, Save, or Save & exit |

If any castle is already saved, Build opens a builds page. From there the player can open one saved build or start a new one. Saving updates only the build that is open. A new build gets its own slot on the first save. The saves live in `localStorage` under `sandbox-battle/v1`. A later heightmap castle can use the same key. The planned heightmap object is:

```json
{
  "version": 1,
  "name": "Low tide",
  "gridW": 48,
  "gridH": 36,
  "cellMm": 50,
  "heights": [0],
  "keep": [24, 18]
}
```

`heights` is a row-major list of `gridW * gridH` millimeters. Several named slots can live in that save. There is no account and no server.

### Battle

First person, at the scale of a plastic army man, the same height as the NPC figure in Build (about 44 mm). A bucket tower is a building. Battle loads the most recently saved build, or a default keep with four corner towers if nothing is saved.

The player walks on the sand and on every placed piece. Ramps and hills are walkable. Faces steeper than about 52° block movement. Walking forward into one of those faces climbs it, and the soldier steps onto the top once their feet clear the edge. That works on towers, walls, fences, and the sandbox planks, so the soldier can climb out onto the grass and back in.

The toolbar holds five toy weapons. `1`–`5` or the scroll wheel switches between them, and switching cancels a reload. Hits kick up a small puff and leave a mark.

| Slot | Weapon | Magazine / reserve | Behavior |
| --- | --- | --- | --- |
| 1 | Machine gun | 30 / 90 | Automatic while held. Spread grows with recoil |
| 2 | Shotgun | 6 / 24 | One click fires 9 pellets in a wide cone, then pumps |
| 3 | Rocket launcher | 1 / 6 | A slow rocket with a smoke trail. It explodes on contact and leaves a scorch |
| 4 | Ray gun | 20 / ∞ | Automatic beam. `R` swaps in a fresh energy cell |
| 5 | Bat | — | Short-reach swing in front of the soldier |

Attackers spawn on the grass just outside the planks and path toward the keep. They can walk any slope the player can. They do not shoot at first. They march, climb, and try to reach the flag. The player stops them with a spring shooter: short-range hitscan, a visible plastic dart, a small magazine, and a manual reload. Space is tight, so the gun should feel like a toy, not a rifle from a military shooter.

A run is a handful of waves that get denser, then a quiet second between them. The run ends when the player runs out of health, or when an attacker stays on the keep for a few seconds and pulls the flag down. Clearing the last wave wins. There is no base-building during a wave. Patching the castle with the bucket can be a later between-wave action. It is not part of the first battle.

Battle controls:

| Input | Action |
| --- | --- |
| Mouse | Look |
| W A S D | Move |
| Space | Jump |
| Shift | Run |
| W into a steep face | Climb |
| Left click | Fire or swing (hold for automatic weapons) |
| R | Reload |
| 1–5 / Scroll wheel | Switch weapon |
| Esc | Pause: Resume or Back to the yard |

Pointer lock is required for mouse look, with a click-to-start pause so the browser can ask for it.

### Multiplayer (co-op Battle)

Up to four players defend one flag together. There is no game server: browsers connect directly over WebRTC. [Trystero](https://github.com/dmotz/trystero), vendored in `vendor/trystero/` like Three.js, finds peers through public relays using a room code.

**Host-authoritative.** The player who opens the room is the host and runs the real game: waves, bug AI, flag health, win and lose. Guests move their own soldier and fire locally so the controls feel instant, but anything that changes the shared world goes through the host.

| Message | Direction | Rate | Contents |
| --- | --- | --- | --- |
| `welcome` | host → joiner | once | Castle pieces, flag, wave, live bugs, blast history (so craters match) |
| `pose` | everyone → everyone | ~20 Hz | Position, look, crouch, weapon |
| `bugs` | host → guests | ~15 Hz | Per bug: id, type, position, facing, mode, health, dead |
| `hit` | guest → host | per hit | Bug id, damage, direction, pierce |
| `shot` | everyone → everyone | per shot | Tracer, beam, and muzzle flash, cosmetic only |
| `blast` | shooter → everyone | per rocket | Explosion point; every client carves locally (craters only remove sand, so order doesn't matter) |
| `event` | host → everyone | as needed | Wave start and clear, flag planted or hit, bite on a player, kill, game over |

**Rules.**
- The host places the flag.
- Each player has their own health. A dead player spectates and respawns when the current wave is cleared.
- The match is lost when the flag falls or every player is dead.
- Wave clears heal and refill everyone. The kill counter is the team total.
- Friendly fire is off.
- If the host leaves, the match ends. If a guest leaves, their soldier is removed and the bugs retarget.
- Players on different game versions can't join each other.

**Code.**
- `js/net/room.js` wraps Trystero, with an in-memory transport for tests.
- `insects.js` gains bug ids, targeting across several players, and a puppet mode for guests (interpolated, but still animated and hittable).
- `weapons.js` sends hits to the host on guests.
- `js/battle/remote-players.js` draws teammates using the NPC soldier figure with a color and name tag.
- The Battle screen offers Solo, Host (room code and invite link), or Join, plus a lobby.

**Milestones.** Each step is tested with two browser tabs on localhost.
1. See each other in the host's castle.
2. Shared bugs and waves.
3. Shared combat and craters.
4. Flag, death, and game-over rules.
5. Joining mid-match, disconnects, a backgrounded host tab, and an optional TURN relay.
6. Publish to GitHub Pages, since WebRTC needs `https://`.

## Presentation

Noon backyard light. Sand is warm and a little damp in the low spots. Toys are solid red, blue, and green plastic. The wooden box has thick planks and a hard shadow on the grass.

The main menu is built in HTML and CSS, because it is a screen full of buttons, not a 3D view. Build and Battle render the sandbox with Three.js.

Rendering order:

1. **Build sandbox.** A Three.js scene: grass, a wooden box, and a sand heightfield. A floating camera flies with WASD and mouse look.
2. **Sand tools.** The same heightfield mesh is rewritten when the bucket stamps or the shovel digs. Build stays on the floating camera.
3. **Battle.** The same sandbox mesh, seen from a first-person camera at toy scale. The shooter waits until the castle you see in Build is the castle you stand in.
4. **Toys.** The soldier, the darts, and the attackers are simple meshes in that same scene. They stay plastic before we chase detail.

Three.js is vendored in `vendor/three` so the game does not depend on a CDN.

Audio, when we add it, is generated with the Web Audio API (a pack thud, a slump hiss, a spring click). No audio library and no required sound files.

## Project layout

```
index.html              entry, one page, screens swap inside #app
PLAN.md                 this document
css/base.css            reset, colors, type
css/shell.css           yard, sandbox frame, toy props
css/menu.css            menu, mode panels, how-to-play
js/router.js            screen registry and hash routes
js/ui.js                shared yard markup
js/main.js              boot
js/screens/menu.js      the yard
js/screens/build.js     Build screen shell
js/screens/battle.js    Battle screen shell, HUD, pause card
js/build/app.js         Three.js renderer loop
js/build/sandbox.js     grass, wooden box, sand mesh
js/build/fly-camera.js  floating WASD and mouse camera
js/battle/app.js        Battle renderer loop, castle loading, pointer lock
js/battle/terrain.js    ground height under any point, from the sand and pieces
js/battle/player.js     first-person walk, run, jump, climb
js/battle/weapons.js    weapon slots, ammo, firing, rockets, switching
js/battle/viewmodels.js held weapon models
js/battle/effects.js    puffs, marks, beams, explosions
js/battle/sounds.js     synthesized weapon sounds
css/build.css           Build HUD
css/battle.css          Battle HUD
vendor/three/           Three.js
```

Later files, not created yet:

```
js/sim/heightmap.js     stamp, dig, rest-angle relax
js/battle/waves.js
```

Screens are plain objects with `render`, `enter`, and `leave`. The router mounts one at a time and mirrors it in the hash (`#/menu`, `#/build`, `#/battle`) so refresh and the back button work. No bundler. Menu scripts are regular files. The 3D build code is an ES module, loaded when Build opens, and it needs a local server because modules do not load from `file://`.

## Flow

```
Yard
  ├─ Build  → sculpt → save to localStorage → Yard
  └─ Battle → load last castle or the default → waves → win / lose → Yard
```

Esc in either mode returns to a pause layer first, then to the yard, so a misclick does not throw away an unsaved sculpt. Build prompts if the heightmap differs from the last save.

## Milestones

1. **Yard.** Plan, project skeleton, and the main menu. Done means the backyard screen is playable with the keyboard and a pointer, and Build / Battle / How to play all open and return.
2. **Sandbox.** Three.js box, sand surface, and a floating camera with WASD and mouse look.
3. **Sand.** Heightmap, bucket stamp, relax step, shovel, undo. No shooter yet.
4. **Keep.** Flag placement, named saves, load the last castle from the yard.
5. **Waves.** Walk camera on the sand, one attacker type, spring shooter, win and lose, the default castle if nothing is saved.
6. **Toy box.** More wave variety, between-wave breath, a real win screen. Only after this do we talk about a second tool in battle or anything online.

## Not in this version

- Competitive multiplayer, accounts, public matchmaking, or a game server.
- A level editor beyond the sandbox sculpt.
- Kind of enemies that need pathfinding in 3D space outside the heightmap (flying toys can wait).
- Mobile touch controls. The page should fit a phone, but the game is aimed at a keyboard and mouse.
- UI frameworks, game engines other than Three.js, or a bundler.
