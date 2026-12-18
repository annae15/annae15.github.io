"use strict";

const canvas = document.getElementById("game-canvas");
const statusMessage = document.getElementById("game-status");
const restartButton = document.getElementById("restart-button");
const context = canvas.getContext("2d");

if (!context) {
  throw new Error("Superpup could not start because this browser does not support canvas.");
}

const canvasWidth = canvas.width;
const canvasHeight = canvas.height;
const worldWidth = 3400;
const groundTop = 465;
const playerWidth = 60;
const playerHeight = 50;
const runSpeed = 285;
const gravity = 1500;
const jumpSpeed = 620;
const goalX = worldWidth - 210;

const platforms = [
  { x: 0, y: groundTop, width: worldWidth, height: canvasHeight - groundTop },
  { x: 310, y: 375, width: 165, height: 16 },
  { x: 545, y: 345, width: 155, height: 16 },
  { x: 785, y: 375, width: 190, height: 16 },
  { x: 1110, y: 355, width: 175, height: 16 },
  { x: 1370, y: 330, width: 165, height: 16 },
  { x: 1625, y: 375, width: 195, height: 16 },
  { x: 1960, y: 350, width: 165, height: 16 },
  { x: 2220, y: 375, width: 200, height: 16 },
  { x: 2560, y: 345, width: 180, height: 16 },
  { x: 2850, y: 375, width: 180, height: 16 }
];

const player = {
  x: 80,
  y: groundTop - playerHeight,
  velocityY: 0,
  velocityX: 0,
  onGround: true
};

const keysDown = new Set();
const clouds = [
  { x: 100, y: 95, size: 1 },
  { x: 390, y: 145, size: 0.8 },
  { x: 730, y: 82, size: 1.1 },
  { x: 930, y: 175, size: 0.75 }
];

let cameraX = 0;
let jumpRequested = false;
let gameWon = false;
let animationTime = 0;
let previousFrameTime = 0;

function handleKeyDown(event) {
  const controlledKeys = ["ArrowLeft", "ArrowRight", "ArrowUp", "Space", "KeyA", "KeyD"];
  if (!controlledKeys.includes(event.code)) return;

  if (event.target instanceof HTMLElement && event.target.closest("button")) return;

  event.preventDefault();
  if (!keysDown.has(event.code) && (event.code === "Space" || event.code === "ArrowUp")) {
    jumpRequested = true;
  }
  keysDown.add(event.code);
}

function handleKeyUp(event) {
  keysDown.delete(event.code);
}

window.addEventListener("keydown", handleKeyDown);
window.addEventListener("keyup", handleKeyUp);
window.addEventListener("blur", () => keysDown.clear());

canvas.addEventListener("click", () => canvas.focus({ preventScroll: true }));

restartButton.addEventListener("click", resetGame);

function resetGame() {
  player.x = 80;
  player.y = groundTop - playerHeight;
  player.velocityX = 0;
  player.velocityY = 0;
  player.onGround = true;
  cameraX = 0;
  gameWon = false;
  jumpRequested = false;
  keysDown.clear();
  statusMessage.textContent = "Use the arrow keys or A and D to move. Press Space or Up to jump.";
}

function update(deltaSeconds) {
  if (gameWon) {
    jumpRequested = false;
    return;
  }

  const movingLeft = keysDown.has("ArrowLeft") || keysDown.has("KeyA");
  const movingRight = keysDown.has("ArrowRight") || keysDown.has("KeyD");
  const direction = Number(movingRight) - Number(movingLeft);

  player.velocityX = direction * runSpeed;
  player.x += player.velocityX * deltaSeconds;
  player.x = Math.max(0, Math.min(worldWidth - playerWidth, player.x));

  if (jumpRequested && player.onGround) {
    player.velocityY = -jumpSpeed;
    player.onGround = false;
  }
  jumpRequested = false;

  const previousBottom = player.y + playerHeight;
  player.velocityY += gravity * deltaSeconds;
  player.y += player.velocityY * deltaSeconds;
  player.onGround = false;

  for (const platform of platforms) {
    const playerRight = player.x + playerWidth;
    const playerBottom = player.y + playerHeight;
    const overlapsPlatform = playerRight > platform.x && player.x < platform.x + platform.width;
    const crossedPlatformTop = previousBottom <= platform.y && playerBottom >= platform.y;

    if (player.velocityY >= 0 && overlapsPlatform && crossedPlatformTop) {
      player.y = platform.y - playerHeight;
      player.velocityY = 0;
      player.onGround = true;
      break;
    }
  }

  if (player.y > canvasHeight + 150) {
    resetGame();
    return;
  }

  if (player.x + playerWidth >= goalX) {
    gameWon = true;
    statusMessage.textContent = "You made it home! Press Start over to play again.";
  }

  cameraX = Math.max(0, Math.min(worldWidth - canvasWidth, player.x - 260));
  animationTime += deltaSeconds;
}

function drawCloud(x, y, size) {
  context.fillStyle = "rgb(255 255 255 / 82%)";
  context.beginPath();
  context.ellipse(x, y, 34 * size, 17 * size, 0, 0, Math.PI * 2);
  context.ellipse(x - 24 * size, y + 5 * size, 22 * size, 13 * size, 0, 0, Math.PI * 2);
  context.ellipse(x + 24 * size, y + 5 * size, 24 * size, 14 * size, 0, 0, Math.PI * 2);
  context.fill();
}

