"use strict";

/* =========================================
   OFFROAD HILL CLIMB - COMPLETE GAME.JS
========================================= */

const $ = (id) => document.getElementById(id);

const canvas = $("gameCanvas");
const ctx = canvas?.getContext("2d");
const garageCanvas = $("garageCanvas");
const gctx = garageCanvas?.getContext("2d");

if (!canvas || !ctx) {
  console.error("Game canvas not found. Check gameCanvas ID in index.html.");
}

/* ---------- GAME CONFIG ---------- */

const WORLDS = Object.freeze({
  hills: Object.freeze({
    name: "Green Hills",
    sky: "#83c9ed",
    ground: "#608b42",
    rough: 1,
    hill: "#47743a"
  }),
  desert: Object.freeze({
    name: "Desert Run",
    sky: "#f2bd78",
    ground: "#c18a45",
    rough: 1.5,
    hill: "#a96e37"
  }),
  snow: Object.freeze({
    name: "Snow Valley",
    sky: "#a8d9ed",
    ground: "#e8f3f5",
    rough: 0.8,
    hill: "#b9dce8"
  })
});

const UPGRADE_NAMES = Object.freeze({
  engine: "Engine",
  tyres: "Tyres",
  suspension: "Suspension",
  fuel: "Fuel"
});

let coins = 500;
let selectedWorld = "hills";
let activeWorld = WORLDS.hills;
let upgrades = {
  engine: 0,
  tyres: 0,
  suspension: 0,
  fuel: 0
};

let screen = "homeScreen";
let running = false;
let paused = false;
let finished = false;

let car;
let cameraX = 0;
let distance = 0;
let score = 0;
let runCoins = 0;
let collectedCoins = new Set();
let fuel = 100;
let nitro = 100;
let temperature = 35;
let gear = 1;
let wheelRotation = 0;

let keys = Object.create(null);
let touch = {
  gas: false,
  brake: false,
  left: false,
  right: false,
  jump: false,
  nitro: false
};

let lastTime = 0;
let animationId = 0;
let toastTimer = null;

/* ---------- CANVAS HELPERS ---------- */

// Works even in browsers without CanvasRenderingContext2D.roundRect().
function roundedRectPath(context, x, y, width, height, radius) {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  context.beginPath();
  context.moveTo(x + r, y);
  context.arcTo(x + width, y, x + width, y + height, r);
  context.arcTo(x + width, y + height, x, y + height, r);
  context.arcTo(x, y + height, x, y, r);
  context.arcTo(x, y, x + width, y, r);
  context.closePath();
}

/* ---------- SCREEN MANAGEMENT ---------- */

function showScreen(id) {
  document.querySelectorAll(".screen").forEach((element) => {
    element.classList.remove("active");
  });

  const target = $(id);
  if (target) target.classList.add("active");

  screen = id;
}

function showToast(message) {
  const element = $("gameToast");
  if (!element) return;

  element.textContent = message;
  element.classList.add("show");

  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    element.classList.remove("show");
  }, 2200);
}

/* ---------- WORLD SELECTION ---------- */

document.querySelectorAll("[data-world]").forEach((card) => {
  card.addEventListener("click", () => {
    const world = card.dataset.world;
    if (!WORLDS[world]) return;

    selectedWorld = world;

    document.querySelectorAll("[data-world]").forEach((item) => {
      item.classList.toggle("selected", item === card);
    });

    const label = $("selectedWorldName");
    if (label) label.textContent = WORLDS[world].name;
  });
});

$("startEngine")?.addEventListener("click", () => {
  showScreen("worldScreen");
});

$("startRace")?.addEventListener("click", () => {
  startRace(selectedWorld);
});

/* ---------- CANVAS RESIZE ---------- */

function resizeCanvas() {
  if (!canvas || !ctx) return;

  const rect = canvas.getBoundingClientRect();
  const width = Math.max(320, rect.width || canvas.clientWidth || 800);
  const height = Math.max(250, rect.height || canvas.clientHeight || 440);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  if (car && Number.isFinite(car.x)) {
    drawGame();
  }
}

