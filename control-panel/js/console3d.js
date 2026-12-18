/* لوحة تحكم الـ Ultrasound ثلاثية الأبعاد (المجموعة 12)
   تُحمَّل عند اختيار "لوحة التحكم" وتُزال عند اختيار جزء آخر.
   مكتبة Three.js تُحمَّل عبر importmap في index.html (من CDN).
   للعمل بدون إنترنت: ضع three.module.js و OrbitControls.js في js/lib وغيّر مسارات importmap. */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createUltrasoundConsole, makeStudioEnv, keyGeometry } from './usconsole-model.js';

let app = null;
export function mount(container) { if (!app) app = build(container); }
export function unmount() { if (app) { app.destroy(); app = null; } }

/* Button explanations shown on the screen */
const C_MODE = "Imaging Modes", C_IMG = "Image Control", C_MEAS = "Measurements",
      C_SAVE = "Save & Storage", C_SYS = "System Control", C_KNOB = "Rotary Knobs";
const INFO = {
  "2D": [C_MODE, "B-mode: displays a 2D image of the tissues. This is the basic mode used in scanning."],
  "M MODE": [C_MODE, "Displays tissue motion over time; useful for studying heart and valve movement."],
  "COLOR": [C_MODE, "Color Doppler: shows the direction and speed of blood flow in color over the image."],
  "PW": [C_MODE, "Pulsed Wave Doppler: measures blood velocity at a specific point and depth."],
  "CW": [C_MODE, "Continuous Wave Doppler: measures high blood velocities along the entire line."],
  "D MODE": [C_MODE, "Doppler mode: displays blood flow information."],
  "3D": [C_MODE, "Displays 3D images on systems that support it."],
  "DUAL": [C_MODE, "Shows two image windows side by side for comparison."],
  "GAIN": [C_IMG, "Controls overall image brightness by amplifying the received signal."],
  "FOCUS": [C_IMG, "Sets the focal zone to improve image clarity at the desired depth."],
  "FREQ": [C_IMG, "Changes the operating frequency: higher frequency gives better resolution but less penetration."],
  "DEPTH": [C_IMG, "Adjusts the depth of the displayed image."],
  "ZOOM": [C_IMG, "Magnifies a selected region of the image."],
  "FREEZE": [C_IMG, "Freezes the live image so it can be examined or measured."],
  "MEASURE": [C_MEAS, "Opens the measurement tools."],
  "CURSOR": [C_MEAS, "Shows the selection cursor on the image."],
  "CALIPER": [C_MEAS, "Measures the distance between two points on the image."],
  "AUTO": [C_MEAS, "Performs the automatic measurements supported by the system."],
  "BODY MARK": [C_MEAS, "Adds a symbol showing the body and probe position during the exam."],
  "COMMENT": [C_MEAS, "Adds a text annotation to the image."],
  "REPORT": [C_MEAS, "Opens the exam report."],
  "CLEAR": [C_MEAS, "Clears the selected measurements or annotations."],
  "SAVE": [C_SAVE, "Saves the current ultrasound image."],
  "PRINT": [C_SAVE, "Sends the selected image to print."],
  "STORE": [C_SAVE, "Stores settings or exam data."],
  "REVIEW": [C_SAVE, "Reviews previously saved images and exams."],
  "PATIENT": [C_SYS, "Opens the patient data screen."],
  "PROBE": [C_SYS, "Selects the type of transducer (probe) in use."],
  "EXIT": [C_SYS, "Closes the current menu."],
  "SELECT": [C_SYS, "Selects an item or confirms the operation."],
  "POWER": [C_SYS, "Power button in this educational model."],
  "GAIN KNOB": [C_KNOB, "Increases or decreases image brightness when rotated."],
  "FOCUS KNOB": [C_KNOB, "Changes the position of the focal point."],
  "FREQUENCY KNOB": [C_KNOB, "Changes the ultrasound frequency."],
  "DEPTH / ZOOM": [C_KNOB, "Controls image depth and magnification."],
  "TRACKBALL": ["Pointing Device", "Moves the cursor on screen, selects items, and places measurement markers."],
  "TGC": ["TGC Sliders", "Time Gain Compensation: compensates for weaker signals from deeper tissue by adjusting brightness at different depths."]
};
const MODES = ["2D", "M MODE", "COLOR", "PW", "CW", "D MODE", "3D", "DUAL"];

