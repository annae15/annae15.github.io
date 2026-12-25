"use strict";

import {
  VIEW_WIDTH, VIEW_HEIGHT, FLOOR_Y, PLAYER_HEIGHT, createLevel, makePlayer,
  movePlayer, overlaps, stepPlatforms
} from "./engine.js";

const canvas = document.getElementById("game-canvas");
const context = canvas.getContext("2d");
const statusMessage = document.getElementById("game-status");
const homeScreen = document.getElementById("home-screen");
const startButton = document.getElementById("start-button");
const continueButton = document.getElementById("continue-button");
const levelMap = document.getElementById("level-map");
const mapButton = document.getElementById("map-button");
const restartButton = document.getElementById("restart-button");
const overlay = document.getElementById("shop-panel");
const overlayTitle = document.getElementById("overlay-title");
const overlayMessage = document.getElementById("overlay-message");
const shopButton = document.getElementById("shop-button");
const overlayMapButton = document.getElementById("overlay-map-button");
const resumeButton = document.getElementById("resume-button");

if (!context) throw new Error("Superpup needs a browser that supports canvas.");

const levelModules = await Promise.all(
  Array.from({ length: 35 }, (_, index) => {
    const number = String(index + 1).padStart(2, "0");
    return import(`./levels/level-${number}.js`);
  })
);
const levelDefinitions = levelModules.map((module) => module.default);

const powerupNames = ["Bark", "Stand", "Stomp", "Air"];
const game = {
  level: null,
  player: null,
  levelNumber: 1,
  unlocked: 1,
  completed: new Set(),
  collectedCoins: new Set(),
  coins: 0,
  health: null,
  maxHealth: 15,
  powerups: new Set(),
  selectedPowerup: "Bark",
  cooldowns: { Bark: 0, Stand: 0, Stomp: 0 },
  effects: { Stand: 0, Air: 0 },
  pistolUnlocked: false,
  pistolActive: false,
  ammo: 0,
  cameraX: 0,
  cameraY: 0,
  keys: new Set(),
  pressed: new Set(),
  lastFrame: 0,
  lastDamage: -10,
  thornClock: 0,
  lostHealthThisLife: false,
  paused: false,
  ended: false,
  won: false,
  messageTimer: 0
};

const controls = new Set([
  "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space",
  "KeyA", "KeyD", "KeyW", "KeyS", "KeyZ", "KeyX",
  "ControlLeft", "ControlRight", "ShiftLeft", "ShiftRight", "AltLeft", "AltRight"
]);

window.addEventListener("keydown", (event) => {
  if (!controls.has(event.code)) return;
  if (event.target instanceof HTMLElement && event.target.closest("button")) return;
  event.preventDefault();
  const firstPress = !game.keys.has(event.code);
  if (firstPress) game.pressed.add(event.code);
  game.keys.add(event.code);
  if (firstPress && (event.code === "AltLeft" || event.code === "AltRight")) openMenu();
  if (firstPress && (event.code === "ShiftLeft" || event.code === "ShiftRight")) togglePistol();
  if (firstPress && (event.code === "ControlLeft" || event.code === "ControlRight")) activatePowerup();
});

window.addEventListener("keyup", (event) => game.keys.delete(event.code));
window.addEventListener("blur", () => game.keys.clear());
canvas.addEventListener("click", () => canvas.focus({ preventScroll: true }));
startButton.addEventListener("click", () => startLevel(1));
continueButton.addEventListener("click", () => startLevel(game.unlocked));
restartButton.addEventListener("click", () => startLevel(game.levelNumber));
mapButton.addEventListener("click", showMap);
overlayMapButton.addEventListener("click", showMap);
resumeButton.addEventListener("click", closeOverlay);
shopButton.addEventListener("click", buyAmmo);

function renderMap() {
  levelMap.replaceChildren();
  levelDefinitions.forEach((definition) => {
    const button = document.createElement("button");
    const unlocked = definition.id <= game.unlocked;
    button.textContent = game.completed.has(definition.id) ? `${definition.id} ✓` : String(definition.id);
    button.title = `${definition.title}${unlocked ? "" : " (locked)"}`;
    button.disabled = !unlocked;
    button.classList.toggle("locked", !unlocked);
    button.addEventListener("click", () => startLevel(definition.id));
    levelMap.append(button);
  });
  continueButton.hidden = game.completed.size === 0;
  startButton.hidden = game.completed.size !== 0;
}

function showMap() {
  game.paused = true;
  game.keys.clear();
  overlay.hidden = true;
  canvas.hidden = true;
  homeScreen.hidden = false;
  mapButton.hidden = true;
  restartButton.hidden = true;
  statusMessage.textContent = "Choose an unlocked trail marker for Cotton.";
  renderMap();
}

function startLevel(number) {
  const definition = levelDefinitions[number - 1];
  if (!definition || number > game.unlocked) return;
  game.levelNumber = number;
  game.level = createLevel({
    width: 3500 + (number % 4) * 180,
    ...definition
  });
  game.player = makePlayer();
  game.cameraX = 0;
  game.cameraY = 0;
  game.paused = false;
  game.ended = false;
  game.won = false;
  game.keys.clear();
  game.pressed.clear();
  game.thornClock = 0;
  game.lastDamage = -10;
  game.lostHealthThisLife = false;
  if (number >= 3 && game.health === null) game.health = 10;
  if (number === 3) {
    game.powerups.add("Air");
    game.selectedPowerup = "Air";
  }
  if (game.pistolUnlocked) game.ammo = Math.max(game.ammo, 15);
  homeScreen.hidden = true;
  overlay.hidden = true;
  canvas.hidden = false;
  mapButton.hidden = false;
  restartButton.hidden = false;
  const foundAir = number === 3 ? " Cotton found the Air powerup!" : "";
  statusMessage.textContent = `Level ${number}: ${definition.title}. ${definition.story}${foundAir}`;
  canvas.focus({ preventScroll: true });
}

