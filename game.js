"use strict";

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const goalsEl = document.getElementById("goals");
const pointsEl = document.getElementById("points");
const streakEl = document.getElementById("streak");
const upgradesEl = document.getElementById("upgrades");
const debugButton = document.getElementById("debugButton");
const resetButton = document.getElementById("resetButton");

const rink = {
  width: canvas.width,
  height: canvas.height,
  boards: 22,
  goalLine: 900,
  goalTop: 194,
  goalBottom: 346,
};

const upgrades = [
  {
    id: "power",
    name: "Shot Power",
    description: "More velocity gives the goalie less time to react.",
    level: 0,
    max: 5,
    baseCost: 2,
  },
  {
    id: "accuracy",
    name: "Precision Aim",
    description: "Cuts shot drift for cleaner corners.",
    level: 0,
    max: 5,
    baseCost: 2,
  },
  {
    id: "release",
    name: "Quick Release",
    description: "Shortens the time between shots.",
    level: 0,
    max: 5,
    baseCost: 3,
  },
  {
    id: "control",
    name: "Puck Control",
    description: "Improves skating speed and puck pickup range.",
    level: 0,
    max: 5,
    baseCost: 3,
  },
  {
    id: "deception",
    name: "Goalie Read",
    description: "Makes the goalie bite slower on lateral shots.",
    level: 0,
    max: 5,
    baseCost: 4,
  },
  {
    id: "rebounds",
    name: "Rebound Rubber",
    description: "Wall bounces keep more speed for second-chance shots.",
    level: 0,
    max: 5,
    baseCost: 3,
  },
  {
    id: "charge",
    name: "Loaded Shot",
    description: "Long clicks charge faster and release with more force.",
    level: 0,
    max: 5,
    baseCost: 4,
  },
  {
    id: "rewards",
    name: "Hot Hand",
    description: "Goals pay out more points, especially during streaks.",
    level: 0,
    max: 5,
    baseCost: 4,
  },
  {
    id: "crease",
    name: "Crease Crash",
    description: "Lets the shooter skate deeper into the attacking zone.",
    level: 0,
    max: 5,
    baseCost: 3,
  },
  {
    id: "screen",
    name: "Net-Front Screen",
    description: "Slows the goalie's read when the puck is on the way.",
    level: 0,
    max: 5,
    baseCost: 5,
  },
  {
    id: "amplifier",
    name: "Buff Doubler",
    description: "Each level doubles the positive effects of every other upgrade.",
    level: 0,
    max: 10,
    baseCost: 8,
  },
];

const state = {
  goals: 0,
  points: 0,
  streak: 0,
  debugFree: false,
  lastTime: performance.now(),
  shotCooldown: 0,
  charging: false,
  chargeTime: 0,
  shotMessage: "",
  messageTimer: 0,
  mouse: { x: 720, y: 270, down: false },
  keys: new Set(),
  touchDirs: new Set(),
  player: {
    x: 145,
    y: 270,
    r: 18,
    facing: 0,
  },
  puck: {
    x: 178,
    y: 270,
    r: 7,
    vx: 0,
    vy: 0,
    held: true,
    active: false,
  },
  goalie: {
    x: 858,
    y: 270,
    w: 26,
    h: 86,
    vy: 0,
    phase: 0,
  },
};

function level(id) {
  return upgrades.find((upgrade) => upgrade.id === id).level;
}

function buffMultiplier() {
  return 2 ** level("amplifier");
}

function scaledLevel(id) {
  return level(id) * buffMultiplier();
}

function cost(upgrade) {
  if (upgrade.id === "amplifier") {
    return upgrade.baseCost * 2 ** upgrade.level;
  }

  return upgrade.baseCost + upgrade.level * (upgrade.level + 1);
}

function formatUpgradeButton(upgrade) {
  if (upgrade.level >= upgrade.max) {
    return "Maxed";
  }

  if (state.debugFree) {
    return "Claim";
  }

  return `Buy - ${cost(upgrade)} pts`;
}

