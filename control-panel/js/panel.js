/* Standalone Control Panel page logic. Independent of the Virtual Lab's main.js / nav.js. */
import { INFO } from "./controls-data.js";

const $ = (id) => document.getElementById(id);
const VIEWS = ["overview", "console", "reference", "info"];
const STORE = "cp-standalone-reviewed";

/* Information text: copied from Virtual Lab item 12 "Control Panel (Console)" */
const CONTENT = [
  ["definition", "Definition", "Ultrasound Control Panel / Console\n\nThe main user interface (console) where the physician or sonographer controls scan settings, views images, takes measurements, and records patient data."],
  ["function", "Function", "Translates user commands (such as changing Depth, Zoom, Gain, or selecting Doppler mode) into control signals sent to the beamformer and processor, and displays live images and data on the screen."],
  ["principle", "Working principle", "Reads physical or touch inputs (buttons, rotary encoders, trackball/touchpad, and touch screen), converts them into digital signals via microcontrollers, sends them over communication interfaces (USB, CAN bus, or Serial) to the central processing/beamformer unit, and receives image data for real-time display."],
  ["components", "Components", "\u2022 Keypads & Backlit Switches: Illuminated keys/buttons for low-light operation.\n\u2022 Rotary Encoders: Used for adjustments like TGC (Time Gain Compensation) and Gain.\n\u2022 Trackball / Touchpad: Moves the cursor and performs measurements.\n\u2022 Main Monitor & Touch Screen: Displays images, menus, and quick controls.\n\u2022 Control & Interface Boards (MCUs): Links the console to the rest of the system.\n\u2022 Peripheral Ports: Connections for probes/transducers (often nearby/associated), USB, printers, or storage."],
  ["relations", "Relation to other parts", "\u2022 Beamformer & Image Processor: Sends scan and gain parameters; receives processed images for display.\n\u2022 Transducer (Probe): Indirectly sets probe frequency, operating mode, and acoustic output (MI/TI) via system settings.\n\u2022 Power Supply: Receives regulated DC voltages for lighting, screens, and control circuits."],
  ["faults", "Common faults", "\u2022 Sticky/Unresponsive Keys or Trackball: Usually due to dust, gel/liquid spills, or worn switches/trackball rollers; fix by thorough cleaning, checking cables, and replacing faulty parts.\n\u2022 Rotary Encoder Issues (Jumping/Erratic Values): Caused by dirt or mechanical wear; fix by cleaning or replacing the encoder.\n\u2022 Backlight or Display/Touch Issues: Check video/signal cables, backlighting, or power supply.\n\u2022 Communication Loss with Main System: Check data cables/interfaces and run system diagnostics/restart."]
];

const CONTROLS = Object.entries(INFO).map(([name, [cat, desc]]) => ({ name, cat, desc }));
const CATS = [...new Set(CONTROLS.map((c) => c.cat))];

let reviewed = new Set();
try { reviewed = new Set(JSON.parse(localStorage.getItem(STORE) || "[]")); } catch (e) { /* storage unavailable */ }
function save() { try { localStorage.setItem(STORE, JSON.stringify([...reviewed])); } catch (e) { /* ignore */ } }

/* ---------- navigation ---------- */
let consoleModule = null, current = null, seq = 0;
async function show(view) {
  if (!VIEWS.includes(view)) view = "overview";
  const leaving = current;
  current = view;
  VIEWS.forEach((v) => { $("v-" + v).hidden = v !== view; });
  document.querySelectorAll("#nav button").forEach((b) => b.classList.toggle("active", b.dataset.view === view));
  if (history.replaceState) history.replaceState(null, "", "#" + view);
  if (leaving === "console" && view !== "console" && consoleModule) consoleModule.unmount();
  if (view === "console") await mountConsole();
  if (view === "overview") renderStats();
}
async function mountConsole() {
  const my = ++seq, hint = $("viewerHint");
  hint.textContent = "Loading the 3D control panel\u2026";
  try {
    consoleModule = consoleModule || await import("./console3d.js");
    if (my !== seq || current !== "console") return;
    consoleModule.mount($("viewer3d"));
    hint.textContent = "Drag to rotate, scroll to zoom, and click any button to learn its function (it will appear on the device screen)";
  } catch (err) {
    console.error(err);
    hint.textContent = location.protocol === "file:"
      ? "Could not load the 3D model: run the folder through a local server (python -m http.server) instead of opening the file directly."
      : "Could not load the 3D model. Check your internet connection (Three.js library) and try again.";
  }
}

/* ---------- overview ---------- */
function renderStats() {
  $("stControls").textContent = CONTROLS.length;
  $("stCats").textContent = CATS.length;
  $("stDone").textContent = reviewed.size + " / " + CONTROLS.length;
  $("stBar").style.width = (100 * reviewed.size / CONTROLS.length) + "%";
}

/* ---------- controls reference ---------- */
let catFilter = "All";
function renderChips() {
  const box = $("refChips"); box.innerHTML = "";
  ["All", ...CATS].forEach((c) => {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = c; b.className = c === catFilter ? "active" : "";
    b.onclick = () => { catFilter = c; renderChips(); renderRef(); };
    box.appendChild(b);
  });
}
function renderRef() {
  const q = $("refSearch").value.trim().toLowerCase(), box = $("refList"); box.innerHTML = "";
  const rows = CONTROLS.filter((c) => (catFilter === "All" || c.cat === catFilter) &&
    (!q || (c.name + " " + c.cat + " " + c.desc).toLowerCase().includes(q)));
  if (!rows.length) { box.innerHTML = '<p class="cp-empty">No matching controls.</p>'; return; }
  rows.forEach((c) => {
    const row = document.createElement("label");
    row.className = "cp-row" + (reviewed.has(c.name) ? " done" : "");
    const cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = reviewed.has(c.name);
    cb.setAttribute("aria-label", "Reviewed: " + c.name);
    cb.onchange = () => { cb.checked ? reviewed.add(c.name) : reviewed.delete(c.name); row.classList.toggle("done", cb.checked); save(); renderStats(); };
    const nm = document.createElement("div"); nm.className = "nm";
    nm.textContent = c.name; const cat = document.createElement("span"); cat.className = "cat"; cat.textContent = c.cat; nm.appendChild(cat);
    const ds = document.createElement("div"); ds.className = "ds"; ds.textContent = c.desc;
    row.append(cb, nm, ds); box.appendChild(row);
  });
}

/* ---------- information ---------- */
function renderInfo(key) {
  const tabs = $("infoTabs"); tabs.innerHTML = "";
  CONTENT.forEach(([k, label]) => {
    const b = document.createElement("button"); b.type = "button"; b.textContent = label;
    b.className = k === key ? "active" : ""; b.setAttribute("role", "tab");
    b.onclick = () => renderInfo(k); tabs.appendChild(b);
  });
  const body = $("infoBody"); body.innerHTML = "";
  const p = document.createElement("p"); p.textContent = CONTENT.find((c) => c[0] === key)[2]; body.appendChild(p);
}

/* ---------- wiring ---------- */
document.querySelectorAll("#nav button").forEach((b) => (b.onclick = () => show(b.dataset.view)));
document.querySelectorAll("[data-go]").forEach((b) => (b.onclick = () => show(b.dataset.go)));
$("refSearch").addEventListener("input", renderRef);
$("refReset").onclick = () => { if (reviewed.size && confirm("Clear your reviewed controls?")) { reviewed.clear(); save(); renderRef(); renderStats(); } };
renderChips(); renderRef(); renderInfo("definition"); renderStats();
show(location.hash.replace("#", "") || "overview");
