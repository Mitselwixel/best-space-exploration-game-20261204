/* Stellar Drift — Survey of the Kestrel System
   A 2D deep-space survey game. All art is drawn in code; all assets local.
   Motion (vendored UMD 15.0.1) drives the spring feel: ship glide, camera,
   parallax starfield, menu stagger, hover springs, screen transitions. */
(function () {
  "use strict";
  var M = window.Motion || null;
  var animate = M ? M.animate : null;
  var drag = M ? M.drag : null;
  var stagger = M ? M.stagger : null;

  /* ---------- seeded RNG (same system every run) ---------- */
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  var rng = mulberry32(20261204);

  /* ---------- world ---------- */
  var WORLD = 4200;
  var STAR = { x: 2100, y: 2100, r: 130 };
  var PLANETS = [
    { id: 0, name: "Virelia",      kind: "Rocky desert world",   x: 880,  y: 940,  r: 46, color: "#c2703d", res: "Ore",     yield: 6, scanned: false, harvests: 0, ring: false },
    { id: 1, name: "Thalassa",     kind: "Deep ocean world",     x: 3250, y: 1080, r: 58, color: "#3d8fc2", res: "Data",    yield: 8, scanned: false, harvests: 0, ring: false },
    { id: 2, name: "Kestrel Prime",kind: "Garden world",         x: 1380, y: 3050, r: 64, color: "#4caf7d", res: "Crystal", yield: 5, scanned: false, harvests: 0, ring: true  },
    { id: 3, name: "Pyrrhos",      kind: "Volcanic forge world", x: 3320, y: 3180, r: 52, color: "#d94f30", res: "Ore",     yield: 7, scanned: false, harvests: 0, ring: false },
    { id: 4, name: "Nyx",          kind: "Frozen ice moon",      x: 620,  y: 2450, r: 40, color: "#bcd6ff", res: "Data",    yield: 6, scanned: false, harvests: 0, ring: true  }
  ];
  var ASTEROIDS = [];
  for (var i = 0; i < 64; i++) {
    var ang = rng() * Math.PI * 2, rad = 1480 + rng() * 300;
    ASTEROIDS.push({
      x: STAR.x + Math.cos(ang) * rad, y: STAR.y + Math.sin(ang) * rad,
      r: 10 + rng() * 22, rot: rng() * Math.PI * 2, spin: (rng() - .5) * .4,
      vx: (rng() - .5) * 6, vy: (rng() - .5) * 6, verts: 7 + Math.floor(rng() * 4)
    });
  }
  var RAD_ZONES = [
    { x: 2900, y: 2100, r: 320, label: "Radiation storm" },
    { x: 1300, y: 1750, r: 260, label: "Radiation storm" }
  ];
  var WIN_TARGET = 60;

  /* ---------- state ---------- */
  var ship = { x: 2100, y: 1450, vx: 0, vy: 0, angle: -Math.PI / 2, thrust: 0 };
  var disp = { x: ship.x, y: ship.y };          // Motion-spring display position
  var cam = { x: ship.x, y: ship.y };           // camera centre (world coords)
  var camTarget = { x: ship.x, y: ship.y };
  var fuel = 100, hull = 100, score = 0;
  var res = { Ore: 0, Crystal: 0, Data: 0 };
  var scannedCount = 0, harvestedTotal = 0, missionTime = 0;
  var phase = "menu"; // menu | how | playing | over | win
  var keys = {};
  var targetPlanet = null, nearPlanet = null, scanProgress = 0, scanning = null;
  var harvestCooldown = 0, invuln = 0, fuelEmptyTimer = 0, sfxOn = true;
  var dragging = false, dragLast = null;
  var logEntries = [];
  var lastSpringRetarget = 0;

  /* ---------- dom ---------- */
  function $(id) { return document.getElementById(id); }
  var canvas = $("game"), ctx = canvas.getContext("2d");
  var mini = $("mini"), mctx = mini.getContext("2d");
  function resize() {
    canvas.width = window.innerWidth; canvas.height = window.innerHeight;
  }
  window.addEventListener("resize", resize); resize();

  /* parallax star layers (two seeded fields, drawn as DOM dots for Motion transforms) */
  function buildStars(el, n, size, alpha) {
    var frag = document.createDocumentFragment();
    for (var i = 0; i < n; i++) {
      var s = document.createElement("i");
      s.style.cssText = "position:absolute;border-radius:50%;background:#fff;left:" +
        (rng() * 120).toFixed(1) + "%;top:" + (rng() * 120).toFixed(1) +
        "%;width:" + size + "px;height:" + size + "px;opacity:" + alpha.toFixed(2);
      frag.appendChild(s);
    }
    el.appendChild(frag);
  }
  buildStars($("starsFar"), 90, 2, .55);
  buildStars($("starsNear"), 55, 3, .9);

  /* ---------- audio (WebAudio synth only, no files) ---------- */
  var AC = null;
  function beep(freq, dur, type, vol) {
    if (!sfxOn) return;
    try {
      AC = AC || new (window.AudioContext || window.webkitAudioContext)();
      var o = AC.createOscillator(), g = AC.createGain();
      o.type = type || "sine"; o.frequency.value = freq;
      g.gain.setValueAtTime(vol || .06, AC.currentTime);
      g.gain.exponentialRampToValueAtTime(.0001, AC.currentTime + (dur || .12));
      o.connect(g); g.connect(AC.destination); o.start(); o.stop(AC.currentTime + (dur || .12));
    } catch (e) { /* audio unavailable: silent */ }
  }

  /* ---------- discovery log ---------- */
  function log(msg, cls) {
    var t = "T+" + String(Math.floor(missionTime / 60)).padStart(2, "0") + ":" +
            String(Math.floor(missionTime % 60)).padStart(2, "0");
    logEntries.push({ t: t, msg: msg });
    var el = $("log");
    var d = document.createElement("div");
    d.innerHTML = '<span class="t">' + t + '</span>' + msg;
    el.appendChild(d);
    while (el.children.length > 8) el.removeChild(el.firstChild);
    el.scrollTop = el.scrollHeight;
  }
  function toast(msg) {
    var el = $("toast");
    el.textContent = msg;
    if (animate) {
      animate(el, { opacity: [0, 1, 1, 0], y: [-8, 0, 0, -8], scale: [0.92, 1, 1, 0.98] },
        { duration: 2.6, times: [0, .08, .85, 1], type: "tween" });
    } else { el.style.opacity = 1; setTimeout(function () { el.style.opacity = 0; }, 2200); }
  }

  /* ---------- planet cards (DOM, Motion hover springs + stagger) ---------- */
  function buildPlanetCards() {
    var list = $("planetList");
    list.innerHTML = "";
    PLANETS.forEach(function (p) {
      var card = document.createElement("div");
      card.className = "planet-card"; card.dataset.id = p.id;
      card.innerHTML = '<div class="dot" style="background:radial-gradient(circle at 35% 35%,' + p.color + ',#0a0f22 75%)"></div>' +
        '<div><div class="nm">' + p.name + '</div><div class="st">' + p.kind + ' · ' + p.res + '</div></div>' +
        '<div class="dist">—</div>';
      card.addEventListener("click", function () {
        targetPlanet = p;
        log("Target locked: <b>" + p.name + "</b> — " + p.kind + ".");
        beep(660, .08, "triangle", .05);
        if (animate) animate(card, { scale: [1, 1.06, 1] }, { type: "spring", stiffness: 500, damping: 18 });
        document.querySelectorAll(".planet-card").forEach(function (c) {
          c.style.borderColor = (+c.dataset.id === p.id) ? "#5eead4" : "rgba(255,255,255,.08)";
        });
      });
      if (animate) {
        card.addEventListener("mouseenter", function () {
          animate(card, { scale: 1.045, x: 5 }, { type: "spring", stiffness: 420, damping: 19 });
        });
        card.addEventListener("mouseleave", function () {
          animate(card, { scale: 1, x: 0 }, { type: "spring", stiffness: 420, damping: 22 });
        });
      }
      list.appendChild(card);
    });
    /* Cards stay fully visible from the first paint; Motion springs handle
       hover feedback (see listeners above) instead of an entrance stagger,
       so a fast screenshot never catches the list half-faded. */
  }
  buildPlanetCards();

  function refreshCards() {
    PLANETS.forEach(function (p) {
      var card = document.querySelector('.planet-card[data-id="' + p.id + '"]');
      if (!card) return;
      var d = Math.hypot(p.x - ship.x, p.y - ship.y);
      card.querySelector(".dist").textContent = Math.round(d) + "u";
      var st = card.querySelector(".st");
      st.textContent = p.kind + " · " + p.res + (p.scanned ? " · ✓ scanned" : "") +
        (p.harvests >= 3 ? " · depleted" : "");
    });
  }

  /* ---------- screen transitions (Motion timeline) ---------- */
  function showScreen(id) {
    ["menuScreen", "howScreen", "overScreen", "winScreen"].forEach(function (s) {
      $(s).classList.add("hidden");
    });
    if (!id) return;
    var el = $(id);
    el.classList.remove("hidden");
    if (animate) animate(el, { opacity: [0, 1] }, { duration: .3 });
  }
  function hideScreens() { showScreen(null); }

  /* ---------- game flow ---------- */
  function resetGame() {
    ship.x = 2100; ship.y = 1450; ship.vx = 0; ship.vy = 0; ship.angle = -Math.PI / 2;
    disp.x = ship.x; disp.y = ship.y; cam.x = ship.x; cam.y = ship.y;
    camTarget.x = ship.x; camTarget.y = ship.y;
    fuel = 100; hull = 100; score = 0; res = { Ore: 0, Crystal: 0, Data: 0 };
    scannedCount = 0; harvestedTotal = 0; missionTime = 0; targetPlanet = null;
    nearPlanet = null; scanning = null; scanProgress = 0; invuln = 0; fuelEmptyTimer = 0;
    PLANETS.forEach(function (p) { p.scanned = false; p.harvests = 0; });
    $("log").innerHTML = ""; logEntries = [];
    $("scanPanel").style.display = "none";
    buildPlanetCards();
    log("Launch! <b>SS Kestrel</b> cleared the dock. Survey the Kestrel system.");
    log("Tip: fly close to a planet, press <b>E</b> to scan, <b>Space</b> to harvest.");
  }
  function startGame() {
    resetGame();
    phase = "playing";
    hideScreens();
    toast("Mission started — survey all 5 planets");
    beep(523, .15, "sine", .07); setTimeout(function () { beep(784, .18, "sine", .07); }, 140);
  }
  function fmtTime(s) { return Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0"); }
  function endGame(win, reason) {
    phase = win ? "win" : "over";
    $("scanPanel").style.display = "none";
    var total = res.Ore + res.Crystal + res.Data;
    if (win) {
      $("winScore").textContent = score;
      $("winSurvey").textContent = scannedCount + "/5";
      $("winRes").textContent = total;
      $("winTime").textContent = fmtTime(missionTime);
      showScreen("winScreen");
      beep(523, .2, "sine", .08); setTimeout(function () { beep(659, .2, "sine", .08); }, 180);
      setTimeout(function () { beep(784, .35, "sine", .08); }, 360);
    } else {
      $("overKicker").textContent = "Mission Failed";
      $("overTitle").innerHTML = "SIGNAL <span>LOST</span>";
      $("overReason").textContent = reason || "The Kestrel went dark among the stars.";
      $("overScore").textContent = score;
      $("overSurvey").textContent = scannedCount + "/5";
      $("overRes").textContent = total;
      $("overTime").textContent = fmtTime(missionTime);
      showScreen("overScreen");
      beep(220, .4, "sawtooth", .06); setTimeout(function () { beep(110, .6, "sawtooth", .06); }, 200);
    }
  }

  /* ---------- scan / harvest ---------- */
  function tryScan() {
    if (phase !== "playing" || !nearPlanet || scanning) return;
    if (nearPlanet.scanned) { toast(nearPlanet.name + " already scanned"); return; }
    scanning = nearPlanet; scanProgress = 0;
    $("scanBtn").disabled = true; $("scanBtn").textContent = "SCANNING…";
    beep(880, .1, "triangle", .06);
  }
  function finishScan(p) {
    p.scanned = true; scannedCount++;
    score += 150;
    log("Scan complete: <b>" + p.name + "</b> — rich in <b>" + p.res + "</b> (" + p.yield + "/harvest).");
    toast("Scanned " + p.name + " — +" + 150 + " pts");
    beep(1046, .15, "sine", .07);
    $("scanBtn").disabled = false; $("scanBtn").textContent = "SCAN PLANET";
    updateScanPanel();
    if (scannedCount === 5) {
      log("All five planets scanned! Bank " + WIN_TARGET + " resources to finish the survey.");
      toast("All planets scanned — reach " + WIN_TARGET + " resources to win");
    }
    checkWin();
  }
  function tryHarvest() {
    if (phase !== "playing" || !nearPlanet || harvestCooldown > 0) return;
    var p = nearPlanet;
    if (!p.scanned) { toast("Scan " + p.name + " first (press E)"); return; }
    if (p.harvests >= 3) { toast(p.name + " is depleted"); return; }
    harvestCooldown = 1.0;
    p.harvests++;
    res[p.res] += p.yield; harvestedTotal += p.yield; score += 25 * p.yield;
    fuel = Math.min(100, fuel + 4);
    log("Harvested <b>+" + p.yield + " " + p.res + "</b> from " + p.name +
        (p.harvests >= 3 ? " — deposit depleted." : "."));
    beep(392, .12, "square", .05); setTimeout(function () { beep(587, .12, "square", .05); }, 90);
    if (animate) {
      var card = document.querySelector('.planet-card[data-id="' + p.id + '"]');
      if (card) animate(card, { scale: [1, 1.08, 1] }, { type: "spring", stiffness: 500, damping: 15 });
    }
    updateScanPanel(); checkWin();
  }
  function checkWin() {
    if (phase === "playing" && scannedCount === 5 && harvestedTotal >= WIN_TARGET) {
      score += 500;
      log("Survey target reached — <b>mission complete!</b>");
      endGame(true);
    }
  }
  function updateScanPanel() {
    var panel = $("scanPanel");
    if (!nearPlanet || phase !== "playing") { panel.style.display = "none"; return; }
    var p = nearPlanet, d = Math.hypot(p.x - ship.x, p.y - ship.y);
    panel.style.display = "block";
    $("scanName").textContent = p.name + " — " + p.kind;
    $("scanRes").textContent = p.scanned ? p.res + " (" + p.yield + "/harvest)" : "??? — scan to reveal";
    $("scanYield").textContent = p.scanned ? "+" + p.yield + " " + p.res : "—";
    $("scanDist").textContent = Math.round(d) + "u";
    $("scanStatus").textContent = p.scanned ? (p.harvests >= 3 ? "Depleted" : "Scanned · " + (3 - p.harvests) + " harvests left") : "Unscanned";
    if (!scanning) {
      $("scanBtn").disabled = false;
      $("scanBtn").textContent = p.scanned ? "ALREADY SCANNED" : "SCAN PLANET";
      if (p.scanned) $("scanBtn").disabled = true;
    }
  }

  /* ---------- input ---------- */
  window.addEventListener("keydown", function (e) {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].indexOf(e.key) >= 0) e.preventDefault();
    keys[e.key.toLowerCase()] = true;
    if (e.key === "Enter" && phase === "menu") startGame();
    if (e.key.toLowerCase() === "h" && phase === "menu") { phase = "how"; showScreen("howScreen"); }
    if (e.key.toLowerCase() === "m") { sfxOn = !sfxOn; $("btnSfx").textContent = "Sound: " + (sfxOn ? "On" : "Off"); }
    if (e.key === "Escape" && phase === "how") { phase = "menu"; showScreen("menuScreen"); }
    if (e.key.toLowerCase() === "e") tryScan();
    if (e.key === " ") tryHarvest();
    if (e.key.toLowerCase() === "r" && (phase === "over" || phase === "win")) startGame();
  });
  window.addEventListener("keyup", function (e) { keys[e.key.toLowerCase()] = false; });
  $("btnLaunch").addEventListener("click", startGame);
  $("btnHow").addEventListener("click", function () { phase = "how"; showScreen("howScreen"); });
  $("btnBack").addEventListener("click", function () { phase = "menu"; showScreen("menuScreen"); });
  $("btnSfx").addEventListener("click", function () {
    sfxOn = !sfxOn; $("btnSfx").textContent = "Sound: " + (sfxOn ? "On" : "Off");
  });
  $("btnAgain").addEventListener("click", startGame);
  $("btnAgain2").addEventListener("click", startGame);
  $("scanBtn").addEventListener("click", tryScan);

  /* drag to pan the view (mouse on empty canvas) */
  canvas.addEventListener("mousedown", function (e) { dragging = true; dragLast = { x: e.clientX, y: e.clientY }; });
  window.addEventListener("mouseup", function () { dragging = false; dragLast = null; });
  window.addEventListener("mousemove", function (e) {
    if (!dragging || !dragLast) return;
    camTarget.x -= (e.clientX - dragLast.x);
    camTarget.y -= (e.clientY - dragLast.y);
    dragLast = { x: e.clientX, y: e.clientY };
  });

  /* Motion drag on the minimap: drag the map to pan the camera */
  if (drag) {
    var miniEl = $("minimap");
    drag(miniEl, {
      onMove: function (info) {
        var r = miniEl.getBoundingClientRect();
        var fx = Math.min(1, Math.max(0, (info.point.x - r.left) / r.width));
        var fy = Math.min(1, Math.max(0, (info.point.y - r.top) / r.height));
        camTarget.x = fx * WORLD; camTarget.y = fy * WORLD;
      },
      onEnd: function () { camTarget.x = ship.x; camTarget.y = ship.y; }
    });
  }

  /* ---------- physics + update ---------- */
  function update(dt) {
    if (phase !== "playing") return;
    missionTime += dt;
    var ax = 0, ay = 0, thrusting = false;
    if (keys["w"] || keys["arrowup"]) { ay -= 1; thrusting = true; }
    if (keys["s"] || keys["arrowdown"]) { ay += 1; thrusting = true; }
    if (keys["a"] || keys["arrowleft"]) { ax -= 1; thrusting = true; }
    if (keys["d"] || keys["arrowright"]) { ax += 1; thrusting = true; }
    if (thrusting) {
      var len = Math.hypot(ax, ay) || 1;
      ship.vx += (ax / len) * 340 * dt;
      ship.vy += (ay / len) * 340 * dt;
      ship.angle = Math.atan2(ay, ax);
      fuel = Math.max(0, fuel - 2.2 * dt);
      if (Math.random() < dt * 8) beep(90 + Math.random() * 40, .05, "sawtooth", .015);
    }
    /* springy inertia: velocity eases toward rest instead of stopping dead */
    var damp = Math.exp(-0.55 * dt);
    ship.vx *= damp; ship.vy *= damp;
    var sp = Math.hypot(ship.vx, ship.vy);
    if (sp > 520) { ship.vx *= 520 / sp; ship.vy *= 520 / sp; }
    ship.x += ship.vx * dt; ship.y += ship.vy * dt;
    ship.x = Math.max(60, Math.min(WORLD - 60, ship.x));
    ship.y = Math.max(60, Math.min(WORLD - 60, ship.y));

    /* Motion spring: display position chases physics position (visible overshoot/glide) */
    var now = performance.now();
    if (animate && now - lastSpringRetarget > 50) {
      lastSpringRetarget = now;
      animate(disp, { x: ship.x, y: ship.y },
        { type: "spring", stiffness: 110, damping: 15, mass: 0.9 });
    } else if (!animate) { disp.x = ship.x; disp.y = ship.y; }

    /* camera eases back to the ship when not panning */
    if (!dragging) {
      camTarget.x += (ship.x - camTarget.x) * Math.min(1, dt * 1.2);
      camTarget.y += (ship.y - camTarget.y) * Math.min(1, dt * 1.2);
    }
    cam.x += (camTarget.x - cam.x) * Math.min(1, dt * 4);
    cam.y += (camTarget.y - cam.y) * Math.min(1, dt * 4);

    /* solar recharge near the star, heat damage too close */
    var dStar = Math.hypot(ship.x - STAR.x, ship.y - STAR.y);
    if (dStar < 420 && dStar > STAR.r + 40) fuel = Math.min(100, fuel + 7 * dt);
    if (dStar < STAR.r + 30) { hull -= 14 * dt; if (Math.random() < dt * 2) log("Warning: hull overheating near the star!"); }

    /* asteroids */
    ASTEROIDS.forEach(function (a) {
      a.rot += a.spin * dt;
      a.x += a.vx * dt; a.y += a.vy * dt;
      var d = Math.hypot(a.x - ship.x, a.y - ship.y);
      if (d < a.r + 16 && invuln <= 0) {
        hull -= 9; invuln = 1.2;
        ship.vx += (ship.x - a.x) / (d || 1) * 160;
        ship.vy += (ship.y - a.y) / (d || 1) * 160;
        log("Hull hit! Asteroid strike — <b>-9 hull</b>.");
        beep(140, .25, "sawtooth", .08);
        if (animate) animate(canvas, { x: [0, -6, 5, -3, 0] }, { duration: .3 });
      }
    });
    if (invuln > 0) invuln -= dt;

    /* radiation zones */
    RAD_ZONES.forEach(function (z) {
      if (Math.hypot(ship.x - z.x, ship.y - z.y) < z.r) {
        hull -= 3.5 * dt;
        if (Math.random() < dt * 0.5) log("Radiation storm — hull draining!");
      }
    });

    /* nearest planet */
    nearPlanet = null;
    var best = 1e9;
    PLANETS.forEach(function (p) {
      var d = Math.hypot(p.x - ship.x, p.y - ship.y);
      if (d < p.r + 170 && d < best) { best = d; nearPlanet = p; }
    });
    if (scanning) {
      scanProgress += dt / 1.2;
      $("scanBtn").textContent = "SCANNING… " + Math.round(scanProgress * 100) + "%";
      if (scanProgress >= 1) { var done = scanning; scanning = null; finishScan(done); }
    }
    if (harvestCooldown > 0) harvestCooldown -= dt;

    /* fuel out: drift, then mission ends */
    if (fuel <= 0) {
      fuelEmptyTimer += dt;
      if (fuelEmptyTimer > 1 && Math.random() < dt * 0.5) log("Fuel empty — drifting on momentum…");
      if (fuelEmptyTimer > 4) { endGame(false, "Fuel ran dry. The Kestrel drifted cold and silent between the stars."); return; }
    } else fuelEmptyTimer = 0;
    if (hull <= 0) { hull = 0; endGame(false, "Hull integrity reached zero. The Kestrel broke apart in the dark."); return; }

    /* HUD */
    $("hullVal").textContent = Math.round(hull) + "%";
    $("fuelVal").textContent = Math.round(fuel) + "%";
    $("hullBar").style.width = hull + "%";
    $("fuelBar").style.width = fuel + "%";
    $("scoreVal").textContent = score;
    $("surveyVal").textContent = scannedCount + " / 5";
    $("clockVal").textContent = "T+ " + fmtTime(missionTime);
    $("oreVal").textContent = res.Ore;
    $("crysVal").textContent = res.Crystal;
    $("dataVal").textContent = res.Data;
    refreshCards();
    updateScanPanel();

    /* parallax starfield follows the camera with a spring (Motion) */
    if (animate) {
      var px = -((cam.x / WORLD) * 60), py = -((cam.y / WORLD) * 60);
      animate($("starsFar"), { x: px * 0.4, y: py * 0.4 }, { type: "spring", stiffness: 60, damping: 20 });
      animate($("starsNear"), { x: px, y: py }, { type: "spring", stiffness: 60, damping: 20 });
    }
  }

  /* ---------- render ---------- */
  function draw() {
    var W = canvas.width, H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    var ox = W / 2 - cam.x, oy = H / 2 - cam.y;
    function sx(x) { return x + ox; }
    function sy(y) { return y + oy; }

    /* star */
    var g = ctx.createRadialGradient(sx(STAR.x), sy(STAR.y), 10, sx(STAR.x), sy(STAR.y), STAR.r * 3.2);
    g.addColorStop(0, "rgba(255,214,120,.9)"); g.addColorStop(.25, "rgba(255,160,60,.35)"); g.addColorStop(1, "rgba(255,140,40,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx(STAR.x), sy(STAR.y), STAR.r * 3.2, 0, 7); ctx.fill();
    var sg = ctx.createRadialGradient(sx(STAR.x) - 30, sy(STAR.y) - 30, 5, sx(STAR.x), sy(STAR.y), STAR.r);
    sg.addColorStop(0, "#fff7d6"); sg.addColorStop(.6, "#ffb347"); sg.addColorStop(1, "#e25822");
    ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sx(STAR.x), sy(STAR.y), STAR.r, 0, 7); ctx.fill();

    /* radiation zones */
    RAD_ZONES.forEach(function (z) {
      var pulse = 0.10 + 0.05 * Math.sin(performance.now() / 500 + z.x);
      ctx.fillStyle = "rgba(168,85,247," + pulse + ")";
      ctx.beginPath(); ctx.arc(sx(z.x), sy(z.y), z.r, 0, 7); ctx.fill();
      ctx.strokeStyle = "rgba(192,132,252,.5)"; ctx.setLineDash([8, 8]);
      ctx.beginPath(); ctx.arc(sx(z.x), sy(z.y), z.r, 0, 7); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = "rgba(233,213,255,.85)"; ctx.font = "12px sans-serif"; ctx.textAlign = "center";
      ctx.fillText("☢ RADIATION", sx(z.x), sy(z.y) - z.r - 8);
    });

    /* asteroid belt hint ring */
    ctx.strokeStyle = "rgba(148,163,184,.18)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(sx(STAR.x), sy(STAR.y), 1630, 0, 7); ctx.stroke();

    /* asteroids */
    ASTEROIDS.forEach(function (a) {
      ctx.save(); ctx.translate(sx(a.x), sy(a.y)); ctx.rotate(a.rot);
      ctx.fillStyle = "#6b7280"; ctx.strokeStyle = "#9ca3af"; ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (var i = 0; i < a.verts; i++) {
        var an = (i / a.verts) * Math.PI * 2, rr = a.r * (0.75 + 0.25 * Math.sin(i * 2.7 + a.x));
        if (i === 0) ctx.moveTo(Math.cos(an) * rr, Math.sin(an) * rr); else ctx.lineTo(Math.cos(an) * rr, Math.sin(an) * rr);
      }
      ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
    });

    /* planets */
    PLANETS.forEach(function (p) {
      var X = sx(p.x), Y = sy(p.y);
      if (p.ring) {
        ctx.save(); ctx.translate(X, Y); ctx.rotate(-0.4);
        ctx.strokeStyle = "rgba(226,232,240,.45)"; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.ellipse(0, 0, p.r * 1.7, p.r * 0.45, 0, 0, 7); ctx.stroke(); ctx.restore();
      }
      var pg = ctx.createRadialGradient(X - p.r * .35, Y - p.r * .35, 2, X, Y, p.r);
      pg.addColorStop(0, "#ffffff"); pg.addColorStop(.18, p.color); pg.addColorStop(1, "#0a0f22");
      ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(X, Y, p.r, 0, 7); ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,.25)"; ctx.beginPath(); ctx.arc(X, Y, p.r, 0, 7); ctx.stroke();
      if (p.scanned) {
        ctx.strokeStyle = "rgba(94,234,212,.9)"; ctx.setLineDash([6, 6]); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(X, Y, p.r + 12, 0, 7); ctx.stroke(); ctx.setLineDash([]);
      }
      ctx.fillStyle = "#fff"; ctx.font = "bold 13px sans-serif"; ctx.textAlign = "center";
      ctx.fillText(p.name, X, Y - p.r - 10);
      ctx.fillStyle = "rgba(223,233,255,.75)"; ctx.font = "11px sans-serif";
      ctx.fillText(p.scanned ? p.res + " · " + (3 - p.harvests) + " harvests left" : "unscanned — fly close + press E", X, Y + p.r + 18);
      if (targetPlanet === p) {
        ctx.strokeStyle = "rgba(94,234,212,.8)"; ctx.setLineDash([4, 6]); ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(sx(disp.x), sy(disp.y)); ctx.lineTo(X, Y); ctx.stroke(); ctx.setLineDash([]);
      }
    });

    /* ship (drawn at Motion-spring display position) */
    var X = sx(disp.x), Y = sy(disp.y);
    ctx.save(); ctx.translate(X, Y); ctx.rotate(ship.angle + Math.PI / 2);
    if (ship.thrust) {
      var fl = 14 + Math.random() * 12;
      ctx.fillStyle = "rgba(251,191,36,.9)";
      ctx.beginPath(); ctx.moveTo(-6, 12); ctx.lineTo(0, 12 + fl); ctx.lineTo(6, 12); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = invuln > 0 && Math.floor(performance.now() / 120) % 2 ? "rgba(226,232,240,.4)" : "#e2e8f0";
    ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(11, 12); ctx.lineTo(0, 6); ctx.lineTo(-11, 12); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#0ea5e9"; ctx.beginPath(); ctx.arc(0, -2, 4, 0, 7); ctx.fill();
    ctx.restore();
    if (nearPlanet) {
      ctx.strokeStyle = "rgba(94,234,212,.6)"; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(X, Y, 30 + 4 * Math.sin(performance.now() / 200), 0, 7); ctx.stroke();
    }

    drawMinimap();
  }

  function drawMinimap() {
    var S = 190, k = S / WORLD;
    mctx.clearRect(0, 0, S, S);
    mctx.fillStyle = "#04060f"; mctx.fillRect(0, 0, S, S);
    mctx.fillStyle = "#fbbf24"; mctx.beginPath(); mctx.arc(STAR.x * k, STAR.y * k, 5, 0, 7); mctx.fill();
    mctx.strokeStyle = "rgba(148,163,184,.4)";
    mctx.beginPath(); mctx.arc(STAR.x * k, STAR.y * k, 1630 * k, 0, 7); mctx.stroke();
    RAD_ZONES.forEach(function (z) {
      mctx.fillStyle = "rgba(168,85,247,.35)";
      mctx.beginPath(); mctx.arc(z.x * k, z.y * k, z.r * k, 0, 7); mctx.fill();
    });
    PLANETS.forEach(function (p) {
      mctx.fillStyle = p.color;
      mctx.beginPath(); mctx.arc(p.x * k, p.y * k, Math.max(3, p.r * k), 0, 7); mctx.fill();
      if (p.scanned) { mctx.strokeStyle = "#5eead4"; mctx.beginPath(); mctx.arc(p.x * k, p.y * k, 6, 0, 7); mctx.stroke(); }
    });
    mctx.fillStyle = "#fff";
    mctx.beginPath(); mctx.arc(ship.x * k, ship.y * k, 3.5, 0, 7); mctx.fill();
    mctx.strokeStyle = "rgba(255,255,255,.35)";
    mctx.strokeRect((cam.x - canvas.width / 2) * k, (cam.y - canvas.height / 2) * k, canvas.width * k, canvas.height * k);
  }

  /* ---------- main loop ---------- */
  var last = performance.now();
  function loop(now) {
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    ship.thrust = !!(keys["w"] || keys["s"] || keys["a"] || keys["d"] ||
      keys["arrowup"] || keys["arrowdown"] || keys["arrowleft"] || keys["arrowright"]);
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  /* ---------- screenshot seed states (?shot=menu|flight|scan|log) ---------- */
  function applyShotMode() {
    var q = new URLSearchParams(location.search).get("shot");
    if (!q) { showScreen("menuScreen"); return; }
    if (q === "menu") { showScreen("menuScreen"); return; }
    resetGame(); phase = "playing"; hideScreens();
    if (q === "flight") {
      ship.x = 1500; ship.y = 1500; ship.vx = 160; ship.vy = 60; ship.angle = 0.4;
      disp.x = ship.x; disp.y = ship.y; cam.x = ship.x; cam.y = ship.y; camTarget.x = ship.x; camTarget.y = ship.y;
      targetPlanet = PLANETS[1];
      log("Launch! <b>SS Kestrel</b> cleared the dock. Survey the Kestrel system.");
      log("Target locked: <b>Thalassa</b> — Deep ocean world.");
    } else if (q === "scan") {
      var p = PLANETS[1];
      ship.x = p.x - 120; ship.y = p.y + 60; ship.vx = 0; ship.vy = 0;
      disp.x = ship.x; disp.y = ship.y; cam.x = ship.x; cam.y = ship.y; camTarget.x = ship.x; camTarget.y = ship.y;
      p.scanned = true; scannedCount = 1; score = 175;
      res.Data = 16; harvestedTotal = 16;
      PLANETS[0].scanned = true; scannedCount = 2; score = 325;
      log("Launch! <b>SS Kestrel</b> cleared the dock. Survey the Kestrel system.");
      log("Scan complete: <b>Virelia</b> — rich in <b>Ore</b> (6/harvest).");
      log("Harvested <b>+8 Data</b> from Thalassa.");
      log("Scan complete: <b>Thalassa</b> — rich in <b>Data</b> (8/harvest).");
      targetPlanet = p;
      updateScanPanel();
    } else if (q === "log") {
      ship.x = 2100; ship.y = 1900; ship.vx = 90; ship.vy = -40;
      disp.x = ship.x; disp.y = ship.y; cam.x = ship.x; cam.y = ship.y; camTarget.x = ship.x; camTarget.y = ship.y;
      PLANETS[0].scanned = true; PLANETS[1].scanned = true; PLANETS[4].scanned = true;
      scannedCount = 3; score = 850; res.Ore = 18; res.Crystal = 5; res.Data = 22; harvestedTotal = 45;
      log("Launch! <b>SS Kestrel</b> cleared the dock. Survey the Kestrel system.");
      log("Scan complete: <b>Virelia</b> — rich in <b>Ore</b> (6/harvest).");
      log("Harvested <b>+6 Ore</b> from Virelia.");
      log("Hull hit! Asteroid strike — <b>-9 hull</b>.");
      log("Scan complete: <b>Thalassa</b> — rich in <b>Data</b> (8/harvest).");
      log("Harvested <b>+8 Data</b> from Thalassa.");
      log("Scan complete: <b>Nyx</b> — rich in <b>Data</b> (6/harvest).");
      log("Radiation storm — hull draining!");
    }
  }

  /* Menu items stay fully visible from the first paint; Motion springs
     handle hover feedback instead of an entrance stagger. */

  applyShotMode();
  requestAnimationFrame(loop);

  /* test/automation hooks */
  window.__game = {
    state: function () {
      return { phase: phase, score: score, fuel: fuel, hull: hull, res: res,
        scanned: scannedCount, harvested: harvestedTotal, ship: { x: ship.x, y: ship.y },
        near: nearPlanet ? nearPlanet.name : null, motionLoaded: !!M };
    },
    start: startGame, scan: tryScan, harvest: tryHarvest,
    setShip: function (x, y) { ship.x = x; ship.y = y; ship.vx = 0; ship.vy = 0; disp.x = x; disp.y = y; cam.x = x; cam.y = y; camTarget.x = x; camTarget.y = y; },
    damage: function (n) { hull -= n; },
    keys: keys
  };
})();
