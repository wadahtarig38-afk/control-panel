/* Shared 3D hardware model of a modern cart-based ultrasound console.
   Design target: a large backward-tilted touch monitor with a thick black bezel, a smooth curved white/light-grey
   console body, a row of rotary knobs under the screen, a trackball on the left, TGC sliders on the right and
   probe holders on the sides.

   Both 3D views (Control Panel and User Interface) call createUltrasoundConsole(), which builds a COMPLETELY NEW
   set of meshes, geometries and materials on every call, so the two models are separate instances that share
   only this design (identical dimensions, colours and details).  The modules then attach their own interactive
   keys / behaviour on top of the hardware returned here.  Only Three.js is used (already loaded by the project). */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/* Where the physical controls sit on the deck (world units, deck top surface is y = 0.2). */
export const SLOTS = {
  knobs: [-2.2, -1.1, 0, 1.1, 2.2].map((x) => ({ x, z: -2.7 })),
  trackball: { x: -3.65, z: 2.35 },
  tgc: { x0: 3.0, dx: 0.32, z: 2.0, count: 6 }
};

/* Soft studio reflections for the glossy plastics (only assigned to this model's own materials). */
export function makeStudioEnv(renderer) {
  const pm = new THREE.PMREMGenerator(renderer);
  const tex = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  pm.dispose();
  return tex;
}

/* ---------- small geometry helpers ---------- */
function rr(p, w, h, r, cx = 0, cy = 0) {
  const x = cx - w / 2, y = cy - h / 2;
  p.moveTo(x + r, y); p.lineTo(x + w - r, y); p.quadraticCurveTo(x + w, y, x + w, y + r);
  p.lineTo(x + w, y + h - r); p.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  p.lineTo(x + r, y + h); p.quadraticCurveTo(x, y + h, x, y + h - r);
  p.lineTo(x, y + r); p.quadraticCurveTo(x, y, x + r, y);
  return p;
}

/* Rounded push-button / key geometry (centred on its own origin, same w x h x d as a BoxGeometry). */
export function keyGeometry(w, h, d) {
  const b = Math.min(0.025, h / 4), s = new THREE.Shape();
  rr(s, w - 2 * b, d - 2 * b, Math.min(0.09, (Math.min(w, d) - 2 * b) / 2.3));
  const g = new THREE.ExtrudeGeometry(s, { depth: h - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 5, steps: 1 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, -(h - 2 * b) / 2, 0);
  return g;
}

/* Smooth console outline in the XZ plane: straight back, rounded back corners, super-elliptical convex front. */
function outlinePts(inset) {
  const hw = 5 - inset, zb = -3.6 + inset, zs0 = 2.2 - inset * 0.4, zf = 4.25 - inset, rc = Math.max(0.2, 0.65 - inset);
  const pts = [], pw = 0.72;
  pts.push([-hw + rc, zb], [hw - rc, zb]);
  for (let i = 1; i <= 12; i++) { const a = -Math.PI / 2 + (i / 12) * (Math.PI / 2); pts.push([hw - rc + rc * Math.cos(a), zb + rc + rc * Math.sin(a)]); }
  pts.push([hw, zs0]);
  for (let i = 1; i < 96; i++) {
    const a = (i / 96) * Math.PI, c = Math.cos(a), s = Math.sin(a);
    pts.push([hw * Math.sign(c) * Math.pow(Math.abs(c), pw), zs0 + (zf - zs0) * Math.pow(Math.abs(s), pw)]);
  }
  pts.push([-hw, zs0], [-hw, zb + rc]);
  for (let i = 1; i <= 12; i++) { const a = Math.PI + (i / 12) * (Math.PI / 2); pts.push([-hw + rc + rc * Math.cos(a), zb + rc + rc * Math.sin(a)]); }
  return pts;
}
const shapeFromXZ = (pts) => new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));

/* Extrude a shape that is defined in (x, -z) into a slab whose bottom face is at y0. */
function slabGeo(shape, depth, bevel, y0) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 10, steps: 1 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, y0 + bevel, 0);
  return g;
}
function rectSlab(x0, x1, z0, z1, r, depth, bevel, y0) {
  const s = new THREE.Shape();
  rr(s, x1 - x0 - 2 * bevel, z1 - z0 - 2 * bevel, r, (x0 + x1) / 2, -(z0 + z1) / 2);
  return slabGeo(s, depth, bevel, y0);
}