function restartAfterDeath() {
  game.health = 2;
  game.powerups.clear();
  game.pistolActive = false;
  game.effects.Stand = 0;
  game.effects.Air = 0;
  game.cooldowns = { Bark: 0, Stand: 0, Stomp: 0 };
  startLevel(game.levelNumber);
  game.health = 2;
  statusMessage.textContent = "Cotton caught her breath and has 2 health. Try the level again!";
}

function damage(amount, reason) {
  if (game.health === null || game.levelNumber < 3 || game.effects.Stand > 0 || game.player.invulnerable > 0) return;
  const now = game.level.elapsed;
  if (now - game.lastDamage < 0.75) return;
  game.lastDamage = now;
  game.player.invulnerable = 0.8;
  game.health = Math.max(0, game.health - amount);
  game.messageTimer = 1.6;
  statusMessage.textContent = `${reason} Cotton takes ${amount} damage.`;
  if (game.health <= 0) restartAfterDeath();
}

function openMenu() {
  if (!game.level || game.ended) return;
  game.paused = true;
  const choices = [...game.powerups];
  if (choices.length) {
    const current = choices.indexOf(game.selectedPowerup);
    game.selectedPowerup = choices[(current + 1) % choices.length];
  }
  overlayTitle.textContent = "Paused";
  overlayMessage.textContent = game.powerups.size
    ? `Active powerup: ${game.selectedPowerup}. Alt cycles powerups; Ctrl activates one.`
    : "Take a breather. Find question blocks to discover powerups.";
  shopButton.hidden = !game.pistolUnlocked;
  overlayMapButton.hidden = false;
  resumeButton.hidden = false;
  overlay.hidden = false;
}

function closeOverlay() {
  overlay.hidden = true;
  game.paused = false;
  canvas.focus({ preventScroll: true });
}

function togglePistol() {
  if (!game.level || !game.pistolUnlocked) return;
  game.pistolActive = !game.pistolActive;
  statusMessage.textContent = game.pistolActive
    ? `Pistol ready: ${game.ammo} bullets. Press X to shoot.`
    : "Pistol put away.";
}

function activatePowerup() {
  if (!game.level || game.paused) return;
  const name = game.selectedPowerup;
  if (!game.powerups.has(name) || (game.cooldowns[name] || 0) > 0) return;
  if (name === "Bark") {
    for (const enemy of game.level.enemies) {
      if (enemy.alive) {
        enemy.x += Math.sign(enemy.x - game.player.x || 1) * 230;
      }
    }
    game.cooldowns.Bark = 2;
    statusMessage.textContent = "BARK! Nearby enemies are pushed away.";
  } else if (name === "Stand") {
    game.effects.Stand = 15;
    game.cooldowns.Stand = 30;
    statusMessage.textContent = "Cotton stands tall and is invincible for 15 seconds!";
  } else if (name === "Stomp") {
    for (const enemy of game.level.enemies) {
      if (enemy.alive && enemy.type !== "boss" && Math.abs(enemy.x - game.player.x) < 230) enemy.alive = false;
    }
    game.cooldowns.Stomp = 10;
    statusMessage.textContent = "STOMP! Nearby enemies are cleared.";
  } else if (name === "Air") {
    game.effects.Air = 9999;
    statusMessage.textContent = "Air powerup active: gentle falls and no fall damage.";
  }
}

function buyAmmo() {
  if (!game.pistolUnlocked) return;
  if (game.coins < 100) {
    overlayMessage.textContent = `Cotton has ${game.coins} coins. She needs 100 to buy 10 bullets.`;
    return;
  }
  game.coins -= 100;
  game.ammo += 10;
  overlayMessage.textContent = `Bought 10 bullets. Cotton now has ${game.ammo}.`;
}

function shoot() {
  if (!game.pistolUnlocked || !game.pistolActive || game.ammo <= 0) return;
  game.ammo -= 1;
  const target = game.level.enemies
    .filter((enemy) => enemy.alive && Math.sign(enemy.x - game.player.x) === game.player.facing)
    .sort((a, b) => Math.abs(a.x - game.player.x) - Math.abs(b.x - game.player.x))[0];
  const direction = target ? Math.sign(target.x - game.player.x) : game.player.facing;
  game.level.projectiles.push({
    x: game.player.x + (direction > 0 ? game.player.width : 0),
    y: game.player.y + game.player.height * 0.45,
    vx: direction * 620, owner: "cotton", life: 1.8
  });
}

function dropPowerup(block) {
  block.used = true;
  const name = powerupNames[Math.floor(Math.random() * powerupNames.length)];
  game.powerups.add(name);
  game.selectedPowerup = name;
  statusMessage.textContent = `${name} powerup found! Press Ctrl to use it.`;
}

function checkCollections() {
  const player = game.player;
  const level = game.level;
  for (const coin of level.coins) {
    const key = `${level.id}:${coin.id}`;
    coin.collected = coin.collected || game.collectedCoins.has(key);
    if (!coin.collected && overlaps(player, coin)) {
      coin.collected = true;
      game.collectedCoins.add(key);
      game.coins += 1;
    }
  }
  for (const block of level.questionBlocks) {
    if (!block.used && player.hitBlockId === block.id) {
      dropPowerup(block);
    }
  }
  if (game.health !== null && level.id >= 3) {
    const bowl = level.foodBowl;
    if (level.id % 3 === 0 && overlaps(player, bowl) && !level.bowlCollected) {
      level.bowlCollected = true;
      game.health = Math.min(game.maxHealth, game.health + 2);
      statusMessage.textContent = "Food bowl! Cotton recovered 2 health.";
    }
  }
  if (level.pistolSecret && player.x > 950 && player.x < 1180 && player.y < FLOOR_Y - 120 && !game.pistolUnlocked) {
    game.pistolUnlocked = true;
    game.ammo = 15;
    statusMessage.textContent = "Cotton found the hidden pistol! Shift equips it; X fires.";
  }
}