window.addEventListener("resize", () => {
  resizeCanvas();
  drawGarage();
});

/* ---------- TERRAIN ---------- */

function terrainY(x) {
  const height = canvas?.clientHeight || 440;
  const base = height * 0.73;
  const rough = activeWorld.rough;

  return base
    + Math.sin(x * 0.006) * 38 * rough
    + Math.sin(x * 0.014) * 17 * rough
    + Math.sin(x * 0.002) * 45 * rough
    + Math.sin(x * 0.027) * 7 * rough;
}

function drawTerrain() {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;

  ctx.beginPath();
  ctx.moveTo(0, height);

  for (let sx = 0; sx <= width + 10; sx += 8) {
    const worldX = sx + cameraX;
    ctx.lineTo(sx, terrainY(worldX));
  }

  ctx.lineTo(width, height);
  ctx.closePath();

  ctx.fillStyle = activeWorld.ground;
  ctx.fill();

  ctx.beginPath();

  for (let sx = 0; sx <= width + 10; sx += 8) {
    const y = terrainY(sx + cameraX);

    if (sx === 0) ctx.moveTo(sx, y);
    else ctx.lineTo(sx, y);
  }

  ctx.strokeStyle = activeWorld.hill;
  ctx.lineWidth = 5;
  ctx.stroke();

  // Small ground details
  for (let i = 0; i < 25; i++) {
    const x = ((i * 97 - cameraX * 0.6) % (width + 40) + width + 40) % (width + 40);
    const y = terrainY(x + cameraX) + 15;

    ctx.fillStyle = activeWorld.hill;
    ctx.fillRect(x, y, 3, 2);
  }
}

/* ---------- BACKGROUND ---------- */

function drawBackground() {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;

  const gradient = ctx.createLinearGradient(0, 0, 0, height);
  gradient.addColorStop(0, activeWorld.sky);
  gradient.addColorStop(1, "#f4dfb2");

  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);

  // Sun
  ctx.beginPath();
  ctx.arc(width * 0.8, height * 0.19, 35, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,240,180,0.9)";
  ctx.fill();

  // Distant hills
  for (let i = 0; i < 5; i++) {
    const x = i * 260 - (cameraX * 0.15 % 260);

    ctx.beginPath();
    ctx.moveTo(x - 100, height * 0.66);
    ctx.quadraticCurveTo(x + 80, height * 0.28, x + 260, height * 0.66);
    ctx.lineTo(x + 260, height);
    ctx.lineTo(x - 100, height);
    ctx.closePath();

    ctx.fillStyle = activeWorld.hill;
    ctx.globalAlpha = 0.28;
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

/* ---------- CAR SETUP ---------- */

function resetRace() {
  const ground = terrainY(100);

  car = {
    x: 100,
    y: ground - 35,
    vx: 0,
    vy: 0,
    angle: 0,
    angularVelocity: 0,
    onGround: true,
    health: 100,
    wheelSpin: 0
  };

  cameraX = 0;
  distance = 0;
  score = 0;
  runCoins = 0;
  collectedCoins = new Set();
  fuel = Math.min(100, 70 + upgrades.fuel * 10);
  nitro = 100;
  temperature = 35;
  gear = 1;
  wheelRotation = 0;

  touch = {
    gas: false,
    brake: false,
    left: false,
    right: false,
    jump: false,
    nitro: false
  };

  keys = Object.create(null);

  updateHUD();
}

/* ---------- START RACE ---------- */

function startRace(worldName) {
  if (!WORLDS[worldName]) worldName = "hills";

  activeWorld = WORLDS[worldName];
  selectedWorld = worldName;

  running = false;
  cancelAnimationFrame(animationId);
  paused = false;
  finished = false;

  $("pauseOverlay")?.classList.remove("show");
  $("resultOverlay")?.classList.remove("show");

  // IMPORTANT: Show canvas BEFORE calculating terrain.
  showScreen("gameScreen");

  requestAnimationFrame(() => {
    resizeCanvas();
    resetRace();

    running = true;
    lastTime = performance.now();

    cancelAnimationFrame(animationId);
    animationId = requestAnimationFrame(gameLoop);
  });
}

/* ---------- CAR DRAWING ---------- */

function drawWheel(x, y, radius) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(car.wheelSpin);

  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fillStyle = "#17191c";
  ctx.fill();

  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.53, 0, Math.PI * 2);
  ctx.fillStyle = "#aab1b8";
  ctx.fill();

  ctx.strokeStyle = "#525b63";
  ctx.lineWidth = 3;

  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(radius * 0.4, 0);
    ctx.stroke();
  }

  ctx.restore();
}