function build(container) {
  /* ---------- الشاشة (بطاقة منفصلة تحت منطقة العرض) ---------- */
  const screen = document.createElement("section");
  screen.className = "us-screen";
  screen.innerHTML =
    '<div class="us-status"><span class="us-mode">MODE: 2D</span><span class="us-live">LIVE</span></div>' +
    '<div class="us-body"><div class="us-cat"></div><div class="us-name"></div>' +
    '<div class="us-ar"></div><div class="us-en"></div><div class="us-extra"></div></div>';
  container.after(screen);
  const sMode = screen.querySelector(".us-mode"), sLive = screen.querySelector(".us-live");
  const sCat = screen.querySelector(".us-cat"), sName = screen.querySelector(".us-name");
  const sAr = screen.querySelector(".us-ar"), sEn = screen.querySelector(".us-en");
  const sExtra = screen.querySelector(".us-extra");
  const sState = { mode: "2D", frozen: false };

  function idle() {
    sCat.textContent = ""; sName.textContent = "";
    sAr.textContent = "Press any button, knob, or slider on the control panel to learn its function.";
    sEn.textContent = ""; sExtra.textContent = "";
  }
  function refreshStatus() {
    sMode.textContent = "MODE: " + sState.mode;
    sLive.textContent = sState.frozen ? "FROZEN" : "LIVE";
    sLive.classList.toggle("frozen", sState.frozen);
  }
  function show(item, extra) {
    const key = item.name.startsWith("TGC") ? "TGC" : item.name;
    const info = INFO[key];
    sCat.textContent = info ? info[0] : "";
    sName.textContent = item.name;
    sAr.textContent = info ? info[1] : item.description;
    sEn.textContent = info ? "" : "";
    sExtra.textContent = extra || "";
  }
  idle(); refreshStatus();

  container.classList.add("has-3d");

  /* ---------- المشهد والكاميرا ---------- */
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x030507);

  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
  camera.position.set(8, 8.5, 14);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  container.appendChild(renderer.domElement);

  let ready = false, current = null, tween = null;   /* current = اسم العرض الحالي (all/screen/panel) أو null بعد تحريك المستخدم للكاميرا */
  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    if (ready && current) goView(current, true);   /* إعادة الضبط عند تدوير الهاتف أو التكبير */
  }
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  resize();

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.minDistance = 3;
  controls.maxDistance = 45;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.target.set(0, 1.7, -0.6);

  /* ---------- أوضاع العرض (الكل / الشاشة / اللوحة) مع ضبط المسافة حسب شكل النافذة ---------- */
  const FOV = 40 * Math.PI / 180;
  const VIEWS = {
    all:    { t: [0, 0.6, -0.4],  dir: [0.45, 0.5, 1], w: 15.2, h: 13.8 },
    screen: { t: [0, 3.95, -3.4], dir: [0, 0.22, 1],   w: 8.4,  h: 5.9 },
    panel:  { t: [0, 0, 0.5],     dir: [0, 1.25, 1],   w: 12.2, h: 8.4 }
  };
  function fitDist(w, h) {
    const a = camera.aspect || 1, k = Math.tan(FOV / 2);
    return Math.max((h / 2) / k, (w / 2) / (k * a)) * 1.08;
  }
  const viewBtns = {};
  function setActive(name) { Object.keys(viewBtns).forEach((k) => viewBtns[k].classList.toggle("on", k === name)); }
  function goView(name, instant) {
    const v = VIEWS[name]; if (!v) return;
    const d = fitDist(v.w, v.h);
    const dir = new THREE.Vector3(v.dir[0], v.dir[1], v.dir[2]).normalize();
    const toT = new THREE.Vector3(v.t[0], v.t[1], v.t[2]);
    const toP = toT.clone().addScaledVector(dir, d);
    current = name; setActive(name);
    if (instant) { tween = null; camera.position.copy(toP); controls.target.copy(toT); }
    else tween = { fromP: camera.position.clone(), fromT: controls.target.clone(), toP, toT, t: 0, t0: performance.now() };
  }
  function markUser() { tween = null; current = null; setActive(null); }   /* المستخدم حرّك الكاميرا بنفسه */

  /* ---------- الإضاءة ---------- */
  scene.add(new THREE.AmbientLight(0xffffff, 1.5));
  const mainLight = new THREE.DirectionalLight(0xffffff, 3);
  mainLight.position.set(5, 10, 7);
  mainLight.castShadow = true;
  const coarse = !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
  mainLight.shadow.mapSize.set(coarse ? 1024 : 2048, coarse ? 1024 : 2048);
  mainLight.shadow.camera.left = -12; mainLight.shadow.camera.right = 12;
  mainLight.shadow.camera.top = 12; mainLight.shadow.camera.bottom = -12;
  mainLight.shadow.camera.far = 45;
  scene.add(mainLight);
  const blueLight = new THREE.PointLight(0x159bc8, 25, 15);
  blueLight.position.set(-5, 4, -3);
  scene.add(blueLight);

  /* ---------- الخامات ---------- */
  const buttonMat = new THREE.MeshStandardMaterial({ color: 0xf4f6f7, roughness: 0.3, metalness: 0.18 });
  const blueMat = new THREE.MeshStandardMaterial({ color: 0x168dbb, roughness: 0.3, metalness: 0.25 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x34434d, roughness: 0.35, metalness: 0.5 });

  const group = new THREE.Group();
  scene.add(group);

  function box(parent, w, h, d, x, y, z, material) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  /* Console body, tilted monitor, knob row, trackball, TGC sliders and probe holders come from the shared design
     (usconsole-model.js). This call builds a brand-new, independent instance of that design. */
  const cons = createUltrasoundConsole();
  group.add(cons.root);
  const envTex = makeStudioEnv(renderer);
  cons.setEnvMap(envTex);

  /* ---------- النصوص ---------- */
  function makeText(text, x, y, z, size = 0.15) {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    canvas.width = 512; canvas.height = 128;
    ctx.font = "bold 58px Arial";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillStyle = "#344b5a";
    ctx.fillText(text, 256, 64);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(size * 3.5, size * 0.8),
      new THREE.MeshBasicMaterial({ map: texture, transparent: true, side: THREE.DoubleSide })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  }
  makeText("IMAGING MODES", -3.55, 0.222, -2.5);
  makeText("IMAGE CONTROL", -0.5, 0.222, -2.12);
  makeText("MEASUREMENTS", 3.55, 0.222, -2.5);
  makeText("TGC CONTROL", 3.65, 0.222, 1.05);
  makeText("MAIN CONTROL", 0, 0.222, 1.2);
  makeText("SAVE & STORAGE", 0, 0.222, -0.02);

  /* ---------- شاشة الجهاز ثلاثية الأبعاد: تعرض الأزرار المضغوطة ---------- */
  const monitor = (function () {
    const W = 1024, H = 640;
    const cv = document.createElement("canvas");
    cv.width = W; cv.height = H;
    const g = cv.getContext("2d");
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;

    /* Frame, housing and hinge are part of the shared console model; only the live screen texture is put on its face. */
    const mon = cons.monitor.group;
    const face = cons.monitor.face;
    face.material.dispose();
    face.material = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });

    /* حالة الشاشة */
    const P = { on: true, gain: 55, depth: 8, freq: 3.5, focus: 4, zoom: 1,
      tgc: [50, 50, 50, 50, 50, 50], caliper: false, cursor: false, cx: 0.55, cy: 0.5 };
    const log = [];
    let flash = null, frame = 0, lastDraw = 0, seed = 1;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const pad = (n) => String(n).padStart(2, "0");
    const FREQS = [2.0, 3.5, 5.0, 7.5, 10.0];
    const FLASH = { SAVE: "IMAGE SAVED", PRINT: "PRINTING...", STORE: "STORED", REVIEW: "REVIEW MODE",
      REPORT: "REPORT", PATIENT: "PATIENT INFO", PROBE: "PROBE SELECT", "BODY MARK": "BODY MARK",
      COMMENT: "COMMENT", MEASURE: "MEASURE", AUTO: "AUTO MEASURE", SELECT: "SELECTED", EXIT: "MENU CLOSED" };

    function step(name) {
      switch (name) {
        case "GAIN": case "GAIN KNOB":
          P.gain = P.gain >= 100 ? 10 : P.gain + 10; return "GAIN = " + P.gain + "%";
        case "FOCUS": case "FOCUS KNOB":
          P.focus = P.focus >= 8 ? 1 : P.focus + 1; return "FOCUS = " + P.focus + " cm";
        case "FREQ": case "FREQUENCY KNOB":
          P.freq = FREQS[(FREQS.indexOf(P.freq) + 1) % FREQS.length]; return "FREQ = " + P.freq.toFixed(1) + " MHz";
        case "DEPTH": case "DEPTH / ZOOM":
          P.depth = P.depth >= 16 ? 4 : P.depth + 2; return "DEPTH = " + P.depth + " cm";
        case "ZOOM":
          P.zoom = P.zoom === 1 ? 1.8 : 1; return "ZOOM x" + P.zoom.toFixed(1);
      }
      return "";
    }

    function onPress(item, extra) {
      const now = new Date();
      const stamp = pad(now.getHours()) + ":" + pad(now.getMinutes()) + ":" + pad(now.getSeconds());
      if (item.name === "POWER") {
        P.on = !P.on;
        if (P.on) log.length = 0;
        log.unshift({ name: "POWER", detail: P.on ? "ON" : "OFF", t: stamp });
        return P.on ? "Screen turned on" : "Screen in standby mode";
      }
      if (!P.on) return "Screen is off, press POWER to turn it on";

      let out = extra;
      const s = step(item.name);
      if (s) out = s;
      if (item.name.startsWith("TGC")) {
        const i = Number(item.name.slice(4)) - 1;
        const pct = item.pct == null ? 50 : item.pct;
        P.tgc[i] = pct; out = item.name + " = " + pct + "%";
      }
      if (item.name === "TRACKBALL") {
        P.cx = clamp(P.cx + (Math.random() - 0.5) * 0.3, 0.2, 0.8);
        P.cy = clamp(P.cy + (Math.random() - 0.5) * 0.3, 0.25, 0.8);
        P.cursor = true; out = "Cursor moved on the image";
      }
      if (item.name === "CURSOR") { P.cursor = !P.cursor; out = P.cursor ? "Cursor visible" : "Cursor hidden"; }
      if (item.name === "CALIPER") { P.caliper = !P.caliper; if (P.caliper) P.cursor = true; out = P.caliper ? "Distance measurement: move the trackball" : "Measurement stopped"; }
      if (item.name === "CLEAR") { P.caliper = false; P.cursor = false; out = "Measurements cleared"; }
      if (MODES.includes(item.name)) out = "MODE: " + item.name;
      if (item.name === "FREEZE") out = sState.frozen ? "FROZEN" : "LIVE";

      log.unshift({ name: item.name, detail: out || "", t: stamp });
      if (log.length > 6) log.pop();
      const ft = FLASH[item.name] || (item.name === "FREEZE" && sState.frozen ? "FROZEN" : null);
      if (ft) flash = { text: ft, until: performance.now() + 1800 };
      return out;
    }

    /* ---------- الرسم ---------- */
    const SANS = "'Segoe UI', Tahoma, Arial, sans-serif";
    const mono = (px) => "bold " + px + "px ui-monospace, Consolas, monospace";
    const IX = 16, IY = 58, IW = 660, IH = 430;
    const ACC = "#2fb8c4", GRN = "#3ddc97", AMB = "#e0a64a";

    function wrap(text, maxW) {
      const words = String(text).split(" "), lines = [];
      let cur = "";
      words.forEach((w) => {
        const t = cur ? cur + " " + w : w;
        if (g.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t;
      });
      if (cur) lines.push(cur);
      return lines;
    }

    function sector(ax, ay, R, half, n) {
      g.save();
      g.beginPath();
      g.moveTo(ax, ay);
      g.arc(ax, ay, R, Math.PI / 2 - half, Math.PI / 2 + half);
      g.closePath();
      g.clip();
      g.fillStyle = "#04080b";
      g.fillRect(ax - R, ay, R * 2, R + 2);

      seed = frame * 977 + 13;
      const gf = 0.35 + P.gain / 100 * 1.1;
      const sz = Math.max(1.2, 3.4 - P.freq / 4);
      for (let i = 0; i < n; i++) {
        const r = 20 + rnd() * (R - 20), th = Math.PI / 2 + (rnd() * 2 - 1) * half;
        const bi = Math.min(5, Math.floor(r / R * 6));
        const att = 1 - (r / R) * (0.25 + P.freq / 22);
        const v = clamp((20 + rnd() * 120) * gf * (0.5 + P.tgc[bi] / 100) * att, 0, 255) | 0;
        g.fillStyle = "rgb(" + v + "," + v + "," + v + ")";
        g.fillRect(ax + Math.cos(th) * r, ay + Math.sin(th) * r, sz, sz);
      }

      /* تراكيب تشريحية بسيطة (كيس + وعاء + حجاب) */
      const y1 = ay + 4 / P.depth * R, y2 = ay + 6.5 / P.depth * R;
      if (4 / P.depth < 1) {
        const rc = R * 0.07 * P.zoom;
        const gr = g.createRadialGradient(ax + R * 0.12, y1, 1, ax + R * 0.12, y1, rc);
        gr.addColorStop(0, "#000"); gr.addColorStop(0.85, "#020405"); gr.addColorStop(1, "rgba(220,220,220,.55)");
        g.fillStyle = gr;
        g.beginPath(); g.arc(ax + R * 0.12, y1, rc, 0, 7); g.fill();
      }
      if (6.5 / P.depth < 1) {
        g.fillStyle = "#010203";
        g.beginPath(); g.ellipse(ax - R * 0.2, y2, R * 0.09 * P.zoom, R * 0.035 * P.zoom, 0.3, 0, 7); g.fill();
        if (sState.mode === "COLOR" || sState.mode === "DUAL") {
          g.globalAlpha = 0.8;
          const c1 = g.createRadialGradient(ax - R * 0.23, y2, 1, ax - R * 0.23, y2, R * 0.08);
          c1.addColorStop(0, "#ff4030"); c1.addColorStop(1, "rgba(255,64,48,0)");
          const c2 = g.createRadialGradient(ax - R * 0.16, y2 + 2, 1, ax - R * 0.16, y2 + 2, R * 0.07);
          c2.addColorStop(0, "#2a6bff"); c2.addColorStop(1, "rgba(42,107,255,0)");
          g.fillStyle = c1; g.fillRect(ax - R * 0.35, y2 - R * 0.1, R * 0.4, R * 0.2);
          g.fillStyle = c2; g.fillRect(ax - R * 0.35, y2 - R * 0.1, R * 0.4, R * 0.2);
          g.globalAlpha = 1;
        }
      }
      if (9 / P.depth < 1) {
        g.strokeStyle = "rgba(230,230,230," + clamp(0.2 + gf * 0.3, 0, 0.8) + ")";
        g.lineWidth = 3;
        g.beginPath(); g.arc(ax, ay, 9 / P.depth * R, Math.PI / 2 - half, Math.PI / 2 + half); g.stroke();
      }
      if (sState.mode === "COLOR" && 4 / P.depth < 1) {
        g.globalAlpha = 0.55;
        g.fillStyle = "#ff4030"; g.fillRect(ax + R * 0.08, y1 - 6, 10, 12);
        g.fillStyle = "#2a6bff"; g.fillRect(ax + R * 0.16, y1 - 6, 10, 12);
        g.globalAlpha = 1;
      }
      if (sState.mode === "3D") {
        g.strokeStyle = "rgba(47,184,196,.28)"; g.lineWidth = 1;
        for (let k = 1; k <= 6; k++) { g.beginPath(); g.arc(ax, ay, R * k / 6, Math.PI / 2 - half, Math.PI / 2 + half); g.stroke(); }
        for (let k = -3; k <= 3; k++) { g.beginPath(); g.moveTo(ax, ay); g.lineTo(ax + Math.cos(Math.PI / 2 + half * k / 3) * R, ay + Math.sin(Math.PI / 2 + half * k / 3) * R); g.stroke(); }
      }
      g.restore();
      g.strokeStyle = "rgba(47,184,196,.35)"; g.lineWidth = 1;
      g.beginPath(); g.moveTo(ax, ay); g.arc(ax, ay, R, Math.PI / 2 - half, Math.PI / 2 + half); g.closePath(); g.stroke();
    }

    function trace(y0, h, kind) {
      g.fillStyle = "#020608"; g.fillRect(IX, y0, IW, h);
      g.strokeStyle = "rgba(47,184,196,.4)"; g.strokeRect(IX, y0, IW, h);
      const base = y0 + (kind === "doppler" ? h * 0.55 : h * 0.5), ph = frame * 0.18;
      g.fillStyle = "#cfe9ee";
      if (kind === "doppler") {
        g.strokeStyle = "rgba(47,184,196,.5)";
        g.beginPath(); g.moveTo(IX, base); g.lineTo(IX + IW, base); g.stroke();
        for (let x = 0; x < IW; x += 3) {
          const s = Math.max(0, Math.sin((x * 0.045) - ph)), env = Math.pow(s, 2.2) * h * 0.4 + 4;
          const top = base - env;
          g.globalAlpha = 0.9; g.fillRect(IX + x, top, 2, 2);
          g.globalAlpha = 0.25; g.fillRect(IX + x, top, 2, env);
        }
        g.globalAlpha = 1;
      } else {
        for (let L = 0; L < 3; L++) {
          g.strokeStyle = "rgba(220,230,235," + (0.9 - L * 0.25) + ")"; g.lineWidth = 2;
          g.beginPath();
          for (let x = 0; x <= IW; x += 4) {
            const y = base + (L - 1) * h * 0.25 + Math.sin(x * 0.05 - ph + L) * h * 0.1;
            if (x === 0) g.moveTo(IX + x, y); else g.lineTo(IX + x, y);
          }
          g.stroke();
        }
      }
      g.fillStyle = ACC; g.font = mono(13); g.textAlign = "left"; g.direction = "ltr";
      g.fillText(kind === "doppler" ? sState.mode + "  VELOCITY" : "M-MODE", IX + 8, y0 + 16);
    }

    function draw() {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = 1; g.lineWidth = 1;
      g.direction = "ltr"; g.textAlign = "left"; g.textBaseline = "alphabetic";
      g.fillStyle = "#02070a"; g.fillRect(0, 0, W, H);

      if (!P.on) {
        g.textAlign = "center";
        g.fillStyle = "#1c2c36"; g.font = mono(54); g.fillText("STANDBY", W / 2, H / 2);
        g.fillStyle = "#45606e"; g.font = "26px " + SANS;
        g.fillText("Press the POWER button to turn on the screen", W / 2, H / 2 + 50);
        return;
      }

      /* الشريط العلوي */
      g.fillStyle = "#0b1a22"; g.fillRect(0, 0, W, 46);
      g.fillStyle = ACC; g.font = mono(22); g.fillText("MODE: " + sState.mode, 18, 31);
      g.fillStyle = "#93a4b5"; g.font = mono(18); g.textAlign = "center"; g.fillText("PROBE C5-2   " + P.freq.toFixed(1) + " MHz", W / 2, 30);
      g.textAlign = "right"; g.fillStyle = sState.frozen ? AMB : GRN; g.font = mono(22);
      g.fillText(sState.frozen ? "FROZEN" : "LIVE", W - 18, 31);

      /* منطقة الصورة */
      g.fillStyle = "#010304"; g.fillRect(IX, IY, IW, IH);
      const strip = (sState.mode === "PW" || sState.mode === "CW" || sState.mode === "D MODE") ? "doppler" : sState.mode === "M MODE" ? "m" : null;
      const stripH = strip ? 130 : 0;
      const R = IH - 40 - stripH;
      let ax = IX + IW / 2, ay = IY + 16, ar = R;
      if (sState.mode === "DUAL") {
        sector(IX + IW * 0.25, ay, R * 0.62, 0.62, 380);
        sector(IX + IW * 0.75, ay, R * 0.62, 0.62, 380);
        ar = R * 0.62;
      } else {
        sector(ax, ay, R, 0.7, 900);
      }
      if (strip) trace(IY + IH - stripH + 4, stripH - 8, strip);

      /* مسطرة العمق */
      g.font = mono(13); g.textAlign = "right"; g.fillStyle = "#6f8896";
      const rx = IX + IW - 8;
      for (let d = 0; d <= P.depth; d += 2) {
        const y = ay + d / P.depth * R;
        g.fillRect(rx, y, 6, 1); g.fillText(d, rx - 4, y + 4);
      }
      g.fillStyle = AMB; g.beginPath();
      const fy = ay + P.focus / P.depth * R;
      if (P.focus <= P.depth) { g.moveTo(IX + 6, fy); g.lineTo(IX + 18, fy - 6); g.lineTo(IX + 18, fy + 6); g.fill(); }

      /* مؤشر وقياس */
      const cx = IX + IW * P.cx, cy = IY + IH * P.cy;
      if (P.caliper) {
        const px = IX + IW * 0.42, py = IY + IH * 0.4;
        g.strokeStyle = "#ffd54a"; g.setLineDash([5, 4]); g.beginPath(); g.moveTo(px, py); g.lineTo(cx, cy); g.stroke(); g.setLineDash([]);
        g.fillStyle = "#ffd54a"; g.fillRect(px - 3, py - 3, 6, 6);
        const cm = Math.hypot(cx - px, cy - py) / R * P.depth;
        g.font = mono(16); g.textAlign = "left"; g.fillText("D = " + cm.toFixed(2) + " cm", Math.min(cx, px) + 10, Math.min(cy, py) - 8);
      }
      if (P.cursor) {
        g.strokeStyle = "#ffd54a"; g.lineWidth = 1.5;
        g.beginPath(); g.moveTo(cx - 10, cy); g.lineTo(cx + 10, cy); g.moveTo(cx, cy - 10); g.lineTo(cx, cy + 10); g.stroke();
      }
      if (P.zoom > 1) { g.fillStyle = ACC; g.font = mono(15); g.textAlign = "left"; g.fillText("ZOOM x" + P.zoom.toFixed(1), IX + 30, IY + 22); }
      if (flash && performance.now() < flash.until) {
        g.font = mono(24); g.textAlign = "center";
        const tw = g.measureText(flash.text).width + 40;
        g.fillStyle = "rgba(10,26,34,.92)"; g.fillRect(IX + IW / 2 - tw / 2, IY + 14, tw, 40);
        g.strokeStyle = ACC; g.strokeRect(IX + IW / 2 - tw / 2, IY + 14, tw, 40);
        g.fillStyle = "#fff"; g.fillText(flash.text, IX + IW / 2, IY + 42);
      }
      g.strokeStyle = "#1d3340"; g.lineWidth = 1; g.strokeRect(IX, IY, IW, IH);

      /* سجل الأزرار المضغوطة */
      const LX = 692, LW = 316;
      g.fillStyle = "#07131a"; g.fillRect(LX, IY, LW, IH);
      g.strokeStyle = "#1d3340"; g.strokeRect(LX, IY, LW, IH);
      g.textAlign = "left"; g.fillStyle = ACC; g.font = mono(15); g.fillText("KEYS PRESSED", LX + 12, IY + 24);
      if (!log.length) {
        g.textAlign = "center"; g.fillStyle = "#6f8896"; g.font = "18px " + SANS;
        g.fillText("No keys pressed yet", LX + LW / 2, IY + 90);
      }
      log.forEach((e, i) => {
        const y = IY + 52 + i * 34;
        if (i === 0) { g.fillStyle = "rgba(47,184,196,.18)"; g.fillRect(LX + 6, y - 20, LW - 12, 30); }
        g.textAlign = "left"; g.font = mono(i === 0 ? 19 : 16); g.fillStyle = i === 0 ? "#fff" : "#9fb3c0";
        g.fillText(e.name.length > 14 ? e.name.slice(0, 14) : e.name, LX + 14, y);
        g.textAlign = "right"; g.font = mono(13); g.fillStyle = "#6f8896"; g.fillText(e.t, LX + LW - 14, y);
      });

      /* القيم الحالية */
      g.textAlign = "left"; g.fillStyle = ACC; g.font = mono(15); g.fillText("PARAMETERS", LX + 12, IY + 330);
      const rows = [["GAIN", P.gain + "%"], ["FREQ", P.freq.toFixed(1) + " MHz"], ["DEPTH", P.depth + " cm"],
        ["FOCUS", P.focus + " cm"], ["ZOOM", "x" + P.zoom.toFixed(1)]];
      rows.forEach((r, i) => {
        const y = IY + 354 + i * 24;
        g.textAlign = "left"; g.font = mono(15); g.fillStyle = "#93a4b5"; g.fillText(r[0], LX + 14, y);
        g.textAlign = "right"; g.fillStyle = "#e8eef4"; g.fillText(r[1], LX + LW - 14, y);
      });

      /* آخر زر: الاسم والشرح */
      g.fillStyle = "#07131a"; g.fillRect(IX, 500, W - 2 * IX, 128);
      g.strokeStyle = "#1d3340"; g.strokeRect(IX, 500, W - 2 * IX, 128);
      const last = log[0];
      if (!last) {
        g.textAlign = "center"; g.fillStyle = "#93a4b5"; g.font = "24px " + SANS;
        g.fillText("Press any button on the control panel to see it here", W / 2, 572);
      } else {
        const key = last.name.startsWith("TGC") ? "TGC" : last.name;
        const info = INFO[key];
        g.textAlign = "left"; g.fillStyle = "#6f8896"; g.font = mono(14); g.fillText("LAST KEY", 32, 526);
        g.fillStyle = "#fff"; g.font = mono(34); g.fillText(last.name.length > 12 ? last.name.slice(0, 12) : last.name, 32, 575);
        g.fillStyle = GRN; g.font = mono(16); g.fillText(last.detail.length > 26 ? last.detail.slice(0, 26) : last.detail, 32, 608);
        g.textAlign = "left";
        g.fillStyle = ACC; g.font = "18px " + SANS; g.fillText(info ? info[0] : "", 392, 526);
        g.fillStyle = "#e8eef4"; g.font = "21px " + SANS;
        wrap(info ? info[1] : last.name, 600).slice(0, 3).forEach((ln, i) => g.fillText(ln, 392, 558 + i * 28));
      }
    }

    function tick() {
      const now = performance.now();
      if (now - lastDraw < 80) return;
      lastDraw = now;
      if (!sState.frozen) frame++;
      draw();
      tex.needsUpdate = true;
    }
    return { onPress, tick };
  })();

  /* ---------- نظام التفاعل ---------- */
  const interactive = [];
  const raycaster = new THREE.Raycaster();
  const mouse = new THREE.Vector2();

  const tooltip = document.createElement("div");
  tooltip.className = "us-tooltip";
  tooltip.innerHTML = "<strong></strong><span></span>";
  container.appendChild(tooltip);
  const tipTitle = tooltip.querySelector("strong"), tipText = tooltip.querySelector("span");

  /* ---------- الأزرار ---------- */
  function createButton(name, description, x, z, color = null, width = 0.82) {
    const buttonGroup = new THREE.Group();
    buttonGroup.position.set(x, 0.22, z);
    group.add(buttonGroup);

    const material = color === "blue" ? blueMat.clone() : buttonMat.clone();
    const key = new THREE.Mesh(keyGeometry(width, 0.18, 0.62), material);
    key.position.y = 0.12;
    key.castShadow = true; key.receiveShadow = true;
    buttonGroup.add(key);

    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    canvas.width = 512; canvas.height = 128;
    ctx.font = "bold 58px Arial";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillStyle = color === "blue" ? "#ffffff" : "#263b48";
    ctx.fillText(name, 256, 64);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;

    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(width * 0.88, 0.22),
      new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false })
    );
    label.rotation.x = -Math.PI / 2;
    label.position.y = 0.215;
    buttonGroup.add(label);

    interactive.push({ mesh: key, parent: buttonGroup, name, description, isButton: true, originalY: 0.12 });
    return buttonGroup;
  }

  /* ---------- المقابض (rotary knobs: hardware from the shared model, row under the screen) ---------- */
  function createKnob(name, description, slot) {
    const k = cons.knobs[slot];
    interactive.push({ mesh: k.body, parent: k.group, name, description, isKnob: true, indicator: k.indicator });
    return k.group;
  }

  /* ---------- الكرة المتحركة (trackball: hardware from the shared model, left side) ---------- */
  function createTrackball() {
    const trackGroup = cons.trackball.group, ball = cons.trackball.ball;
    interactive.push({
      mesh: ball, parent: trackGroup, name: "TRACKBALL",
      description: "Move the cursor and select items or position measurement markers.",
      isTrackball: true, ball
    });
  }
  createTrackball();

  /* 1) أنماط التصوير - اليسار */
  const leftButtons = [
    ["2D", "B-mode: Displays a two-dimensional ultrasound image."],
    ["M MODE", "Displays tissue motion over time."],
    ["COLOR", "Displays blood flow using color Doppler."],
    ["PW", "Pulsed Wave Doppler: Measures blood flow velocity."],
    ["CW", "Continuous Wave Doppler: Measures high blood flow velocities."],
    ["D MODE", "Doppler mode for blood flow information."],
    ["3D", "Displays three-dimensional ultrasound images on supported systems."],
    ["DUAL", "Displays two image windows for comparison."]
  ];
  leftButtons.forEach((b, i) => {
    createButton(b[0], b[1], -4.05 + (i % 2) * 1.05, -1.95 + Math.floor(i / 2) * 0.85, i === 0 ? "blue" : null, 0.88);
  });

  /* 2) التحكم في الصورة - الوسط */
  const centralButtons = [
    ["GAIN", "Adjusts overall image brightness and signal amplification."],
    ["FOCUS", "Sets the focal zone to improve image sharpness."],
    ["FREQ", "Changes the ultrasound operating frequency."],
    ["DEPTH", "Adjusts the depth of the displayed image."],
    ["ZOOM", "Magnifies a selected area of the image."],
    ["FREEZE", "Pauses the live image for examination."]
  ];
  centralButtons.forEach((b, i) => {
    createButton(b[0], b[1], -1.55 + (i % 3) * 1.05, -1.6 + Math.floor(i / 3) * 0.9, null, 0.85);
  });

  /* 3) القياسات - اليمين */
  const rightButtons = [
    ["MEASURE", "Opens distance and measurement tools."],
    ["CURSOR", "Displays the selection cursor on the image."],
    ["CALIPER", "Measures the distance between two points."],
    ["AUTO", "Runs supported automatic measurements."],
    ["BODY MARK", "Adds a body-position marker to the examination."],
    ["COMMENT", "Adds a text annotation to the image."],
    ["REPORT", "Opens the examination report."],
    ["CLEAR", "Clears selected measurements or annotations."]
  ];
  rightButtons.forEach((b, i) => {
    createButton(b[0], b[1], 2.65 + (i % 2) * 1.05, -1.95 + Math.floor(i / 2) * 0.85, null, 0.9);
  });

  /* 4) الحفظ والتخزين */
  createButton("SAVE", "Saves the current ultrasound image.", -1.65, 0.4, "blue");
  createButton("PRINT", "Sends the selected image for printing.", -0.55, 0.4);
  createButton("STORE", "Stores settings or examination data.", 0.55, 0.4);
  createButton("REVIEW", "Reviews previously saved images and examinations.", 1.65, 0.4);

  /* 5) التحكم في النظام */
  createButton("PATIENT", "Opens patient information.", -1.65, 1.75);
  createButton("PROBE", "Selects the ultrasound transducer type.", -0.55, 1.75);
  createButton("EXIT", "Closes the current menu.", 0.55, 1.75);
  createButton("SELECT", "Selects an item or confirms an operation.", 1.65, 1.75, "blue");

  /* 6) المقابض */
  createKnob("GAIN KNOB", "Turn this knob to adjust image gain.", 0);
  createKnob("FOCUS KNOB", "Turn this knob to change the focal position.", 1);
  createKnob("FREQUENCY KNOB", "Turn this knob to change the ultrasound frequency.", 2);
  createKnob("DEPTH / ZOOM", "Controls image depth and magnification.", 3);

  /* 7) منزلقات TGC (TGC sliders: hardware from the shared model, right side) */
  function createSlider(name, index) {
    const sl = cons.sliders[index];
    interactive.push({
      mesh: sl.handle, parent: sl.group, name,
      description: "Time Gain Compensation: Adjusts image brightness at different depths.",
      isSlider: true, handle: sl.handle
    });
  }
  for (let i = 0; i < 6; i++) createSlider("TGC " + (i + 1), i);

  /* 8) زر التشغيل */
  const power = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.22, 0.18, 32),
    new THREE.MeshStandardMaterial({ color: 0x169e70, metalness: 0.4, roughness: 0.3, emissive: 0x073e27 })
  );
  power.rotation.x = Math.PI / 2;
  power.position.set(0, 0.32, 3.15);
  group.add(power);
  interactive.push({
    mesh: power, parent: group, name: "POWER",
    description: "Power button in this educational control panel model.", isButton: true
  });

  /* الأرضية السوداء */
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(200, 200),
    new THREE.MeshStandardMaterial({ color: 0x050608, roughness: 0.85 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -4.85;
  ground.receiveShadow = true;
  scene.add(ground);

  /* ---------- التفاعل ---------- */
  const dom = renderer.domElement;
  dom.style.cursor = "grab";

  const ptrs = new Set();
  let down = null, multi = false;
  function getIntersections(event) {
    const rect = dom.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(mouse, camera);
    return raycaster.intersectObjects(interactive.map((i) => i.mesh), false);
  }
  function findItem(hits) {
    return hits.length ? interactive.find((i) => i.mesh === hits[0].object) : null;
  }

  dom.addEventListener("pointermove", (event) => {
    if (ptrs.size && (multi || (down && Math.hypot(event.clientX - down.x, event.clientY - down.y) > 6))) markUser();
    if (event.pointerType === "touch") return;   /* لا يوجد hover في اللمس */
    const found = findItem(getIntersections(event));
    if (found) {
      const rect = container.getBoundingClientRect();
      tipTitle.textContent = found.name;
      tipText.textContent = found.description;
      tooltip.style.display = "block";
      tooltip.style.left = event.clientX - rect.left + "px";
      tooltip.style.top = event.clientY - rect.top + "px";
      dom.style.cursor = "pointer";
    } else {
      tooltip.style.display = "none";
      dom.style.cursor = "grab";
    }
  });

  function press(item) {
    let extra = "";

    if (item.isButton) {
      const m = item.mesh.material;
      if (!item.baseEmissive) item.baseEmissive = { color: m.emissive.clone(), intensity: m.emissiveIntensity };
      m.emissive = new THREE.Color(0x168dbb);
      m.emissiveIntensity = 0.7;
      setTimeout(() => {
        m.emissive = item.baseEmissive.color;
        m.emissiveIntensity = item.baseEmissive.intensity;
      }, 500);

      if (MODES.includes(item.name)) { sState.mode = item.name; extra = "Mode activated: " + item.name; }
      if (item.name === "FREEZE") { sState.frozen = !sState.frozen; extra = sState.frozen ? "Image frozen" : "Live view resumed"; }
      refreshStatus();
    }

    if (item.isKnob) {
      item.parent.rotation.y += 0.45;
      extra = "Knob rotated";
    }

    if (item.isSlider) {
      item.handle.position.z = Math.random() * 0.75 - 0.375;
      const pct = Math.round(((item.handle.position.z + 0.375) / 0.75) * 100);
      item.pct = pct;
      extra = "Current compensation level: " + pct + "%";
    }

    if (item.isTrackball) {
      item.ball.rotation.x += 0.7;
      item.ball.rotation.z += 0.7;
      extra = "Simulated cursor movement";
    }

    extra = monitor.onPress(item, extra) || extra;
    show(item, extra);
  }

  /* نفرّق بين الضغطة والسحب (تدوير الكاميرا) */
  /* (ptrs/multi/down معرّفة أعلاه) لمس بصباعين = تكبير/تدوير وليس ضغطة */
  dom.addEventListener("pointerdown", (e) => {
    ptrs.add(e.pointerId);
    if (ptrs.size > 1) { multi = true; down = null; } else { multi = false; down = { x: e.clientX, y: e.clientY }; }
  });
  dom.addEventListener("pointerup", (e) => {
    ptrs.delete(e.pointerId);
    if (multi) { if (!ptrs.size) multi = false; down = null; return; }
    if (!down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    down = null;
    if (moved > (e.pointerType === "touch" ? 12 : 6)) return;
    const item = findItem(getIntersections(e));
    if (item) press(item);
  });
  dom.addEventListener("pointercancel", (e) => { ptrs.delete(e.pointerId); down = null; if (!ptrs.size) multi = false; });
  dom.addEventListener("wheel", markUser, { passive: true });

  /* ---------- أزرار العرض + التكبير (تعمل باللمس) ---------- */
  const ui = document.createElement("div");
  ui.className = "us-ui";
  [["all", "All"], ["screen", "Screen"], ["panel", "Panel"]].forEach(([k, label]) => {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = label;
    b.onclick = () => goView(k, false);
    ui.appendChild(b); viewBtns[k] = b;
  });
  const fullBtn = document.createElement("button");
  fullBtn.type = "button"; fullBtn.className = "us-full"; fullBtn.textContent = "⛶ Fullscreen";
  ui.appendChild(fullBtn);
  container.appendChild(ui);

  let full = false;
  function setFull(on) {
    full = on;
    container.classList.toggle("is-full", on);
    document.body.classList.toggle("us-noscroll", on);
    fullBtn.textContent = on ? "✕ Close" : "⛶ Fullscreen";
    if (on) {
      if (container.requestFullscreen) {
        container.requestFullscreen().then(() => {
          if (window.screen && screen.orientation && screen.orientation.lock) screen.orientation.lock("landscape").catch(() => {});
        }).catch(() => {});   /* آيفون لا يدعمها: نكتفي بالتكبير داخل الصفحة */
      }
    } else if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
    resize();
    requestAnimationFrame(resize);
  }
  fullBtn.onclick = () => setFull(!full);
  const onKey = (e) => { if (e.key === "Escape" && full) setFull(false); };
  const onFsChange = () => { if (!document.fullscreenElement && full) setFull(false); };
  document.addEventListener("keydown", onKey);
  document.addEventListener("fullscreenchange", onFsChange);

  goView("all", true);
  ready = true;

  /* ---------- الحركة ---------- */
  let raf = 0, alive = true;
  function animate() {
    if (!alive) return;
    raf = requestAnimationFrame(animate);
    if (tween) {
      tween.t = Math.min(1, (performance.now() - tween.t0) / 700);
      const k = 1 - Math.pow(1 - tween.t, 3);
      camera.position.lerpVectors(tween.fromP, tween.toP, k);
      controls.target.lerpVectors(tween.fromT, tween.toT, k);
      if (tween.t >= 1) tween = null;
    }
    controls.update();
    monitor.tick();
    renderer.render(scene, camera);
  }
  animate();

  /* ---------- الإزالة ---------- */
  function destroy() {
    alive = false;
    cancelAnimationFrame(raf);
    ro.disconnect();
    controls.dispose();
    scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); });
      }
    });
    envTex.dispose();
    renderer.dispose();
    document.removeEventListener("keydown", onKey);
    document.removeEventListener("fullscreenchange", onFsChange);
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
    document.body.classList.remove("us-noscroll");
    container.classList.remove("is-full");
    dom.remove(); tooltip.remove(); screen.remove(); ui.remove();
    container.classList.remove("has-3d");
  }

  return { destroy };
}