function hitEnemy(enemy, fromAbove) {
  if (!enemy.alive) return;
  const player = game.player;
  if (fromAbove && player.vy > 0) {
    if (enemy.type === "green") {
      enemy.alive = false;
      damage(4, "The green grenade exploded.");
    } else if (enemy.type === "black") {
      enemy.fuse = 5;
      enemy.vx = (enemy.x < player.x ? -1 : 1) * 155;
      statusMessage.textContent = "The black grenade bounced away and started a 5-second fuse!";
    } else if (enemy.type === "spiky") {
      enemy.alive = false;
      game.coins += 2;
      statusMessage.textContent = "Cotton safely stomped the Spiky Collar Cat and found 2 coins!";
    } else {
      enemy.alive = false;
      statusMessage.textContent = "Nice stomp! The cat is defeated.";
    }
    player.vy = -320;
    player.grounded = false;
    return;
  }
  if (enemy.type === "green") {
    enemy.alive = false;
    damage(4, "Green grenade!");
  } else if (enemy.type === "black") {
    enemy.vx = (enemy.x < player.x ? -1 : 1) * 190;
    enemy.x += enemy.vx > 0 ? 14 : -14;
    damage(1, "Bouncy black grenade!");
  } else if (enemy.type === "cat") {
    enemy.alive = false;
    player.vx = (enemy.x < player.x ? 1 : -1) * 170;
    damage(1, "The GNM cat scratched Cotton, then ran off.");
  } else if (enemy.type === "armored") {
    player.x += enemy.x < player.x ? 18 : -18;
    damage(1, "The armored cat bumped Cotton.");
  } else if (enemy.type === "spiky") {
    damage(4, "Spiky Collar Cat!");
  } else {
    damage(enemy.type === "boss" ? 2 : 1, enemy.type === "boss" ? "Alien general!" : "Enemy cat!");
  }
}

function updateEnemies(deltaSeconds, previousBottom) {
  const level = game.level;
  const player = game.player;
  for (const enemy of level.enemies) {
    if (!enemy.alive) continue;
    if (enemy.type !== "boss") {
      enemy.x += enemy.vx * deltaSeconds;
      if (enemy.x > enemy.startX + enemy.patrol || enemy.x < enemy.startX - enemy.patrol) enemy.vx *= -1;
      const footX = enemy.x + enemy.width / 2;
      const footing = level.platforms.find((platform) =>
        footX >= platform.x && footX <= platform.x + platform.width &&
        ["ground", "cave", "slope"].includes(platform.kind)
      );
      if (footing) {
        const progress = footing.kind === "slope"
          ? Math.max(0, Math.min(1, (footX - footing.x) / footing.width))
          : 0;
        const floorY = footing.kind === "slope"
          ? footing.startY + (footing.endY - footing.startY) * progress
          : footing.y;
        enemy.y = floorY - enemy.height;
      }
    } else {
      enemy.attackTimer += deltaSeconds;
      if (enemy.attackTimer >= 5) {
        enemy.attackTimer -= 5;
        for (let i = 0; i < 3; i += 1) {
          level.projectiles.push({
            x: enemy.x + i * 22, y: enemy.y + 55,
            vx: (player.x < enemy.x ? -1 : 1) * (150 + i * 35),
            vy: -250 + i * 90, owner: "boss", life: 4
          });
        }
      }
    }
    if (enemy.fuse > 0) {
      enemy.fuse -= deltaSeconds;
      if (enemy.fuse <= 0) {
        enemy.alive = false;
        if (Math.abs(player.x - enemy.x) < 155) damage(4, "Black grenade explosion!");
      }
    }
    if (enemy.hitFlash > 0) enemy.hitFlash -= deltaSeconds;
    if (overlaps(player, enemy)) {
      const stomp = player.vy > 0 && previousBottom <= enemy.y + 17;
      hitEnemy(enemy, stomp);
    }
  }
}

function updateProjectiles(deltaSeconds) {
  const level = game.level;
  level.projectiles = level.projectiles.filter((projectile) => {
    projectile.x += projectile.vx * deltaSeconds;
    projectile.y += (projectile.vy || 0) * deltaSeconds;
    projectile.life -= deltaSeconds;
    if (projectile.owner === "cotton") {
      for (const enemy of level.enemies) {
        if (!enemy.alive || !overlaps({ x: projectile.x, y: projectile.y, width: 10, height: 6 }, enemy)) continue;
        if (enemy.type === "boss") {
          enemy.hits += 1;
          if (enemy.hits >= 10) {
            enemy.alive = false;
            game.won = true;
            finishLevel(true);
          }
        } else if (enemy.type !== "armored") {
          enemy.alive = false;
        }
        return false;
      }
    } else if (overlaps({ x: projectile.x, y: projectile.y, width: 22, height: 22 }, game.player)) {
      damage(2, "A boss grenade hit.");
      return false;
    }
    return projectile.life > 0 && projectile.x > 0 && projectile.x < level.width;
  });
}

function finishLevel(finalVictory = false) {
  if (game.ended) return;
  game.ended = true;
  game.paused = true;
  if (!finalVictory) {
    game.completed.add(game.levelNumber);
    game.unlocked = Math.max(game.unlocked, Math.min(35, game.levelNumber + 1));
  } else {
    game.completed.add(35);
  }
  overlayTitle.textContent = finalVictory ? "Earth is safe!" : `Level ${game.levelNumber} complete!`;
  overlayMessage.textContent = finalVictory
    ? "Cotton defeated the alien general. What a brave pup!"
    : `${game.level.title} is behind her. Cotton collected ${game.level.coins.filter((coin) => coin.collected).length} coins.`;
  shopButton.hidden = !game.pistolUnlocked || game.coins < 100;
  resumeButton.hidden = true;
  overlayMapButton.hidden = false;
  overlay.hidden = false;
  statusMessage.textContent = finalVictory ? "The alien general is defeated!" : "A new trail marker has been unlocked.";
}