function drawCar() {
  if (!car) return;

  const x = car.x - cameraX;
  const y = car.y;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(car.angle);

  // Shadow
  ctx.fillStyle = "rgba(0,0,0,0.18)";
  ctx.beginPath();
  ctx.ellipse(0, 25, 55, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  // Suspension
  ctx.strokeStyle = "#444";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-28, 9);
  ctx.lineTo(-30, 23);
  ctx.moveTo(30, 9);
  ctx.lineTo(30, 23);
  ctx.stroke();

  // Main body
  ctx.fillStyle = "#df382d";
  roundedRectPath(ctx, -45, -18, 90, 30, 9);
  ctx.fill();

  // Roof
  ctx.fillStyle = "#a9221d";
  ctx.beginPath();
  ctx.moveTo(-24, -18);
  ctx.lineTo(-10, -39);
  ctx.lineTo(22, -39);
  ctx.lineTo(35, -18);
  ctx.closePath();
  ctx.fill();

  // Window
  ctx.fillStyle = "#a9dcec";
  ctx.beginPath();
  ctx.moveTo(-15, -21);
  ctx.lineTo(-7, -34);
  ctx.lineTo(17, -34);
  ctx.lineTo(26, -21);
  ctx.closePath();
  ctx.fill();

  // Bumper
  ctx.fillStyle = "#30353b";
  ctx.fillRect(37, -2, 14, 8);
  ctx.fillRect(-49, -2, 10, 8);

  // Headlight
  ctx.fillStyle = "#fff2a6";
  ctx.fillRect(40, -13, 7, 7);

  drawWheel(-29, 17, 15);
  drawWheel(29, 17, 15);

  ctx.restore();
}

/* ---------- COINS ---------- */

function drawCoins() {
  const width = canvas.clientWidth;
  const firstIndex = Math.max(0, Math.floor((cameraX - 300) / 125));

  for (let i = firstIndex; i < firstIndex + 14; i++) {
    const worldX = 300 + i * 125;
    const coinId = i;
    const screenX = worldX - cameraX;

    if (screenX < -30 || screenX > width + 30) continue;
    if (collectedCoins.has(coinId)) continue;

    const y = terrainY(worldX) - 65 - Math.sin(worldX) * 8;

    ctx.beginPath();
    ctx.arc(screenX, y, 10, 0, Math.PI * 2);
    ctx.fillStyle = "#ffca28";
    ctx.fill();

    ctx.strokeStyle = "#e99500";
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = "#fff4bc";
    ctx.font = "bold 12px Arial";
    ctx.textAlign = "center";
    ctx.fillText("$", screenX, y + 4);
  }
}

/* ---------- GAME DRAW ---------- */

function drawGame() {
  if (!ctx || !canvas.clientWidth || !canvas.clientHeight) return;

  drawBackground();
  drawTerrain();
  drawCoins();
  drawCar();
}

/* ---------- PHYSICS ---------- */

