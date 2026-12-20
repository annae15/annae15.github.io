"use strict";

export const VIEW_WIDTH = 960;
export const VIEW_HEIGHT = 540;
export const FLOOR_Y = 455;
export const PLAYER_WIDTH = 46;
export const PLAYER_HEIGHT = 54;

export function overlaps(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x &&
    a.y < b.y + b.height && a.y + a.height > b.y;
}

export function makePlayer() {
  return {
    x: 70, y: FLOOR_Y - PLAYER_HEIGHT, width: PLAYER_WIDTH, height: PLAYER_HEIGHT,
    vx: 0, vy: 0, facing: 1, grounded: true, crouching: false,
    platformId: "ground", invulnerable: 0, animation: 0
  };
}

function makeEnemy(type, x, floorY, index) {
  const sizes = {
    cat: [48, 38], armored: [52, 42], spiky: [52, 42],
    green: [30, 30], black: [30, 30], boss: [112, 100]
  };
  const [width, height] = sizes[type] || sizes.cat;
  return {
    id: `${type}-${index}`, type, x, y: floorY - height, width, height,
    vx: type === "boss" ? 0 : (index % 2 ? -48 : 48),
    alive: true, fuse: 0, attackTimer: 0, hitFlash: 0, hits: 0,
    startX: x, patrol: 90
  };
}

function makePlatforms(definition) {
  const platforms = [];
  let groundStart = 0;
  for (const pit of definition.pits) {
    if (pit.x > groundStart) {
      platforms.push({
        id: groundStart === 0 ? "ground" : `ground-${groundStart}`,
        x: groundStart, y: FLOOR_Y, width: pit.x - groundStart, height: 100, kind: "ground", dx: 0
      });
    }
    groundStart = pit.x + pit.width;
  }
  if (groundStart < definition.width) {
    platforms.push({
      id: groundStart === 0 ? "ground" : `ground-${groundStart}`,
      x: groundStart, y: FLOOR_Y, width: definition.width - groundStart, height: 100, kind: "ground", dx: 0
    });
  }
  const count = Math.floor(definition.width / 360);
  for (let i = 1; i < count; i += 1) {
    const x = i * 360 + (i % 2) * 55;
    const y = FLOOR_Y - 70 - ((i * 43) % 80);
    platforms.push({
      id: `ledge-${i}`, x, y, width: 130 + (i % 3) * 18, height: 16,
      kind: definition.area === "ocean" && i % 3 === 0 ? "moving" : "ledge",
      baseX: x, phase: i * 0.9, dx: 0
    });
  }
  return platforms;
}

function makeCoins(definition) {
  const count = 60 + (definition.id % 11);
  const coins = [];
  for (let i = 0; i < count; i += 1) {
    const x = 170 + i * ((definition.width - 360) / count);
    const arc = i % 7 === 0 ? 70 : i % 3 === 0 ? 32 : 0;
    coins.push({ id: `coin-${i}`, x, y: FLOOR_Y - 35 - arc, width: 18, height: 18, collected: false });
  }
  return coins;
}

function makeEnemies(definition) {
  if (definition.boss) return [makeEnemy("boss", definition.width - 370, FLOOR_Y, 0)];
  if (definition.enemyCount === 0) return [];
  const roster = definition.area === "forest"
    ? ["cat", "green", "cat", "armored", "black", "spiky"]
    : definition.area === "ocean"
      ? ["black", "cat", "green", "armored"]
      : definition.area === "factory"
        ? ["armored", "green", "cat", "black", "spiky"]
        : ["spiky", "armored", "black", "cat"];
  return Array.from({ length: definition.enemyCount }, (_, index) => {
    const type = roster[index % roster.length];
    const x = 420 + index * ((definition.width - 720) / Math.max(1, definition.enemyCount));
    return makeEnemy(type, x, FLOOR_Y, index);
  });
}