function drawBackground() {
  const sky = context.createLinearGradient(0, 0, 0, canvasHeight);
  sky.addColorStop(0, "#8bd5f3");
  sky.addColorStop(1, "#e3f6d5");
  context.fillStyle = sky;
  context.fillRect(0, 0, canvasWidth, canvasHeight);

  context.fillStyle = "#ffe69a";
  context.beginPath();
  context.arc(790, 105, 38, 0, Math.PI * 2);
  context.fill();

  for (const cloud of clouds) {
    const loopWidth = canvasWidth + 180;
    let x = (cloud.x - cameraX * 0.18) % loopWidth;
    if (x < -80) x += loopWidth;
    drawCloud(x, cloud.y, cloud.size);
  }

  context.fillStyle = "#b8e3b1";
  context.beginPath();
  context.moveTo(0, groundTop);
  for (let x = -180; x <= canvasWidth + 180; x += 180) {
    const hillX = x - (cameraX * 0.22) % 180;
    context.quadraticCurveTo(hillX + 90, 300 + (x % 3) * 9, hillX + 180, groundTop);
  }
  context.lineTo(canvasWidth, groundTop);
  context.closePath();
  context.fill();
}

function drawWorld() {
  for (const platform of platforms) {
    context.fillStyle = platform.y === groundTop ? "#9b613d" : "#8e5637";
    context.fillRect(platform.x, platform.y, platform.width, platform.height);
    context.fillStyle = "#65ae59";
    context.fillRect(platform.x, platform.y, platform.width, 12);
    context.fillStyle = "#8cd16a";
    for (let x = platform.x + 14; x < platform.x + platform.width; x += 38) {
      context.fillRect(x, platform.y + 3, 5, 5);
    }
  }

  drawGoal();
  drawPuppy();
}

function drawGoal() {
  const houseX = goalX + 68;
  const houseY = groundTop - 63;

  context.fillStyle = "#75452f";
  context.fillRect(goalX + 30, groundTop - 112, 8, 112);
  context.fillStyle = "#f4c85c";
  context.beginPath();
  context.moveTo(goalX + 38, groundTop - 108);
  context.lineTo(goalX + 100, groundTop - 90);
  context.lineTo(goalX + 38, groundTop - 72);
  context.closePath();
  context.fill();

  context.fillStyle = "#e9ad67";
  context.fillRect(houseX, houseY + 25, 82, 63);
  context.fillStyle = "#a95f43";
  context.beginPath();
  context.moveTo(houseX - 9, houseY + 28);
  context.lineTo(houseX + 41, houseY - 5);
  context.lineTo(houseX + 91, houseY + 28);
  context.closePath();
  context.fill();
  context.fillStyle = "#70452f";
  context.fillRect(houseX + 31, houseY + 53, 22, 35);
  context.fillStyle = "#fff4d0";
  context.font = "bold 14px Trebuchet MS, Arial, sans-serif";
  context.fillText("HOME", houseX + 24, houseY + 18);
}

function drawPuppy() {
  const running = player.onGround && player.velocityX !== 0;
  const legSwing = running ? Math.sin(animationTime * 18) * 3 : 0;

  context.save();
  context.translate(player.x, player.y);

  context.fillStyle = "rgb(74 80 46 / 18%)";
  context.beginPath();
  context.ellipse(31, playerHeight - 1, 25, 5, 0, 0, Math.PI * 2);
  context.fill();

  context.fillStyle = "#a96f43";
  context.beginPath();
  context.ellipse(18, 30 + legSwing * 0.25, 5, 11, -0.3, 0, Math.PI * 2);
  context.ellipse(43, 30 - legSwing * 0.25, 5, 11, 0.3, 0, Math.PI * 2);
  context.fill();

  context.fillStyle = "#c98b54";
  context.beginPath();
  context.ellipse(29, 30, 21, 14, 0, 0, Math.PI * 2);
  context.fill();

  context.strokeStyle = "#9a603a";
  context.lineWidth = 4;
  context.beginPath();
  context.moveTo(10, 27);
  context.quadraticCurveTo(1, 20, 7, 16);
  context.stroke();

  context.fillStyle = "#a96f43";
  context.beginPath();
  context.ellipse(42, 17, 7, 13, -0.35, 0, Math.PI * 2);
  context.fill();

  context.fillStyle = "#d79a5d";
  context.beginPath();
  context.ellipse(43, 19, 15, 14, 0, 0, Math.PI * 2);
  context.fill();

  context.fillStyle = "#fff2dc";
  context.beginPath();
  context.ellipse(50, 25, 8, 5, 0, 0, Math.PI * 2);
  context.fill();

  context.fillStyle = "#35271f";
  context.beginPath();
  context.arc(48, 15, 2.2, 0, Math.PI * 2);
  context.arc(56, 23, 2.5, 0, Math.PI * 2);
  context.fill();

  context.fillStyle = "#e88d8a";
  context.beginPath();
  context.ellipse(50, 30, 3, 4, 0.2, 0, Math.PI * 2);
  context.fill();

  context.restore();
}

function draw() {
  drawBackground();
  context.save();
  context.translate(-cameraX, 0);
  drawWorld();
  context.restore();
}

function gameLoop(frameTime) {
  if (previousFrameTime === 0) previousFrameTime = frameTime;
  const deltaSeconds = Math.min((frameTime - previousFrameTime) / 1000, 0.033);
  previousFrameTime = frameTime;

  update(deltaSeconds);
  draw();
  requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);