function updatePhysics(dt) {
  if (!car || !running || paused || finished) return;

  const gas = keys.ArrowRight || keys.KeyD || touch.gas;
  const brake = keys.ArrowLeft || keys.KeyA || touch.brake;
  const left = keys.ArrowUp || touch.left;
  const right = keys.ArrowDown || touch.right;
  const jump = keys.Space || touch.jump;
  const usingNitro = keys.ShiftLeft || touch.nitro;

  const enginePower = 280 + upgrades.engine * 45;
  const grip = 1 + upgrades.tyres * 0.12;
  const suspension = 1 + upgrades.suspension * 0.1;

  if (gas && fuel > 0) {
    car.vx += enginePower * dt * 0.55;
    fuel -= dt * 1.2;
  }

  if (brake) {
    car.vx -= 230 * dt;
  }

  if (usingNitro && nitro > 0 && gas) {
    car.vx += 480 * dt;
    nitro -= dt * 22;
  } else {
    nitro = Math.min(100, nitro + dt * 4);
  }

  car.vx *= Math.pow(0.985, dt * 60);
  car.vx = Math.max(-80, Math.min(car.vx, 520));

  const nextX = car.x + car.vx * dt;
  const groundY = terrainY(nextX);
  const wheelHeight = 34;

  if (jump && car.onGround) {
    car.vy = -310;
    car.onGround = false;
  }

  if (!car.onGround) {
    car.vy += 750 * dt;
    car.y += car.vy * dt;

    if (car.y >= groundY - wheelHeight) {
      car.y = groundY - wheelHeight;
      car.vy = 0;
      car.onGround = true;
    }
  } else {
    car.y = groundY - wheelHeight;
  }

  const slopeAhead = terrainY(nextX + 25) - terrainY(nextX - 25);

  // Tyre upgrades improve traction on climbs and reduce uphill speed loss.
  if (car.onGround && slopeAhead > 0) {
    car.vx -= (slopeAhead * dt * 1.8) / grip;
  } else if (car.onGround && slopeAhead < 0) {
    car.vx += Math.min(18, Math.abs(slopeAhead) * 0.12) * dt;
  }

  const targetAngle = Math.atan2(slopeAhead, 50);

  if (car.onGround) {
    car.angle += (targetAngle - car.angle) * Math.min(1, dt * 8 * suspension);
  } else {
    if (left) car.angularVelocity -= 2.8 * dt;
    if (right) car.angularVelocity += 2.8 * dt;

    car.angularVelocity *= 0.98;
    car.angle += car.angularVelocity * dt;
  }

  car.x = nextX;

  if (car.onGround && Math.abs(car.angle) > 1.05) {
    car.vx *= 0.97;
  }

  car.wheelSpin += car.vx * dt * 0.035;

  cameraX = Math.max(0, car.x - canvas.clientWidth * 0.32);

  distance = Math.max(distance, Math.floor(car.x / 10));
  score = distance * 2 + runCoins * 25;

  fuel = Math.max(0, fuel);
  nitro = Math.max(0, Math.min(100, nitro));
  temperature = Math.min(110, 35 + Math.abs(car.vx) * 0.12);

  gear = car.vx < 100 ? 1 : car.vx < 220 ? 2 : car.vx < 350 ? 3 : 4;

  // Collect each visible coin once when the car passes close to it.
  const firstCoinIndex = Math.max(0, Math.floor((car.x - 330) / 125));
  for (let i = firstCoinIndex; i <= firstCoinIndex + 2; i++) {
    const coinX = 300 + i * 125;
    const coinY = terrainY(coinX) - 65 - Math.sin(coinX) * 8;
    const carCenterY = car.y - 15;

    if (
      !collectedCoins.has(i) &&
      Math.abs(car.x - coinX) < 27 &&
      Math.abs(carCenterY - coinY) < 32
    ) {
      collectedCoins.add(i);
      runCoins += 1;
      score = distance * 2 + runCoins * 25;
    }
  }

  if (fuel <= 0) {
    fuel = 0;
    if (car.vx < 12) finishRace();
  }

  if (car.y > canvas.clientHeight + 180) {
    finishRace();
  }

  updateHUD();
}

/* ---------- HUD ---------- */

function setBar(id, value) {
  const element = $(id);
  if (element) element.style.width = `${Math.max(0, Math.min(100, value))}%`;
  }