function renderUpgrades() {
  upgradesEl.innerHTML = "";

  upgrades.forEach((upgrade) => {
    const card = document.createElement("article");
    card.className = "upgrade-card";

    const top = document.createElement("div");
    top.className = "upgrade-top";

    const title = document.createElement("h2");
    title.className = "upgrade-name";
    title.textContent = upgrade.name;

    const levelText = document.createElement("span");
    levelText.className = "upgrade-level";
    levelText.textContent = `${upgrade.level}/${upgrade.max}`;

    const description = document.createElement("p");
    description.className = "upgrade-desc";
    description.textContent = upgrade.description;

    const button = document.createElement("button");
    button.type = "button";
    button.textContent = formatUpgradeButton(upgrade);
    button.disabled = upgrade.level >= upgrade.max || (!state.debugFree && state.points < cost(upgrade));
    button.addEventListener("click", () => buyUpgrade(upgrade.id));

    top.append(title, levelText);
    card.append(top, description, button);
    upgradesEl.append(card);
  });
}

function buyUpgrade(id) {
  const upgrade = upgrades.find((item) => item.id === id);
  if (!upgrade || upgrade.level >= upgrade.max) {
    return;
  }

  const price = cost(upgrade);
  if (!state.debugFree && state.points < price) {
    return;
  }

  if (!state.debugFree) {
    state.points -= price;
  }

  upgrade.level += 1;
  syncHud();
  flash(`${upgrade.name} upgraded`);
}

function syncHud() {
  goalsEl.textContent = state.goals;
  pointsEl.textContent = state.points;
  streakEl.textContent = state.streak;
  debugButton.classList.toggle("is-active", state.debugFree);
  debugButton.textContent = state.debugFree ? "Debug: upgrades are free" : "Debug: free upgrades";
  renderUpgrades();
}

