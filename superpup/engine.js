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

const layouts = [
  { name: "rolling-hills", hills: 2, ledges: 3, gaps: 1 },
  { name: "cave-trail", cave: true, ledges: 4, gaps: 0 },
  { name: "ridge-run", hills: 3, ledges: 5, gaps: 0 },
  { name: "stepping-stones", hills: 1, ledges: 6, gaps: 3 },
  { name: "cave-and-ridge", cave: true, hills: 1, ledges: 4, gaps: 1 },
  { name: "broken-path", hills: 2, ledges: 4, gaps: 4 },
  { name: "high-trail", hills: 2, ledges: 6, gaps: 1 },
  { name: "sunken-crossing", cave: true, ledges: 3, gaps: 0 }
];

function getLayout(definition) {
  const index = (definition.id * 5 + Math.floor(definition.id / 7)) % layouts.length;
  return { ...layouts[index], index };
}

function makeSlope(id, x, width, startY, endY) {
  return {
    id, x, y: Math.min(startY, endY), startY, endY, width,
    height: Math.abs(endY - startY) || 1, kind: "slope", dx: 0
  };
}

function surfaceYAt(platform, x) {
  if (platform.kind === "slope") {
    const progress = Math.max(0, Math.min(1, (x - platform.x) / platform.width));
    return platform.startY + (platform.endY - platform.startY) * progress;
  }
  return platform.y;
}

function findSurface(platforms, x) {
  return platforms.find((platform) =>
    x >= platform.x && x <= platform.x + platform.width &&
    platform.kind !== "moving"
  );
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

function makePlatforms(definition, layout, pits, caves, slopes) {
  const platforms = [];
  const cutouts = [...pits, ...slopes, ...caves].map((item) => ({
    start: item.x, end: item.x + item.width
  })).sort((a, b) => a.start - b.start);
  const merged = [];
  for (const cutout of cutouts) {
    const previous = merged[merged.length - 1];
    if (previous && cutout.start <= previous.end) {
      previous.end = Math.max(previous.end, cutout.end);
    } else {
      merged.push({ ...cutout });
    }
  }

  let groundStart = 0;
  for (const cutout of merged) {
    if (cutout.start > groundStart) {
      platforms.push({
        id: groundStart === 0 ? "ground" : `ground-${groundStart}`,
        x: groundStart, y: FLOOR_Y, width: cutout.start - groundStart, height: 100, kind: "ground", dx: 0
      });
    }
    groundStart = cutout.end;
  }
  if (groundStart < definition.width) {
    platforms.push({
      id: groundStart === 0 ? "ground" : `ground-${groundStart}`,
      x: groundStart, y: FLOOR_Y, width: definition.width - groundStart, height: 100, kind: "ground", dx: 0
    });
  }

  platforms.push(...slopes);
  for (const cave of caves) {
    platforms.push(
      makeSlope(`cave-entry-${cave.id}`, cave.x, cave.rampWidth, FLOOR_Y, cave.floorY),
      {
        id: `cave-floor-${cave.id}`, x: cave.x + cave.rampWidth, y: cave.floorY,
        width: cave.width - cave.rampWidth * 2, height: 100, kind: "cave", dx: 0
      },
      makeSlope(
        `cave-exit-${cave.id}`, cave.x + cave.width - cave.rampWidth,
        cave.rampWidth, cave.floorY, FLOOR_Y
      )
    );
  }

  for (let i = 0; i < layout.ledges; i += 1) {
    const x = 300 + i * ((definition.width - 600) / Math.max(1, layout.ledges - 1));
    const surface = findSurface(platforms, x + 70);
    const y = Math.min(
      (surface ? surfaceYAt(surface, x + 70) : FLOOR_Y) - 80 - ((i * 37 + definition.id * 13) % 75),
      FLOOR_Y - 70
    );
    platforms.push({
      id: `ledge-${i}`, x, y, width: 120 + ((i + definition.id) % 3) * 24, height: 16,
      kind: definition.area === "ocean" && (i + definition.id) % 2 === 0 ? "moving" : "ledge",
      baseX: x, phase: i * 0.9, dx: 0
    });
  }
  return platforms;
}

function makeCoins(definition, platforms) {
  const count = 60 + (definition.id % 11);
  const coins = [];
  for (let i = 0; i < count; i += 1) {
    const x = 170 + i * ((definition.width - 360) / count);
    const arc = i % 7 === 0 ? 70 : i % 3 === 0 ? 32 : 0;
    const surface = findSurface(platforms, x + 9);
    const surfaceY = surface ? surfaceYAt(surface, x + 9) : FLOOR_Y;
    coins.push({
      id: `coin-${i}`, x, y: surfaceY - 35 - arc, width: 18, height: 18, collected: false
    });
  }
  return coins;
}

function makeEnemies(definition, platforms) {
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
    const size = type === "green" || type === "black" ? 30 : 48;
    const surface = findSurface(platforms, x + size / 2);
    const floorY = surface ? surfaceYAt(surface, x + size / 2) : FLOOR_Y;
    return makeEnemy(type, x, floorY, index);
  });
}