function updateGoal() {
  const level = game.level;
  if (!overlaps(game.player, level.goal)) return;
  if (level.switches.some((item) => !item.on)) {
    statusMessage.textContent = "The machine is still running. Touch the glowing switch first!";
    return;
  }
  if (level.boss && level.enemies.some((enemy) => enemy.alive && enemy.type === "boss")) return;
  finishLevel(false);
}

function update(deltaSeconds) {
  if (!game.level || game.paused || game.ended) return;
  const player = game.player;
  const level = game.level;
  const airActive = game.effects.Air > 0;
  const input = {
    left: game.keys.has("ArrowLeft") || game.keys.has("KeyA"),
    right: game.keys.has("ArrowRight") || game.keys.has("KeyD"),
    jump: game.pressed.has("ArrowUp") || game.pressed.has("Space") || game.pressed.has("KeyZ") || game.pressed.has("KeyW"),
    crouch: game.keys.has("ArrowDown") || game.keys.has("KeyS")
  };
  const previousBottom = player.y + player.height;
  stepPlatforms(level, deltaSeconds);
  const movement = movePlayer(player, level, input, deltaSeconds, {
    air: airActive, jumpSpeed: 635
  });
  player.invulnerable = Math.max(0, player.invulnerable - deltaSeconds);
  for (const name of Object.keys(game.cooldowns)) game.cooldowns[name] = Math.max(0, game.cooldowns[name] - deltaSeconds);
  for (const name of Object.keys(game.effects)) game.effects[name] = Math.max(0, game.effects[name] - deltaSeconds);
  if (movement.fell) {
    if (game.health !== null && game.levelNumber >= 3 && !airActive) damage(2, "Cotton fell a long way.");
    player.x = 70;
    player.y = FLOOR_Y - PLAYER_HEIGHT;
    player.vy = 0;
    player.grounded = true;
  }

  game.thornClock -= deltaSeconds;
  if (game.thornClock <= 0 && level.hazards.some((hazard) => hazard.kind === "thorns" && overlaps(player, hazard))) {
    game.thornClock = 1;
    damage(1, "Thorns!");
  }

  checkCollections();
  for (const switchItem of level.switches) {
    if (overlaps(player, switchItem) && !switchItem.on) {
      switchItem.on = true;
      statusMessage.textContent = "Switch flipped! The factory machine shuts down.";
    }
  }
  if (game.pressed.has("KeyX")) shoot();
  updateEnemies(deltaSeconds, previousBottom);
  updateProjectiles(deltaSeconds);
  updateGoal();
  game.cameraX = Math.max(0, Math.min(level.width - VIEW_WIDTH, player.x - VIEW_WIDTH * 0.32));
  const cameraTargetY = Math.max(0, Math.min(140, player.y + player.height - FLOOR_Y));
  game.cameraY += (cameraTargetY - game.cameraY) * Math.min(1, deltaSeconds * 6);
  game.messageTimer = Math.max(0, game.messageTimer - deltaSeconds);
  game.pressed.clear();
}