function resetGame() {
  state.goals = 0;
  state.points = 0;
  state.streak = 0;
  state.shotCooldown = 0;
  state.charging = false;
  state.chargeTime = 0;
  state.player.x = 145;
  state.player.y = 270;
  state.goalie.y = 270;
  state.goalie.vy = 0;
  upgrades.forEach((upgrade) => {
    upgrade.level = 0;
  });
  resetPuck(true);
  syncHud();
  flash("Reset");
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function flash(text) {
  state.shotMessage = text;
  state.messageTimer = 1.25;
}

function resetPuck(held = true) {
  state.puck.vx = 0;
  state.puck.vy = 0;
  state.puck.active = false;
  state.puck.held = held;
  if (held) {
    carryPuck();
  } else {
    state.puck.x = 250;
    state.puck.y = rink.height / 2;
  }
}

function carryPuck() {
  const p = state.player;
  const aim = Math.atan2(state.mouse.y - p.y, state.mouse.x - p.x);
  p.facing = aim;
  state.puck.x = p.x + Math.cos(aim) * 31;
  state.puck.y = p.y + Math.sin(aim) * 31;
}

function chargeRate() {
  return 0.92 + scaledLevel("charge") * 0.06;
}

function maxChargeBonus() {
  return 1.35 + scaledLevel("charge") * 0.11;
}

function currentChargeBonus() {
  if (!state.charging) {
    return 0;
  }

  return clamp(state.chargeTime * chargeRate(), 0, maxChargeBonus());
}

function startCharge() {
  if (!state.puck.held || state.shotCooldown > 0) {
    return;
  }

  state.charging = true;
}

function releaseShot() {
  if (!state.charging) {
    return;
  }

  shoot(currentChargeBonus());
  state.charging = false;
  state.chargeTime = 0;
}

function shoot(chargeBonus = 0) {
  if (!state.puck.held || state.shotCooldown > 0) {
    return;
  }

  const p = state.player;
  const aim = Math.atan2(state.mouse.y - p.y, state.mouse.x - p.x);
  const driftRange = Math.max(0.01, 0.18 - scaledLevel("accuracy") * 0.012);
  const drift = (Math.random() - 0.5) * driftRange;
  const speed = (650 + scaledLevel("power") * 45) * (1 + chargeBonus);
  const angle = aim + drift;

  state.puck.held = false;
  state.puck.active = true;
  state.puck.vx = Math.cos(angle) * speed;
  state.puck.vy = Math.sin(angle) * speed;
  state.shotCooldown = Math.max(0.08, 0.76 - scaledLevel("release") * 0.045);
}

function awardGoal() {
  state.goals += 1;
  state.streak += 1;
  const rewardBoost = 1 + scaledLevel("rewards") * 0.25;
  const reward = Math.max(1, Math.floor((1 + Math.floor(state.streak / 3)) * rewardBoost));
  state.points += reward;
  flash(`Goal +${reward}`);
  resetPuck(true);
  syncHud();
}

function missShot(text) {
  state.streak = 0;
  flash(text);
  resetPuck(true);
  syncHud();
}

function updatePlayer(dt) {
  let dx = 0;
  let dy = 0;

  if (state.keys.has("arrowup") || state.keys.has("w") || state.touchDirs.has("up")) dy -= 1;
  if (state.keys.has("arrowdown") || state.keys.has("s") || state.touchDirs.has("down")) dy += 1;
  if (state.keys.has("arrowleft") || state.keys.has("a") || state.touchDirs.has("left")) dx -= 1;
  if (state.keys.has("arrowright") || state.keys.has("d") || state.touchDirs.has("right")) dx += 1;

  const length = Math.hypot(dx, dy) || 1;
  const speed = 245 + scaledLevel("control") * 12;
  const maxPlayerX = Math.min(state.goalie.x - 46, 750 + scaledLevel("crease") * 8);
  state.player.x = clamp(state.player.x + (dx / length) * speed * dt, 55, maxPlayerX);
  state.player.y = clamp(state.player.y + (dy / length) * speed * dt, 60, rink.height - 60);

  if (state.puck.held) {
    carryPuck();
    return;
  }

  const pickupRange = 28 + scaledLevel("control") * 2;
  const distance = Math.hypot(state.puck.x - state.player.x, state.puck.y - state.player.y);
  if (!state.puck.active && distance < pickupRange) {
    state.puck.held = true;
    carryPuck();
  }
}

function updatePuck(dt) {
  const puck = state.puck;
  if (puck.held) {
    return;
  }

  const speed = Math.hypot(puck.vx, puck.vy);
  const steps = Math.max(1, Math.ceil((speed * dt) / 16));
  const stepDt = dt / steps;

  for (let i = 0; i < steps; i += 1) {
    if (puck.held) {
      return;
    }

    updatePuckStep(stepDt);
  }

  if (Math.hypot(puck.vx, puck.vy) < 28) {
    puck.active = false;
  }
}

function updatePuckStep(dt) {
  const puck = state.puck;
  const previousX = puck.x;
  puck.x += puck.vx * dt;
  puck.y += puck.vy * dt;
  puck.vx *= 0.996;
  puck.vy *= 0.996;

  const bounce = Math.min(0.96, 0.64 + scaledLevel("rebounds") * 0.035);
  const leftWall = rink.boards + puck.r;
  const rightWall = rink.width - rink.boards - puck.r;
  const topWall = rink.boards + puck.r;
  const bottomWall = rink.height - rink.boards - puck.r;

  if (puck.y < topWall || puck.y > bottomWall) {
    puck.y = clamp(puck.y, topWall, bottomWall);
    puck.vy *= -bounce;
  }

  if (puck.x < leftWall || puck.x > rightWall) {
    puck.x = clamp(puck.x, leftWall, rightWall);
    puck.vx *= -bounce;
    if (puck.x === rightWall) {
      flash("Boards");
    }
  }

  const goalie = state.goalie;
  const withinGoalieX = puck.x + puck.r > goalie.x - goalie.w / 2 && puck.x - puck.r < goalie.x + goalie.w / 2;
  const withinGoalieY = puck.y + puck.r > goalie.y - goalie.h / 2 && puck.y - puck.r < goalie.y + goalie.h / 2;
  if (withinGoalieX && withinGoalieY && puck.vx > 0) {
    puck.vx *= -0.42;
    puck.vy += (puck.y - goalie.y) * 8;
    puck.active = false;
    state.streak = 0;
    flash("Save");
    syncHud();
  }

  if (previousX < rink.goalLine && puck.x >= rink.goalLine && puck.vx > 0) {
    if (puck.y > rink.goalTop && puck.y < rink.goalBottom) {
      awardGoal();
    }
  }
}

function updateGoalie(dt) {
  const goalie = state.goalie;
  goalie.phase += dt;
  const targetPuck = state.puck.active ? state.puck.y : rink.height / 2 + Math.sin(goalie.phase * 1.6) * 78;
  const deceptionLag = Math.max(0.12, 1 - scaledLevel("deception") * 0.035 - scaledLevel("screen") * 0.025);
  const target = clamp(targetPuck, rink.goalTop + 35, rink.goalBottom - 35);
  const chase = (target - goalie.y) * (5.4 * deceptionLag);
  goalie.vy = clamp(chase, -270 * deceptionLag, 270 * deceptionLag);
  goalie.y += goalie.vy * dt;
  goalie.h = Math.max(22, 86 - scaledLevel("deception") * 3 - scaledLevel("screen") * 2);
}

function update(dt) {
  state.shotCooldown = Math.max(0, state.shotCooldown - dt);
  state.messageTimer = Math.max(0, state.messageTimer - dt);
  if (state.charging && state.puck.held && state.shotCooldown <= 0) {
    state.chargeTime += dt;
  }
  updateGoalie(dt);
  updatePlayer(dt);
  updatePuck(dt);
}

function drawRink() {
  ctx.clearRect(0, 0, rink.width, rink.height);

  ctx.fillStyle = "#e9f8ff";
  ctx.fillRect(0, 0, rink.width, rink.height);

  ctx.strokeStyle = "rgba(17, 32, 51, 0.24)";
  ctx.lineWidth = 4;
  roundRect(18, 18, rink.width - 36, rink.height - 36, 28);
  ctx.stroke();

  ctx.strokeStyle = "rgba(43, 114, 184, 0.72)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(320, 22);
  ctx.lineTo(320, rink.height - 22);
  ctx.moveTo(660, 22);
  ctx.lineTo(660, rink.height - 22);
  ctx.stroke();

  ctx.strokeStyle = "rgba(215, 67, 67, 0.8)";
  ctx.beginPath();
  ctx.moveTo(480, 22);
  ctx.lineTo(480, rink.height - 22);
  ctx.stroke();

  ctx.strokeStyle = "rgba(43, 114, 184, 0.35)";
  ctx.lineWidth = 2;
  [210, 480, 750].forEach((x) => {
    ctx.beginPath();
    ctx.arc(x, rink.height / 2, 44, 0, Math.PI * 2);
    ctx.stroke();
  });

  ctx.strokeStyle = "#d74343";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(rink.goalLine, rink.goalTop);
  ctx.lineTo(rink.goalLine, rink.goalBottom);
  ctx.stroke();

  ctx.fillStyle = "rgba(215, 67, 67, 0.1)";
  ctx.fillRect(rink.goalLine, rink.goalTop, 44, rink.goalBottom - rink.goalTop);
  ctx.strokeStyle = "#d74343";
  ctx.lineWidth = 5;
  ctx.strokeRect(rink.goalLine, rink.goalTop, 44, rink.goalBottom - rink.goalTop);
}

function drawPlayer() {
  const p = state.player;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.facing);

  ctx.fillStyle = "#1f6fba";
  ctx.beginPath();
  ctx.arc(0, 0, p.r, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#f5fbff";
  ctx.fillRect(-7, -11, 14, 22);

  ctx.strokeStyle = "#2a170f";
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(10, 8);
  ctx.lineTo(42, 19);
  ctx.lineTo(58, 15);
  ctx.stroke();

  ctx.restore();

  ctx.strokeStyle = "rgba(17, 32, 51, 0.25)";
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 7]);
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(state.mouse.x, state.mouse.y);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawGoalie() {
  const g = state.goalie;
  ctx.save();
  ctx.translate(g.x, g.y);

  ctx.fillStyle = "#243142";
  roundRect(-g.w / 2 - 15, -g.h / 2 + 9, g.w + 30, g.h - 18, 7);
  ctx.fill();

  ctx.fillStyle = "#f7c948";
  roundRect(-g.w / 2, -g.h / 2, g.w, g.h, 7);
  ctx.fill();

  ctx.fillStyle = "#243142";
  ctx.fillRect(-g.w / 2 - 23, -26, 18, 52);
  ctx.fillRect(g.w / 2 + 5, -26, 18, 52);

  ctx.fillStyle = "#f5fbff";
  roundRect(-24, g.h / 2 - 14, 48, 16, 4);
  ctx.fill();

  ctx.restore();
}