export function createLevel(definition) {
  const layout = getLayout(definition);
  const width = definition.width;
  const isSafeWorld = definition.area === "meadow" || definition.area === "boss";
  const gapCount = isSafeWorld ? 0 : layout.gaps;
  const pits = Array.from({ length: gapCount }, (_, index) => ({
    x: Math.round(width * (0.25 + index * 0.19)) + (definition.id % 3) * 22,
    width: 72 + ((index + definition.id) % 3) * 26
  }));
  const caves = layout.cave && !isSafeWorld
    ? [{
      id: definition.id,
      x: Math.round(width * (0.34 + (definition.id % 3) * 0.035)),
      width: 500 + (definition.id % 3) * 60,
      rampWidth: 125,
      floorY: FLOOR_Y + 55
    }]
    : [];
  const slopes = [];
  for (let index = 0; index < (definition.area === "boss" ? 0 : layout.hills || 0); index += 1) {
    const hillX = Math.round(width * (
      0.16 + index * (0.57 / Math.max(1, (layout.hills || 1) - 1))
    ));
    const rise = 54 + ((definition.id + index * 17) % 4) * 15;
    const rampWidth = 135 + ((definition.id + index) % 3) * 25;
    const direction = (index + definition.id) % 2 === 0 ? -1 : 1;
    const peakY = FLOOR_Y + direction * rise;
    slopes.push(
      makeSlope(`hill-up-${index}`, hillX, rampWidth, FLOOR_Y, peakY),
      makeSlope(`hill-down-${index}`, hillX + rampWidth, rampWidth, peakY, FLOOR_Y)
    );
  }
  const completeDefinition = { ...definition, pits, caves, layout: layout.name };
  const platforms = makePlatforms(completeDefinition, layout, pits, caves, slopes);
  const questionBlocks = [];
  const blockCount = Math.max(3, Math.floor(width / 720));
  for (let index = 0; index < blockCount; index += 1) {
    const x = 350 + index * ((width - 700) / Math.max(1, blockCount - 1));
    const surface = findSurface(platforms, x + 17);
    const surfaceY = surface ? surfaceYAt(surface, x + 17) : FLOOR_Y;
    questionBlocks.push({
      id: `question-${index}`, x, y: surfaceY - 104 - ((index + definition.id) % 2) * 16,
      width: 38, height: 38, used: false, kind: "question"
    });
  }
  const hazards = [];
  if (definition.area === "forest" || definition.area === "castle" || definition.area === "factory") {
    for (let x = 720; x < definition.width - 300; x += 1080) {
      const surface = findSurface(platforms, x + 50);
      const surfaceY = surface ? surfaceYAt(surface, x + 50) : FLOOR_Y;
      hazards.push({ id: `thorns-${x}`, x, y: surfaceY - 12, width: 100, height: 12, kind: "thorns" });
    }
  }
  if (definition.area === "factory") {
    const surface = findSurface(platforms, 1010);
    hazards.push({
      id: "mud-1", x: 920, y: (surface ? surfaceYAt(surface, 1010) : FLOOR_Y) - 8,
      width: 180, height: 8, kind: "mud"
    });
  }
  const bowlX = 1200;
  const bowlSurface = findSurface(platforms, bowlX + 13);
  const bowlY = (bowlSurface ? surfaceYAt(bowlSurface, bowlX + 13) : FLOOR_Y) - 36;
  const goalSurface = findSurface(platforms, width - 85);
  const goalY = (goalSurface ? surfaceYAt(goalSurface, width - 85) : FLOOR_Y) - 90;
  const switchX = width * 0.55;
  const switchSurface = findSurface(platforms, switchX + 17);
  const switchY = (switchSurface ? surfaceYAt(switchSurface, switchX + 17) : FLOOR_Y) - 58;
  return {
    ...completeDefinition,
    platforms,
    coins: makeCoins(definition, platforms),
    enemies: makeEnemies(definition, platforms),
    questionBlocks,
    hazards,
    goal: { x: definition.width - 130, y: goalY, width: 90, height: 90 },
    foodBowl: { x: bowlX, y: bowlY, width: 27, height: 27 },
    switches: definition.switches ? [{ x: switchX, y: switchY, width: 34, height: 58, on: false }] : [],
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
  const platforms = [...level.platforms, ...level.questionBlocks];
  const previousPlatform = platforms.find((platform) => platform.id === player.platformId);
  player.hitBlockId = null;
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

  const playerCenterX = player.x + player.width / 2;
  if (player.vy >= 0) {
    for (const platform of platforms) {
      const overlapX = player.x + player.width > platform.x && player.x < platform.x + platform.width;
      if (!overlapX) continue;
      const top = surfaceYAt(platform, playerCenterX);
      const crossedTop = previousBottom <= top && player.y + player.height >= top;
      const followingSlope = platform.kind === "slope" &&
        Math.abs(previousBottom - top) <= 24 &&
        (previousPlatform?.id === platform.id ||
          Math.abs(previousBottom - platform.startY) <= 10);
      if (crossedTop || followingSlope) {
        player.y = top - player.height;
        player.vy = 0;
        player.grounded = true;
        player.platformId = platform.id;
        break;
      }
    }
  } else {
    for (const block of level.questionBlocks) {
      const overlapsX = player.x + player.width > block.x && player.x < block.x + block.width;
      const crossedBottom = previousBottom - player.height >= block.y + block.height &&
        player.y <= block.y + block.height;
      if (overlapsX && crossedBottom) {
        player.y = block.y + block.height;
        player.vy = 0;
        player.hitBlockId = block.id;
        break;
      }
    }
  }

  player.animation += deltaSeconds * (Math.abs(player.vx) ? 13 : 3);
  if (player.y > VIEW_HEIGHT + PLAYER_HEIGHT) return { fell: true };
  return { fell: false, previousBottom };
}