function updateHUD() {
  const speed = Math.round(Math.abs(car?.vx || 0) * 0.35);

  if ($("speedValue")) $("speedValue").textContent = speed;
  if ($("rpmValue")) $("rpmValue").textContent = Math.round(speed * 35);
  if ($("fuelValue")) $("fuelValue").textContent = `${Math.round(fuel)}%`;
  if ($("nitroValue")) $("nitroValue").textContent = `${Math.round(nitro)}%`;
  if ($("gearValue")) $("gearValue").textContent = `D${gear}`;
  if ($("tempValue")) $("tempValue").textContent = `${Math.round(temperature)}°`;
  if ($("distanceValue")) $("distanceValue").textContent = `${distance} m`;
  if ($("scoreValue")) $("scoreValue").textContent = score;
  if ($("runCoins")) $("runCoins").textContent = runCoins;
  if ($("coinBalance")) $("coinBalance").textContent = coins;

  setBar("speedBar", speed / 2);
  setBar("rpmBar", speed / 2);
  setBar("fuelBar", fuel);
  setBar("nitroBar", nitro);
  setBar("tempBar", temperature / 1.2);
}

/* ---------- GAME LOOP ---------- */

function gameLoop(timestamp) {
  if (!running) return;

  const dt = Math.min((timestamp - lastTime) / 1000 || 0, 0.035);
  lastTime = timestamp;

  if (!paused && !finished) {
    updatePhysics(dt);
    drawGame();
  }

  if (running) {
    animationId = requestAnimationFrame(gameLoop);
  }
}

/* ---------- PAUSE / RESUME ---------- */

function pauseGame() {
  if (!running || finished) return;

  paused = true;
  $("pauseOverlay")?.classList.add("show");
}

function resumeGame() {
  paused = false;
  $("pauseOverlay")?.classList.remove("show");
  lastTime = performance.now();
}

$("pauseButton")?.addEventListener("click", pauseGame);
$("resumeButton")?.addEventListener("click", resumeGame);

$("restartButton")?.addEventListener("click", () => {
  startRace(selectedWorld);
});

$("homeButton")?.addEventListener("click", () => {
  running = false;
  cancelAnimationFrame(animationId);
  showScreen("homeScreen");
});

/* ---------- FINISH RACE ---------- */

function finishRace() {
  if (finished) return;

  finished = true;
  running = false;

  const earned = Math.max(10, Math.floor(distance / 8) + runCoins * 10);
  coins += earned;

  if ($("resultDistance")) $("resultDistance").textContent = `${distance} m`;
  if ($("resultScore")) $("resultScore").textContent = score;
  if ($("resultCoins")) $("resultCoins").textContent = `+${earned}`;

  $("resultOverlay")?.classList.add("show");

  updateHUD();
}

$("playAgainButton")?.addEventListener("click", () => {
  startRace(selectedWorld);
});

$("resultHomeButton")?.addEventListener("click", () => {
  $("resultOverlay")?.classList.remove("show");
  showScreen("homeScreen");
});

/* ---------- KEYBOARD CONTROLS ---------- */

window.addEventListener("keydown", (event) => {
  const allowed = [
    "ArrowRight", "ArrowLeft", "ArrowUp",
    "ArrowDown", "Space", "ShiftLeft"
  ];

  if (allowed.includes(event.code)) event.preventDefault();

  keys[event.code] = true;

  if (event.code === "Escape" && running) {
    if (paused) resumeGame();
    else pauseGame();
  }
});

window.addEventListener("keyup", (event) => {
  keys[event.code] = false;
});

window.addEventListener("blur", () => {
  keys = Object.create(null);
});

/* ---------- MOBILE CONTROLS ---------- */

function bindHold(id, property) {
  const element = $(id);
  if (!element) return;

  const start = (event) => {
    event.preventDefault();
    touch[property] = true;
    element.classList.add("pressed");

    if (element.setPointerCapture && event.pointerId !== undefined) {
      element.setPointerCapture(event.pointerId);
    }
  };

  const stop = (event) => {
    if (event) event.preventDefault();
    touch[property] = false;
    element.classList.remove("pressed");
  };

  element.addEventListener("pointerdown", start);
  element.addEventListener("pointerup", stop);
  element.addEventListener("pointercancel", stop);
  element.addEventListener("lostpointercapture", stop);
  element.addEventListener("contextmenu", (event) => event.preventDefault());
}