export function createLevel(definition) {
  const pits = definition.area === "meadow" || definition.area === "boss"
    ? []
    : [940, 1880, 2820].map((x, index) => ({ x: x + (definition.id % 3) * 22, width: 76 + (index % 2) * 18 }));
  const completeDefinition = { ...definition, pits };
  const platforms = makePlatforms(completeDefinition);
  const questionBlocks = [];
  for (let x = 470, index = 0; x < definition.width - 500; x += 640, index += 1) {
    questionBlocks.push({
      id: `question-${index}`, x, y: FLOOR_Y - 178 - (index % 2) * 28,
      width: 34, height: 34, used: false
    });
  }
  const hazards = [];
  if (definition.area === "forest" || definition.area === "castle" || definition.area === "factory") {
    for (let x = 720; x < definition.width - 300; x += 1080) {
      hazards.push({ id: `thorns-${x}`, x, y: FLOOR_Y - 12, width: 100, height: 12, kind: "thorns" });
    }
  }
  if (definition.area === "factory") {
    hazards.push({ id: "mud-1", x: 920, y: FLOOR_Y - 8, width: 180, height: 8, kind: "mud" });
  }
  return {
    ...completeDefinition,
    platforms,
    coins: makeCoins(definition),
    enemies: makeEnemies(definition),
    questionBlocks,
    hazards,
    goal: { x: definition.width - 130, y: FLOOR_Y - 90, width: 90, height: 90 },
    switches: definition.switches ? [{ x: definition.width * 0.55, y: FLOOR_Y - 58, width: 34, height: 58, on: false }] : [],
    projectiles: [],
    elapsed: 0
  };
}

export function stepPlatforms(level, deltaSeconds) {
  level.elapsed += deltaSeconds;
  for (const platform of level.platforms) {
    const oldX = platform.x;
    if (platform.kind === "moving") {
      platform.x = platform.baseX + Math.sin(level.elapsed * 1.25 + platform.phase) * 65;
    }
    platform.dx = platform.x - oldX;
  }
}

export function movePlayer(player, level, input, deltaSeconds, options = {}) {
  const previousBottom = player.y + player.height;
  const previousPlatform = level.platforms.find((platform) => platform.id === player.platformId);
  if (player.grounded && previousPlatform?.kind === "moving") player.x += previousPlatform.dx;

  const direction = Number(input.right) - Number(input.left);
  player.crouching = Boolean(input.crouch && player.grounded);
  player.facing = direction || player.facing;
  const mud = level.hazards.some((hazard) => hazard.kind === "mud" &&
    player.x + player.width > hazard.x && player.x < hazard.x + hazard.width);
  const speed = (player.crouching ? 135 : 275) * (mud ? 0.56 : 1);
  player.vx = direction * speed;
  player.x = Math.max(0, Math.min(level.width - player.width, player.x + player.vx * deltaSeconds));

  if (input.jump && player.grounded) {
    player.vy = -(options.jumpSpeed || 635);
    player.grounded = false;
    player.platformId = null;
  }

  const gravity = options.air ? 520 : 1550;
  player.vy = Math.min(player.vy + gravity * deltaSeconds, 980);
  player.y += player.vy * deltaSeconds;
  player.grounded = false;
  player.platformId = null;

  if (player.vy >= 0) {
    for (const platform of level.platforms) {
      const overlapX = player.x + player.width > platform.x && player.x < platform.x + platform.width;
      const crossedTop = previousBottom <= platform.y && player.y + player.height >= platform.y;
      if (overlapX && crossedTop) {
        player.y = platform.y - player.height;
        player.vy = 0;
        player.grounded = true;
        player.platformId = platform.id;
        break;
      }
    }
  }

  player.animation += deltaSeconds * (Math.abs(player.vx) ? 13 : 3);
  if (player.y > VIEW_HEIGHT + PLAYER_HEIGHT) return { fell: true };
  return { fell: false, previousBottom };
}
