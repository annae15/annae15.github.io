# Superpup: Cotton's adventure

This is a browser platform game about Cotton, a white Bichon Frise on a journey from the United States, across the ocean, and into a European castle. An alien general is making genetically modified (GNM) cats and living bombs to send to Earth. The story is a starter outline and is meant to be expanded.

The game uses plain JavaScript modules, HTML, CSS, and a canvas. It has no installed libraries, downloaded pictures, or sound files. Cotton and the animals are drawn directly on the canvas with layered shapes, shading, and facial details.

## Play

The game works best from a web server, because browsers restrict JavaScript modules when opening an HTML file directly from disk. On a computer with Python installed, open a terminal in this folder and run:

```text
python3 -m http.server 8000
```

Then visit `http://localhost:8000` in a browser. Stop the local server with **Ctrl+C** in that terminal. When the folder is published with GitHub Pages, the page can also be played from the website.

Use the story screen to begin. Complete a level to unlock the next map marker. Choose any unlocked marker to replay a level. The game remembers progress while the page is open.

## Controls

| Action | Keys |
| --- | --- |
| Run | `A` / `D` or `←` / `→` |
| Jump | `W`, `Z`, `Space`, or `↑` |
| Crouch | `S` or `↓` |
| Shoot when the pistol is equipped | `X` |
| Equip or put away the pistol | `Shift` |
| Activate the selected powerup | `Ctrl` |
| Pause and cycle the active powerup | `Alt` |

Click the game canvas if the keyboard does not respond. Some browsers may reserve `Alt`; if that happens, use the on-screen map/pause controls instead.

## Folder map

- `index.html` holds the story screen, level map, game canvas, and simple shop/pause panel.
- `style.css` styles those page parts and adapts them to smaller screens.
- `game.js` connects the screens and shared systems: keyboard input, game progress, enemies, powerups, drawing, and the frame loop.
- `engine.js` contains reusable physics, collisions, platforms, and level object creation.
- `levels/level-01.js` through `levels/level-35.js` each describe one level's name, world, story note, and special rules. The shared engine turns those descriptions into playable spaces.

## The worlds

There are 35 level modules:

1. **The Meadows (1–2):** safe introductions to movement and coins; no enemies or health bar.
2. **The Dark Forest (3–14):** level 3 introduces Cotton's Air powerup, two cats, a green grenade, and health. Thorny paths and more enemy types follow.
3. **The Ocean Crossing (15–24):** ship levels end at the captain's cabin; some platforms move.
4. **The Factory (25–28):** flip one switch in each level to shut down its machine. The first factory level has the most enemies.
5. **The Castle (29–34):** a dark route toward the alien general.
6. **Final Boss (35):** hit the alien general ten times. The general throws three grenades every five seconds; each hit removes two health.

Levels use eight deterministic route patterns, mixed with each world's own hazards, enemies, and moving platforms. Routes include rolling hills, raised ridges, gaps, stepping-stone platforms, and cave passages with sloped entrances and exits. Coins, enemies, hazards, and goals follow the local terrain, and the camera dips to show Cotton's underground route.

## Game rules

- **Movement and physics:** Cotton accelerates through a gravity-and-platform system with walkable slopes. Raised platforms, moving ship platforms, and mud affect how the level feels. A long fall costs two health unless Air is active.
- **Coins:** levels contain 60–70 coins. The total carries between levels; a coin already collected stays collected if you replay the level during the same visit.
- **Health:** the Forest introduces 10 health, up to 15 maximum. Food bowls restore two. Health carries into the next level. If it reaches zero, the current level restarts with two health and Cotton loses his powerups.
- **Enemies:** ordinary GNM cats and armored cats are defeated by jumping on them. Pistol shots cannot defeat armored cats. Touching a regular cat deals one health; armored cats also deal one. Touching a Spiky Collar Cat deals four, but jumping on one safely defeats it and awards two coins.
- **Grenades:** a green grenade explodes on contact and deals four health. A black grenade deals one on contact; jumping on one sends it away with a five-second fuse, and its nearby explosion deals four.
- **Powerups:** bump a solid, standable `?` block from underneath to find Bark (push nearby enemies, two-second refill), Stand (15 seconds invulnerability, 30-second refill), Stomp (clear nearby enemies, 10-second refill), or Air (slow falling and prevent fall damage). Use `Ctrl` to activate the selected powerup; use `Alt` to pause and cycle through ones collected.
- **Pistol and shop:** the pistol is hidden in a secret high nook in level 6. Cotton starts a level with 15 bullets once it is found. `Shift` equips it and `X` fires toward the nearest enemy in the direction Cotton faces. Buy ten extra bullets for 100 coins from the between-level panel.
- **Factory:** walk into the glowing switch to shut down that level's machine before reaching the exit.
- **Thorns:** touching thorns drains one health about once per second.

## How to change things

To change a level's title or story note, open its file under `levels/`. For example, `levels/level-03.js` contains the first forest-level introduction. To add or tune shared movement and collisions, look in `engine.js`. To adjust enemies, powerup effects, controls, or how the map behaves, look in `game.js`. Colors, spacing, and buttons live in `style.css`.

Try changing one small thing at a time, save, then refresh the page. A spelling mistake in a JavaScript file can stop the game from loading; the browser's developer console can show which file and line needs attention.

## Beta notes

This version uses stylized 2D canvas illustrations instead of the design document's future 3D-rendered sprites. It has no music or sound effects. Progress and collected coins are kept only while the page remains open; saved games can be added later. Level balance, artwork, and story details are expected to change.