/* Knurled rotary knob body */
function knobBodyGeo(r, h) {
  const g = new THREE.CylinderGeometry(r, r * 1.05, h, 120, 1, false);
  const pos = g.attributes.position, nor = g.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    if (Math.abs(nor.getY(i)) > 0.5) continue;                       // keep the flat caps untouched
    const x = pos.getX(i), z = pos.getZ(i), f = 1 + 0.035 * Math.cos(30 * Math.atan2(x, z));
    pos.setX(i, x * f); pos.setZ(i, z * f);
  }
  g.computeVertexNormals();
  return g;
}

/* Open-top holder (cup) for transducers: white shell + dark liner */
function cupParts() {
  const V = THREE.Vector2;
  const shell = new THREE.LatheGeometry([new V(0, -0.5), new V(0.48, -0.5), new V(0.56, -0.42), new V(0.56, 0.5), new V(0.53, 0.54), new V(0.47, 0.54), new V(0.455, 0.5)], 56);
  const liner = new THREE.LatheGeometry([new V(0.452, 0.5), new V(0.452, -0.34), new V(0, -0.34)], 40);
  return { shell, liner };
}

export function createUltrasoundConsole() {
  const root = new THREE.Group();
  root.name = 'UltrasoundConsole';
  const mats = [];
  const M = (p, env = 0.55) => { const m = new THREE.MeshPhysicalMaterial(p); m.userData.env = env; mats.push(m); return m; };

  const matWhite = M({ color: 0xd9dee1, roughness: 0.36, metalness: 0.0, clearcoat: 0.4, clearcoatRoughness: 0.3 }, 0.3);
  const matGrey = M({ color: 0xaab3b9, roughness: 0.45, metalness: 0.05, clearcoat: 0.2 }, 0.3);
  const matDark = M({ color: 0x252b30, roughness: 0.5, metalness: 0.25 }, 0.4);
  const matBase = M({ color: 0x2f373d, roughness: 0.55, metalness: 0.2 }, 0.35);
  const matFrame = M({ color: 0x0a0c0e, roughness: 0.32, metalness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.25 }, 0.35);
  const matHousing = M({ color: 0x15191c, roughness: 0.4, metalness: 0.3, clearcoat: 0.4 }, 0.5);
  const matKnob = M({ color: 0x4c545a, roughness: 0.42, metalness: 0.35 }, 0.7);
  const matKnobTop = M({ color: 0x8e979d, roughness: 0.35, metalness: 0.4 }, 0.45);
  const matAccent = M({ color: 0x1a9bd0, roughness: 0.35, metalness: 0.2, emissive: 0x0d5d80, emissiveIntensity: 0.6 }, 0.3);
  const matLed = M({ color: 0x35c6f2, roughness: 0.4, metalness: 0, emissive: 0x1fa8da, emissiveIntensity: 1.2 }, 0.1);
  const matBall = M({ color: 0x9aa5ac, roughness: 0.2, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.1 }, 0.7);
  const matCap = M({ color: 0xcfd6da, roughness: 0.38, metalness: 0.15 }, 0.4);
  const matLiner = M({ color: 0x14181b, roughness: 0.7, metalness: 0.1 }, 0.2);
  const matCable = M({ color: 0x101315, roughness: 0.6, metalness: 0.1 }, 0.3);
  const matLens = M({ color: 0x8f9ba4, roughness: 0.25, metalness: 0.4, clearcoat: 0.6 }, 0.8);
  const matProbe = M({ color: 0x2b3136, roughness: 0.45, metalness: 0.25 }, 0.5);
  const add = (parent, geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };

  /* ---------- body: curved deck, lower shell, column, base, wheels ---------- */
  add(root, slabGeo(shapeFromXZ(outlinePts(0.08)), 0.28, 0.08, -0.24), matWhite);              // deck (top face y = 0.2)
  add(root, slabGeo(shapeFromXZ(outlinePts(0.5)), 1.2, 0.1, -1.6), matGrey);                    // lower shell
  const col = new THREE.Mesh(new THREE.CylinderGeometry(1, 0.85, 2.5, 64), matGrey);
  col.scale.set(2.6, 1, 1.9); col.position.set(0, -2.8, 0.3); root.add(col);
  add(root, rectSlab(-3.6, 3.6, -3.1, 3.7, 0.9, 0.25, 0.06, -4.45), matBase);                   // base plate
  [[-3.0, -2.55], [3.0, -2.55], [-3.0, 3.15], [3.0, 3.15]].forEach(([x, z]) => {
    add(root, new THREE.BoxGeometry(0.5, 0.4, 0.55), matBase, x, -4.3, z);                       // caster fork
    const w = add(root, new THREE.CylinderGeometry(0.34, 0.34, 0.3, 32), matDark, x, -4.46, z);   // caster wheel
    w.rotation.z = Math.PI / 2;
    const hub = add(root, new THREE.CylinderGeometry(0.14, 0.14, 0.34, 20), matLens, x, -4.46, z);
    hub.rotation.z = Math.PI / 2;
  });

  /* blue LED accent along the front edge */
  const fp = outlinePts(-0.05).filter(([, z]) => z > 2.15).map(([x, z]) => new THREE.Vector3(x, -0.2, z)).sort((a, b) => a.x - b.x);
  add(root, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(fp), 160, 0.035, 8, false), matLed);

  /* deck details: knob rail, TGC panel */
  add(root, rectSlab(-2.95, 2.95, -3.2, -2.25, 0.3, 0.02, 0.01, 0.2), matDark);
  add(root, rectSlab(2.78, 4.82, 1.25, 2.75, 0.2, 0.02, 0.01, 0.2), matDark);
  add(root, new THREE.BoxGeometry(1.95, 0.02, 0.035), matLed, 3.8, 0.275, 2.83);

  /* ---------- rear support + hinge ---------- */
  const pillar = new THREE.Mesh(new THREE.CapsuleGeometry(0.6, 2.0, 8, 28), matWhite);
  pillar.scale.set(1, 1, 0.55); pillar.position.set(0, 1.4, -3.45); root.add(pillar);
  const hinge = add(root, new THREE.CylinderGeometry(0.36, 0.36, 1.5, 28), matDark, 0, 1.15, -3.45);
  hinge.rotation.z = Math.PI / 2;

  /* ---------- touch monitor: thick black bezel, tilted backward ---------- */
  const monGroup = new THREE.Group();
  monGroup.position.set(0, 3.95, -3.55);
  monGroup.rotation.x = -0.22;
  root.add(monGroup);
  const frameShape = new THREE.Shape(); rr(frameShape, 7.7, 5.3, 0.5);
  const hole = new THREE.Path(); rr(hole, 6.7, 4.26, 0.12);
  frameShape.holes.push(hole);
  const frameGeo = new THREE.ExtrudeGeometry(frameShape, { depth: 0.3, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.1, bevelSegments: 5, curveSegments: 10, steps: 1 });
  add(monGroup, frameGeo, matFrame);                                                           // z from -0.1 to 0.4
  const hs = new THREE.Shape(); rr(hs, 6.6, 4.4, 0.55);
  const housingGeo = new THREE.ExtrudeGeometry(hs, { depth: 0.4, bevelEnabled: true, bevelThickness: 0.15, bevelSize: 0.15, bevelSegments: 5, curveSegments: 10, steps: 1 });
  housingGeo.translate(0, 0, -0.6);
  add(monGroup, housingGeo, matHousing);                                                       // rear housing
  const face = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 4.125), new THREE.MeshBasicMaterial({ color: 0x04080b, toneMapped: false }));
  face.position.z = 0.31;                                                                      // screen (modules put their canvas texture here)
  monGroup.add(face);
  add(monGroup, new THREE.CylinderGeometry(0.035, 0.035, 0.03, 12), matLed, 3.35, -2.5, 0.43).rotation.x = Math.PI / 2;   // power LED

  /* ---------- rotary knobs under the screen ---------- */
  const knobs = SLOTS.knobs.map(({ x, z }) => {
    const r = 0.36, g = new THREE.Group(); g.position.set(x, 0.22, z); root.add(g);
    add(g, new THREE.CylinderGeometry(r * 1.14, r * 1.14, 0.06, 48), matDark, 0, 0.03, 0);
    const body = add(g, knobBodyGeo(r, 0.34), matKnob, 0, 0.2, 0);
    const top = add(g, new THREE.CylinderGeometry(r * 0.8, r * 0.84, 0.045, 48), matKnobTop, 0, 0.375, 0);
    const indicator = add(g, new THREE.BoxGeometry(0.05, 0.03, r * 0.5), matAccent, 0, 0.405, -r * 0.45);
    return { group: g, body, top, indicator, x, z };
  });

  /* ---------- trackball (left) ---------- */
  const tbG = new THREE.Group(); tbG.position.set(SLOTS.trackball.x, 0.22, SLOTS.trackball.z); root.add(tbG);
  add(tbG, new THREE.CylinderGeometry(0.93, 0.93, 0.1, 64), matDark, 0, 0.05, 0);
  const tbRing = add(tbG, new THREE.TorusGeometry(0.82, 0.04, 14, 64), matCap, 0, 0.105, 0); tbRing.rotation.x = Math.PI / 2;
  add(tbG, new THREE.CylinderGeometry(0.76, 0.76, 0.02, 64), matLiner, 0, 0.1, 0);
  const ball = add(tbG, new THREE.SphereGeometry(0.57, 48, 48), matBall, 0, 0.46, 0);
  const tbLight = new THREE.PointLight(0x36caff, 1.5, 2); tbLight.position.set(0, 1, 0); tbG.add(tbLight);

  /* ---------- TGC sliders (right) ---------- */
  const sliders = [];
  for (let i = 0; i < SLOTS.tgc.count; i++) {
    const g = new THREE.Group(); g.position.set(SLOTS.tgc.x0 + i * SLOTS.tgc.dx, 0.22, SLOTS.tgc.z); root.add(g);
    add(g, new THREE.BoxGeometry(0.1, 0.05, 1.25), matLiner, 0, 0.05, 0);
    const handle = add(g, keyGeometry(0.26, 0.2, 0.3), matCap, 0, 0.17, 0);
    add(handle, new THREE.BoxGeometry(0.2, 0.02, 0.05), matAccent, 0, 0.1, 0);
    sliders.push({ group: g, handle });
  }

  /* ---------- probe holders on both sides (+ probes resting in some of them) ---------- */
  const { shell: cupShell, liner: cupLiner } = cupParts();
  const holders = [];
  function addCup(x, z) {
    const g = new THREE.Group(); g.position.set(x, 0.05, z); root.add(g);
    add(g, cupShell, matWhite).material.side = THREE.DoubleSide;
    add(g, cupLiner, matLiner).material.side = THREE.DoubleSide;
    holders.push(g); return g;
  }
  add(root, rectSlab(4.7, 6.7, 0.25, 3.95, 0.45, 0.22, 0.05, -0.5), matWhite);
  add(root, rectSlab(-6.7, -4.7, 0.85, 3.55, 0.45, 0.22, 0.05, -0.5), matWhite);
  [0.95, 2.1, 3.25].forEach((z) => addCup(5.7, z));
  [1.6, 2.75].forEach((z) => addCup(-5.7, z));

  function addProbe(x, z, side) {
    const p = new THREE.Group(); p.position.set(x, 0.03, z); root.add(p);
    add(p, new THREE.CapsuleGeometry(0.17, 0.8, 6, 20), matProbe, 0, 0.25, 0);
    add(p, new THREE.BoxGeometry(0.5, 0.3, 0.22), matProbe, 0, 0.95, 0);
    add(p, new THREE.BoxGeometry(0.5, 0.05, 0.22), matLens, 0, 1.12, 0);
    const cable = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x, -0.3, z), new THREE.Vector3(x, -0.65, z), new THREE.Vector3(x + side * 0.35, -1.3, z),
      new THREE.Vector3(x + side * 0.1, -2.5, z + 0.1), new THREE.Vector3(side * 3.1, -3.9, z + 0.15)]);
    add(root, new THREE.TubeGeometry(cable, 48, 0.045, 8, false), matCable);
  }
  addProbe(5.7, 0.95, 1); addProbe(5.7, 2.1, 1); addProbe(-5.7, 1.6, -1);

  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  face.castShadow = false;

  return {
    root,
    monitor: { group: monGroup, face },
    knobs,
    trackball: { group: tbG, ball },
    sliders,
    holders,
    /* give this instance's own glossy materials the studio reflection map */
    setEnvMap(tex) { mats.forEach((m) => { m.envMap = tex; m.envMapIntensity = m.userData.env; m.needsUpdate = true; }); }
  };
}