function drawPuck() {
  const puck = state.puck;
  ctx.fillStyle = "rgba(17, 32, 51, 0.22)";
  ctx.beginPath();
  ctx.ellipse(puck.x + 3, puck.y + 5, puck.r + 2, puck.r, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#111820";
  ctx.beginPath();
  ctx.arc(puck.x, puck.y, puck.r, 0, Math.PI * 2);
  ctx.fill();
}

function drawMessage() {
  if (state.messageTimer <= 0) {
    return;
  }

  ctx.save();
  ctx.globalAlpha = Math.min(1, state.messageTimer);
  ctx.fillStyle = "rgba(17, 32, 51, 0.86)";
  roundRect(378, 36, 204, 48, 8);
  ctx.fill();
  ctx.fillStyle = "#f5fbff";
  ctx.font = "800 24px Inter, system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(state.shotMessage, 480, 60);
  ctx.restore();
}

function drawPowerMeter() {
  const cooldownRatio = 1 - state.shotCooldown / Math.max(0.08, 0.76 - scaledLevel("release") * 0.045);
  const chargeRatio = maxChargeBonus() > 0 ? currentChargeBonus() / maxChargeBonus() : 0;
  const fillRatio = state.charging ? chargeRatio : clamp(cooldownRatio, 0, 1);
  ctx.fillStyle = "rgba(17, 32, 51, 0.86)";
  roundRect(32, 32, 174, 18, 6);
  ctx.fill();
  ctx.fillStyle = state.charging ? "#d74343" : cooldownRatio >= 1 ? "#5ee0a0" : "#f7c948";
  roundRect(36, 36, 166 * fillRatio, 10, 5);
  ctx.fill();

  if (state.charging) {
    ctx.fillStyle = "rgba(17, 32, 51, 0.86)";
    ctx.font = "800 13px Inter, system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(`${(1 + currentChargeBonus()).toFixed(1)}x`, 214, 31);
  }
}

function draw() {
  drawRink();
  drawGoalie();
  drawPlayer();
  drawPuck();
  drawPowerMeter();
  drawMessage();
}

function roundRect(x, y, w, h, r) {
  const radius = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function loop(time) {
  const dt = Math.min(0.033, (time - state.lastTime) / 1000);
  state.lastTime = time;
  update(dt);
  draw();
  requestAnimationFrame(loop);
}

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  return {
    x: (event.clientX - rect.left) * scaleX,
    y: (event.clientY - rect.top) * scaleY,
  };
}

canvas.addEventListener("mousemove", (event) => {
  state.mouse = { ...state.mouse, ...canvasPoint(event) };
});

canvas.addEventListener("mousedown", (event) => {
  state.mouse = { ...state.mouse, ...canvasPoint(event), down: true };
  startCharge();
});

window.addEventListener("mouseup", () => {
  releaseShot();
  state.mouse.down = false;
});

window.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  const alreadyDown = state.keys.has(key);
  state.keys.add(key);
  if ((key === " " || key === "enter") && !alreadyDown) {
    event.preventDefault();
    startCharge();
  }
});

window.addEventListener("keyup", (event) => {
  const key = event.key.toLowerCase();
  if (key === " " || key === "enter") {
    releaseShot();
  }
  state.keys.delete(key);
});

document.querySelectorAll(".touch-btn[data-dir]").forEach((button) => {
  const dir = button.dataset.dir;
  button.addEventListener("pointerdown", () => state.touchDirs.add(dir));
  button.addEventListener("pointerup", () => state.touchDirs.delete(dir));
  button.addEventListener("pointercancel", () => state.touchDirs.delete(dir));
  button.addEventListener("pointerleave", () => state.touchDirs.delete(dir));
});

const touchShoot = document.querySelector(".shoot-touch");
touchShoot.addEventListener("pointerdown", startCharge);
touchShoot.addEventListener("pointerup", releaseShot);
touchShoot.addEventListener("pointercancel", releaseShot);
touchShoot.addEventListener("pointerleave", releaseShot);

debugButton.addEventListener("click", () => {
  state.debugFree = !state.debugFree;
  syncHud();
  flash(state.debugFree ? "Debug on" : "Debug off");
});

resetButton.addEventListener("click", resetGame);

syncHud();
resetPuck(true);
requestAnimationFrame(loop);