bindHold("gasControl", "gas");
bindHold("brakeControl", "brake");
bindHold("balanceLeft", "left");
bindHold("balanceRight", "right");
bindHold("jumpControl", "jump");
bindHold("nitroControl", "nitro");

/* ---------- GARAGE ---------- */

function drawGarage() {
  if (!gctx || !garageCanvas) return;

  const width = garageCanvas.clientWidth || 500;
  const height = garageCanvas.clientHeight || 260;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  garageCanvas.width = width * dpr;
  garageCanvas.height = height * dpr;
  gctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  gctx.clearRect(0, 0, width, height);

  gctx.fillStyle = "#202a36";
  gctx.fillRect(0, 0, width, height);

  gctx.fillStyle = "#35424d";
  gctx.fillRect(0, height * 0.72, width, height * 0.28);

  // Garage vehicle
  gctx.save();
  gctx.translate(width / 2, height * 0.59);

  gctx.fillStyle = "#df382d";
  roundedRectPath(gctx, -85, -35, 170, 50, 12);
  gctx.fill();

  gctx.fillStyle = "#a9221d";
  gctx.beginPath();
  gctx.moveTo(-45, -35);
  gctx.lineTo(-20, -75);
  gctx.lineTo(35, -75);
  gctx.lineTo(60, -35);
  gctx.closePath();
  gctx.fill();

  gctx.fillStyle = "#9ed9eb";
  gctx.fillRect(-15, -67, 40, 26);

  for (const x of [-53, 53]) {
    gctx.beginPath();
    gctx.arc(x, 17, 22, 0, Math.PI * 2);
    gctx.fillStyle = "#17191c";
    gctx.fill();

    gctx.beginPath();
    gctx.arc(x, 17, 10, 0, Math.PI * 2);
    gctx.fillStyle = "#aab1b8";
    gctx.fill();
  }

  gctx.restore();
}

$("openGarage")?.addEventListener("click", () => {
  showScreen("garageScreen");
  requestAnimationFrame(drawGarage);
});

$("garageBack")?.addEventListener("click", () => {
  showScreen("homeScreen");
});

function upgradeCost(type) {
  return 150 + upgrades[type] * 125;
}

function updateGarageButtons() {
  document.querySelectorAll("[data-upgrade]").forEach((button) => {
    const type = button.dataset.upgrade;
    if (!UPGRADE_NAMES[type]) return;

    const level = upgrades[type];
    const cost = upgradeCost(type);

    button.textContent = `${UPGRADE_NAMES[type]} Lv.${level} - ${cost} Coins`;
  });

  if ($("coinBalance")) $("coinBalance").textContent = coins;
}

document.querySelectorAll("[data-upgrade]").forEach((button) => {
  button.addEventListener("click", () => {
    const type = button.dataset.upgrade;
    if (!UPGRADE_NAMES[type]) return;

    const cost = upgradeCost(type);

    if (coins < cost) {
      showToast("Not enough coins!");
      return;
    }

    if (upgrades[type] >= 10) {
      showToast("Maximum level reached!");
      return;
    }

    coins -= cost;
    upgrades[type] += 1;

    updateGarageButtons();
    updateHUD();
    drawGarage();

    showToast(`${UPGRADE_NAMES[type]} upgraded!`);
  });
});

/* ---------- INITIALIZATION ---------- */

function initializeGame() {
  if ($("selectedWorldName")) {
    $("selectedWorldName").textContent = WORLDS[selectedWorld].name;
  }

  const firstWorld = document.querySelector('[data-world="hills"]');
  firstWorld?.classList.add("selected");

  updateGarageButtons();
  updateHUD();
  drawGarage();

  // Canvas is initially hidden; it is resized again when the race opens.
  resizeCanvas();

  showScreen("homeScreen");
}

initializeGame();