function drawBackground(level) {
  const palettes = {
    meadow: ["#92dbf4", "#e7f6d5"],
    forest: ["#415f65", "#b8c5a1"],
    ocean: ["#73c8eb", "#e7f5ef"],
    factory: ["#726b7b", "#d9b875"],
    castle: ["#282e48", "#958493"],
    boss: ["#371c42", "#bd624c"]
  };
  const colors = palettes[level.area] || palettes.meadow;
  const sky = context.createLinearGradient(0, 0, 0, VIEW_HEIGHT);
  sky.addColorStop(0, colors[0]);
  sky.addColorStop(1, colors[1]);
  context.fillStyle = sky;
  context.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  context.fillStyle = level.area === "castle" ? "#ddd4e7" : "#ffe69a";
  context.beginPath();
  context.arc(790, 95, 34, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = level.area === "ocean" ? "#429cc2" : "rgb(255 255 255 / 27%)";
  for (let i = 0; i < 7; i += 1) {
    const x = ((i * 190 - game.cameraX * 0.2) % 1200 + 1200) % 1200;
    context.beginPath();
    context.ellipse(x, 355 + (i % 3) * 22, 130, 48, 0, 0, Math.PI * 2);
    context.fill();
  }
  const ridgeColors = {
    meadow: ["#b6d895", "#8fbc77"],
    forest: ["#405b45", "#2f493b"],
    ocean: ["#a8d8dd", "#80c1c8"],
    factory: ["#887f85", "#615d70"],
    castle: ["#494259", "#343047"],
    boss: ["#542d58", "#3a2546"]
  };
  const ridges = ridgeColors[level.area] || ridgeColors.meadow;
  for (let layer = 0; layer < ridges.length; layer += 1) {
    context.fillStyle = ridges[layer];
    context.beginPath();
    context.moveTo(0, VIEW_HEIGHT);
    for (let x = 0; x <= VIEW_WIDTH + 120; x += 120) {
      const wave = Math.sin((x + level.id * 53 + layer * 81) / (105 + layer * 25)) * 32;
      const y = 330 + layer * 42 + wave;
      context.lineTo(x, y);
    }
    context.lineTo(VIEW_WIDTH, VIEW_HEIGHT);
    context.closePath();
    context.fill();
  }
}

function drawCotton() {
  const player = game.player;
  const blink = player.invulnerable > 0 && Math.floor(game.level.elapsed * 16) % 2 === 0;
  if (blink) return;
  const running = player.grounded && Math.abs(player.vx) > 5;
  const standing = game.effects.Stand > 0;
  const height = player.crouching ? 37 : standing ? 59 : 48;

  context.save();
  context.translate(player.x + player.width / 2, player.y + player.height);
  context.scale(player.facing, 1);
  context.fillStyle = "rgb(35 49 47 / 22%)";
  context.beginPath();
  context.ellipse(0, 2, 24, 5, 0, 0, Math.PI * 2);
  context.fill();
  const fur = context.createLinearGradient(-20, -height, 18, 0);
  fur.addColorStop(0, "#fffefa");
  fur.addColorStop(0.62, "#f7f4eb");
  fur.addColorStop(1, "#ddd8cc");
  context.fillStyle = fur;
  context.strokeStyle = "#e5e0d6";
  context.lineWidth = 1.2;
  context.beginPath();
  context.ellipse(-2, -height * 0.43, 20, height * 0.31, -0.12, 0, Math.PI * 2);
  context.fill();
  context.stroke();
  context.fillStyle = fur;
  context.beginPath();
  context.ellipse(-20, -height * 0.48, 7, 6, -0.35, 0, Math.PI * 2);
  context.ellipse(-16, -height * 0.67, 6, 7, 0.3, 0, Math.PI * 2);
  context.ellipse(-7, -height * 0.75, 7, 7, -0.2, 0, Math.PI * 2);
  context.ellipse(4, -height * 0.76, 7, 6, 0.25, 0, Math.PI * 2);
  context.ellipse(16, -height * 0.68, 6, 7, 0.45, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = "#e8e2d8";
  context.beginPath();
  context.ellipse(7, -height * 0.61, 5.5, 9, -0.3, 0, Math.PI * 2);
  context.ellipse(20, -height * 0.63, 5, 8, 0.28, 0, Math.PI * 2);
  context.fill();

  context.strokeStyle = "#cfcac0";
  context.lineWidth = 5;
  context.lineCap = "round";
  for (const [legX, phase] of [[-16, 0], [-6, Math.PI], [7, Math.PI], [17, 0]]) {
    const kick = running ? Math.sin(player.animation + phase) * 7 : 0;
    const legStart = standing ? -5 : -15;
    context.beginPath();
    context.moveTo(legX, legStart);
    context.lineTo(legX + kick, -6);
    context.lineTo(legX + kick * 1.3, -1);
    context.stroke();
    context.fillStyle = "#f4f0e8";
    context.beginPath();
    context.ellipse(legX + kick * 1.3, -1, 4, 2.5, 0, 0, Math.PI * 2);
    context.fill();
  }
  context.fillStyle = "#f5f1e9";
  context.beginPath();
  context.arc(12, -height + 18, 14, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = "#e2ddd4";
  context.lineWidth = 1;
  context.stroke();
  context.fillStyle = fur;
  context.beginPath();
  context.arc(0, -height + 9, 8, 0, Math.PI * 2);
  context.arc(7, -height + 4, 8, 0, Math.PI * 2);
  context.arc(16, -height + 3, 9, 0, Math.PI * 2);
  context.arc(24, -height + 8, 8, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = "#e2ddd4";
  context.lineWidth = 0.8;
  context.beginPath();
  context.arc(2, -height + 9, 4, 0.1, 2.2);
  context.arc(13, -height + 7, 4, 0.2, 2.3);
  context.arc(22, -height + 13, 4, 0.2, 2.4);
  context.stroke();
  context.fillStyle = "#191c20";
  context.beginPath();
  context.ellipse(23, -height + 24, 2.5, 2.7, 0, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = "#fff";
  context.beginPath();
  context.arc(23.8, -height + 24, 0.8, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = "#f5f1e9";
  context.beginPath();
  context.ellipse(27, -height + 29, 5.5, 4, 0, 0, Math.PI * 2);
  context.ellipse(21, -height + 30, 4, 3.5, 0, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = "#171717";
  context.beginPath();
  context.ellipse(32, -height + 29, 3.7, 3, 0, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = "#776c65";
  context.lineWidth = 0.8;
  context.beginPath();
  context.moveTo(30, -height + 32);
  context.quadraticCurveTo(27, -height + 36, 24, -height + 33);
  context.stroke();
  context.strokeStyle = "#fff";
  context.lineWidth = 2.2;
  context.beginPath();
  context.moveTo(-2, -height + 34);
  context.lineTo(25, -height + 34);
  context.stroke();
  context.fillStyle = "#dfb64c";
  context.beginPath();
  context.arc(12, -height + 37, 3.2, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = "#fff4ca";
  context.beginPath();
  context.arc(12, -height + 37, 1.5, 0, Math.PI * 2);
  context.fill();
  context.restore();
}

function drawEnemy(enemy) {
  if (!enemy.alive) return;
  context.save();
  context.translate(enemy.x, enemy.y);
  if (enemy.type === "boss") {
    const alien = context.createLinearGradient(0, 15, 0, enemy.height);
    alien.addColorStop(0, enemy.hitFlash > 0 ? "#fff" : "#b17cc1");
    alien.addColorStop(1, "#49365d");
    context.fillStyle = alien;
    context.beginPath();
    context.ellipse(enemy.width / 2, 70, 43, 36, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#4a3158";
    for (let i = 0; i < 4; i += 1) {
      context.beginPath();
      context.ellipse(17 + i * 26, 95, 9, 18, (i - 1.5) * 0.12, 0, Math.PI * 2);
      context.fill();
    }
    context.fillStyle = "#6f477f";
    context.beginPath();
    context.ellipse(enemy.width / 2, 34, 39, 31, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#382949";
    context.beginPath();
    context.moveTo(20, 19);
    context.lineTo(10, 0);
    context.lineTo(35, 14);
    context.lineTo(enemy.width - 35, 14);
    context.lineTo(enemy.width - 10, 0);
    context.lineTo(enemy.width - 20, 22);
    context.fill();
    context.fillStyle = "#d4ff75";
    context.beginPath();
    context.ellipse(enemy.width / 2 - 14, 34, 8, 4, -0.15, 0, Math.PI * 2);
    context.ellipse(enemy.width / 2 + 14, 34, 8, 4, 0.15, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#20202a";
    context.beginPath();
    context.arc(enemy.width / 2 - 14, 34, 2.1, 0, Math.PI * 2);
    context.arc(enemy.width / 2 + 14, 34, 2.1, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#c49a49";
    context.beginPath();
    context.moveTo(12, 7);
    context.lineTo(enemy.width / 2, 15);
    context.lineTo(enemy.width - 12, 7);
    context.lineTo(enemy.width - 23, 19);
    context.lineTo(23, 19);
    context.closePath();
    context.fill();
    context.fillStyle = "#fff";
    context.font = "bold 13px Trebuchet MS";
    context.fillText(`${Math.max(0, 10 - enemy.hits)} hits left`, 6, -7);
    context.restore();
    return;
  }

  const colors = {
    cat: "#bc8c5d", armored: "#8999aa", spiky: "#d5a34d",
    green: "#5ba957", black: "#3d4149"
  };
  if (enemy.type === "green" || enemy.type === "black") {
    const grenade = context.createRadialGradient(
      enemy.width * 0.32, enemy.height * 0.26, 2,
      enemy.width / 2, enemy.height / 2, enemy.width / 2
    );
    grenade.addColorStop(0, enemy.hitFlash > 0 ? "#fff" : "#c1e885");
    grenade.addColorStop(0.4, enemy.hitFlash > 0 ? "#fff" : colors[enemy.type]);
    grenade.addColorStop(1, enemy.hitFlash > 0 ? "#ddd" : "#252932");
    context.fillStyle = grenade;
    context.beginPath();
    context.arc(enemy.width / 2, enemy.height / 2, enemy.width / 2, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#77746c";
    context.fillRect(enemy.width / 2 - 4, -5, 8, 8);
    context.fillStyle = "#d8c17a";
    context.fillRect(enemy.width / 2 - 2, -7, 4, 4);
    context.strokeStyle = "#f2aa48";
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(enemy.width / 2 + 1, -7);
    context.quadraticCurveTo(enemy.width / 2 + 8, -13, enemy.width / 2 + 5, -18);
    context.stroke();
    context.fillStyle = "#fff0a8";
    context.beginPath();
    context.arc(enemy.width / 2 + 5, -18, 2, 0, Math.PI * 2);
    context.fill();
  } else {
    const colorsForCat = {
      cat: ["#e6c79e", "#9a6544"],
      armored: ["#dce5eb", "#61717e"],
      spiky: ["#f4d39a", "#b77b31"]
    }[enemy.type];
    const coat = context.createLinearGradient(0, 3, 0, enemy.height);
    coat.addColorStop(0, enemy.hitFlash > 0 ? "#fff" : colorsForCat[0]);
    coat.addColorStop(1, enemy.hitFlash > 0 ? "#fff" : colorsForCat[1]);
    context.fillStyle = coat;
    context.beginPath();
    context.ellipse(enemy.width * 0.43, enemy.height * 0.65, enemy.width * 0.36, 13, -0.08, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = enemy.hitFlash > 0 ? "#fff" : colorsForCat[1];
    context.strokeStyle = enemy.hitFlash > 0 ? "#fff" : colorsForCat[1];
    context.lineWidth = 3.2;
    context.lineCap = "round";
    for (const [legX, phase] of [[10, 0], [21, Math.PI], [32, Math.PI], [42, 0]]) {
      const step = Math.sin(game.level.elapsed * 9 + phase) * 2;
      context.beginPath();
      context.moveTo(legX, 24);
      context.lineTo(legX + step, enemy.height - 7);
      context.lineTo(legX + step + 3, enemy.height - 4);
      context.stroke();
    }
    context.strokeStyle = coat;
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(7, 25);
    context.bezierCurveTo(-9, 17, 4, 7, 1, 2);
    context.stroke();
    context.fillStyle = coat;
    context.beginPath();
    context.ellipse(enemy.width * 0.67, 15, 16, 13, 0.05, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = colorsForCat[1];
    context.lineWidth = 1;
    context.stroke();
    context.fillStyle = enemy.hitFlash > 0 ? "#fff" : colorsForCat[0];
    context.beginPath();
    context.moveTo(enemy.width * 0.46, 8);
    context.lineTo(enemy.width * 0.49, -3);
    context.quadraticCurveTo(enemy.width * 0.52, -6, enemy.width * 0.6, 7);
    context.closePath();
    context.moveTo(enemy.width * 0.73, 7);
    context.lineTo(enemy.width * 0.84, -3);
    context.quadraticCurveTo(enemy.width * 0.89, -5, enemy.width * 0.9, 11);
    context.closePath();
    context.fill();
    context.fillStyle = "#d89b9a";
    context.beginPath();
    context.ellipse(enemy.width * 0.52, 5, 2, 4, -0.2, 0, Math.PI * 2);
    context.ellipse(enemy.width * 0.83, 5, 2, 4, 0.2, 0, Math.PI * 2);
    context.fill();
    if (enemy.type === "armored") {
      context.fillStyle = "#6d7d8b";
      context.beginPath();
      context.ellipse(enemy.width * 0.43, 17, 14, 13, 0, Math.PI, Math.PI * 2);
      context.fill();
      context.fillStyle = "#dbe4eb";
      context.fillRect(enemy.width * 0.43 - 2, 7, 4, 13);
    }
    if (enemy.type === "spiky") {
      context.fillStyle = "#522f35";
      context.fillRect(8, 22, enemy.width - 14, 5);
    }
    context.fillStyle = "#f7f2e7";
    context.beginPath();
    context.ellipse(enemy.width * 0.73, 17, 7, 5, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#352e2a";
    context.beginPath();
    context.ellipse(enemy.width * 0.68, 13, 2, 2.8, 0, 0, Math.PI * 2);
    context.ellipse(enemy.width * 0.82, 13, 2, 2.8, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#5a3937";
    context.beginPath();
    context.moveTo(enemy.width * 0.74, 19);
    context.lineTo(enemy.width * 0.78, 21);
    context.lineTo(enemy.width * 0.72, 21);
    context.closePath();
    context.fill();
    context.strokeStyle = "#f0e7d8";
    context.lineWidth = 0.7;
    context.beginPath();
    context.moveTo(enemy.width * 0.72, 21);
    context.lineTo(enemy.width * 0.66, 23);
    context.moveTo(enemy.width * 0.72, 21);
    context.lineTo(enemy.width * 0.79, 23);
    context.moveTo(enemy.width * 0.7, 21);
    context.lineTo(enemy.width * 0.62, 20);
    context.moveTo(enemy.width * 0.78, 21);
    context.lineTo(enemy.width * 0.86, 20);
    context.stroke();
    if (enemy.type === "spiky") {
      context.fillStyle = "#f1c15c";
      for (let x = 7; x < enemy.width - 4; x += 11) {
        context.beginPath();
        context.moveTo(x, 23);
        context.lineTo(x + 4, 14);
        context.lineTo(x + 8, 23);
        context.fill();
      }
    }
  }
  if (enemy.fuse > 0) {
    context.fillStyle = "#fff";
    context.font = "bold 12px Trebuchet MS";
    context.fillText(enemy.fuse.toFixed(1), 0, -5);
  }
  context.restore();
}

function drawLevel() {
  const level = game.level;
  drawBackground(level);
  context.save();
  context.translate(-game.cameraX, -game.cameraY);
  for (const cave of level.caves) {
    const roofY = cave.floorY - 155;
    const chamber = context.createLinearGradient(0, roofY, 0, cave.floorY + 120);
    chamber.addColorStop(0, "#243044");
    chamber.addColorStop(0.65, "#344050");
    chamber.addColorStop(1, "#514d50");
    context.fillStyle = chamber;
    context.fillRect(cave.x, roofY, cave.width, cave.floorY - roofY + 120);
    context.fillStyle = "#1b2638";
    context.beginPath();
    context.moveTo(cave.x, roofY + 22);
    for (let x = cave.x; x <= cave.x + cave.width + 35; x += 35) {
      const tooth = 12 + ((Math.floor(x / 35) + level.id) % 3) * 11;
      context.lineTo(x, roofY + tooth);
      context.lineTo(x + 17, roofY + 2);
    }
    context.lineTo(cave.x + cave.width, roofY);
    context.closePath();
    context.fill();
    for (let index = 0; index < 5; index += 1) {
      const crystalX = cave.x + 50 + index * ((cave.width - 100) / 4);
      const crystalY = cave.floorY - 78 - (index % 2) * 27;
      context.fillStyle = index % 2 ? "#68c5c1" : "#8cc8e5";
      context.beginPath();
      context.moveTo(crystalX, crystalY + 12);
      context.lineTo(crystalX + 8, crystalY - 13);
      context.lineTo(crystalX + 16, crystalY + 12);
      context.closePath();
      context.fill();
      context.fillStyle = "rgb(123 205 220 / 16%)";
      context.beginPath();
      context.ellipse(crystalX + 8, crystalY + 3, 22, 27, 0, 0, Math.PI * 2);
      context.fill();
    }
  }
  for (const pit of level.pits) {
    context.fillStyle = level.area === "ocean" ? "#286f9b" : "#34433f";
    context.fillRect(pit.x, FLOOR_Y, pit.width, VIEW_HEIGHT - FLOOR_Y);
  }
  for (const platform of level.platforms) {
    const soil = platform.kind === "cave" ? "#61584e" :
      level.area === "ocean" ? "#89674f" : level.area === "factory" ? "#686676" : "#8e5637";
    const surface = platform.kind === "moving" ? "#ffe28a" :
      platform.kind === "cave" ? "#9a8065" :
        level.area === "ocean" ? "#c39b69" : "#65ae59";
    if (platform.kind === "slope") {
      const bottom = Math.max(VIEW_HEIGHT + game.cameraY, platform.startY, platform.endY) + 140;
      context.fillStyle = soil;
      context.beginPath();
      context.moveTo(platform.x, platform.startY);
      context.lineTo(platform.x + platform.width, platform.endY);
      context.lineTo(platform.x + platform.width, bottom);
      context.lineTo(platform.x, bottom);
      context.closePath();
      context.fill();
      context.strokeStyle = surface;
      context.lineWidth = 11;
      context.lineCap = "round";
      context.beginPath();
      context.moveTo(platform.x, platform.startY);
      context.lineTo(platform.x + platform.width, platform.endY);
      context.stroke();
    } else {
      context.fillStyle = soil;
      const depth = platform.kind === "ground" || platform.kind === "cave"
        ? Math.max(platform.height, VIEW_HEIGHT + game.cameraY + 140 - platform.y)
        : platform.height;
      context.fillRect(platform.x, platform.y, platform.width, depth);
      context.fillStyle = surface;
      context.fillRect(platform.x, platform.y, platform.width, platform.kind === "ground" ? 12 : 8);
    }
    if (platform.kind === "moving") {
      context.fillStyle = "#fff8d8";
      context.fillRect(platform.x + 8, platform.y + 9, platform.width - 16, 3);
    }
  }
  for (const hazard of level.hazards) {
    context.fillStyle = hazard.kind === "thorns" ? "#547846" : "#725d48";
    context.fillRect(hazard.x, hazard.y, hazard.width, hazard.height);
    if (hazard.kind === "thorns") {
      context.fillStyle = "#b9d36b";
      for (let x = hazard.x; x < hazard.x + hazard.width; x += 14) {
        context.beginPath();
        context.moveTo(x, hazard.y + 12);
        context.lineTo(x + 7, hazard.y - 7);
        context.lineTo(x + 14, hazard.y + 12);
        context.fill();
      }
    }
  }
  for (const coin of level.coins) {
    if (coin.collected) continue;
    context.fillStyle = "#f4c85c";
    context.beginPath();
    context.ellipse(coin.x + 9, coin.y + 9, 8, 10, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#fff0a1";
    context.fillRect(coin.x + 7, coin.y + 3, 3, 12);
  }
  for (const block of level.questionBlocks) {
    context.fillStyle = block.used ? "#9c8660" : "#e7ad46";
    context.fillRect(block.x, block.y, block.width, block.height);
    context.fillStyle = block.used ? "#78664f" : "#bb762d";
    context.fillRect(block.x, block.y + block.height - 5, block.width, 5);
    context.fillRect(block.x + block.width - 5, block.y, 5, block.height);
    context.fillStyle = block.used ? "#b6a27c" : "#ffe28a";
    context.fillRect(block.x + 3, block.y + 3, block.width - 8, 4);
    context.fillRect(block.x + 3, block.y + 3, 4, block.height - 8);
    context.fillStyle = block.used ? "#e4d1a7" : "#fff8df";
    context.font = "bold 25px Trebuchet MS";
    context.textAlign = "center";
    context.fillText(block.used ? "·" : "?", block.x + block.width / 2, block.y + 28);
    context.textAlign = "start";
  }
  for (const switchItem of level.switches) {
    context.fillStyle = switchItem.on ? "#76d377" : "#e95d54";
    context.fillRect(switchItem.x, switchItem.y, switchItem.width, switchItem.height);
    context.fillStyle = "#ffe99a";
    context.fillRect(switchItem.x + 13, switchItem.y + 12, 8, 12);
  }
  if (level.pistolSecret && !game.pistolUnlocked) {
    context.fillStyle = "#f4cf67";
    context.fillRect(1010, 266, 42, 10);
    context.fillRect(1023, 276, 12, 16);
    context.fillStyle = "#fff4d0";
    context.font = "bold 13px Trebuchet MS";
    context.fillText("SECRET", 1005, 253);
  }
  for (const enemy of level.enemies) drawEnemy(enemy);
  for (const projectile of level.projectiles) {
    context.fillStyle = projectile.owner === "boss" ? "#56b94b" : "#f4cf67";
    context.beginPath();
    context.arc(projectile.x, projectile.y, projectile.owner === "boss" ? 9 : 5, 0, Math.PI * 2);
    context.fill();
  }
  if (level.id % 3 === 0 && game.health !== null && !level.bowlCollected) {
    const bowl = level.foodBowl;
    context.fillStyle = "#f4eee0";
    context.beginPath();
    context.ellipse(bowl.x + bowl.width / 2, bowl.y + bowl.height / 2, 15, 9, 0, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = "#b5a697";
    context.lineWidth = 2;
    context.stroke();
    context.fillStyle = "#e9b96a";
    context.beginPath();
    context.ellipse(bowl.x + bowl.width / 2, bowl.y + bowl.height / 2 - 3, 8, 3, 0, 0, Math.PI * 2);
    context.fill();
  }

  const goal = level.goal;
  context.fillStyle = level.area === "ocean" ? "#edcd75" : "#a95f43";
  context.fillRect(goal.x + 22, goal.y + 7, 55, 83);
  context.fillStyle = "#604333";
  context.beginPath();
  context.moveTo(goal.x + 12, goal.y + 7);
  context.lineTo(goal.x + 50, goal.y - 21);
  context.lineTo(goal.x + 87, goal.y + 7);
  context.closePath();
  context.fill();
  context.fillStyle = "#fff4d0";
  context.font = "bold 12px Trebuchet MS";
  context.fillText(level.goalType === "cabin" ? "CABIN" : level.area === "boss" ? "BATTLE" : "GOAL", goal.x + 20, goal.y + 2);

  drawCotton();
  context.restore();
  drawHud(level);
}

function drawHud(level) {
  context.fillStyle = "rgb(31 48 57 / 78%)";
  context.fillRect(14, 12, 420, 72);
  context.fillStyle = "#fff";
  context.font = "bold 16px Trebuchet MS";
  context.fillText(`${level.area.toUpperCase()} · ${level.id}/35  ${level.title}`, 26, 35);
  context.font = "15px Trebuchet MS";
  context.fillStyle = "#ffdc72";
  context.fillText(`Coins: ${game.coins}   Level coins: ${level.coins.filter((coin) => coin.collected).length}/${level.coins.length}`, 26, 59);
  if (game.health !== null && level.id >= 3) {
    context.fillStyle = "#d74651";
    context.fillRect(26, 67, 150, 8);
    context.fillStyle = "#7de08a";
    context.fillRect(26, 67, 150 * (game.health / game.maxHealth), 8);
    context.fillStyle = "#fff";
    context.font = "12px Trebuchet MS";
    context.fillText(`Health ${game.health}/${game.maxHealth}`, 187, 76);
  }
  context.fillStyle = "#fff";
  context.font = "13px Trebuchet MS";
  const powerupText = game.pistolActive
    ? `PISTOL ${game.ammo} (Shift off)`
    : game.powerups.size
      ? `${game.selectedPowerup} (Ctrl) · Alt changes`
      : "Find ? blocks for powerups";
  context.fillText(powerupText, 26, 102);
  if (game.effects.Stand > 0) context.fillText(`Invincible ${Math.ceil(game.effects.Stand)}s`, 26, 121);
  const barY = game.health === null ? 116 : 136;
  for (const [index, name] of powerupNames.entries()) {
    const x = 26 + index * 92;
    context.fillStyle = game.powerups.has(name) ? "#49795e" : "#596269";
    context.fillRect(x, barY, 82, 17);
    context.fillStyle = "#fff";
    context.font = "10px Trebuchet MS";
    const cooldown = game.cooldowns[name] || 0;
    context.fillText(game.powerups.has(name) ? `${name}${cooldown ? ` ${cooldown.toFixed(0)}s` : ""}` : `${name} —`, x + 4, barY + 12);
  }
  if (game.health === 1) {
    context.save();
    context.strokeStyle = `rgb(255 25 25 / ${0.5 + Math.sin(game.level.elapsed * 9) * 0.25})`;
    context.lineWidth = 18;
    context.strokeRect(8, 8, VIEW_WIDTH - 16, VIEW_HEIGHT - 16);
    context.restore();
  }
}

function frame(time) {
  if (!game.lastFrame) game.lastFrame = time;
  const deltaSeconds = Math.min((time - game.lastFrame) / 1000, 0.033);
  game.lastFrame = time;
  if (game.level && !canvas.hidden) {
    update(deltaSeconds);
    drawLevel();
  }
  requestAnimationFrame(frame);
}

renderMap();
requestAnimationFrame(frame);
