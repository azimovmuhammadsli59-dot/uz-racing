import * as THREE from 'three';
import { GARAGE_CATALOG } from './storage.js';

let _contactShadowTex = null;
function getContactShadowTexture() {
  if (_contactShadowTex) return _contactShadowTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 12, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.65, 'rgba(0, 0, 0, 0.32)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  _contactShadowTex = new THREE.CanvasTexture(canvas);
  _contactShadowTex.colorSpace = THREE.SRGBColorSpace;
  return _contactShadowTex;
}

export function createProceduralCar({
  style = 'hypercar',
  garage = null,
  overrideColor = null,
  castShadow = true,
} = {}) {
  const group = new THREE.Group();

  const colorObj = garage
    ? GARAGE_CATALOG.colors.find((c) => c.id === garage.color)
    : null;
  const primaryHex = overrideColor || (colorObj ? colorObj.hex : '#2563eb');
  const wheelStyle = garage ? garage.wheels : 'classic';
  const spoilerStyle = garage ? garage.spoiler : style === 'formula' || style === 'hypercar' ? 'gt' : 'street';
  const skinStyle = garage ? garage.skin : 'stripe';
  const nitroObj = garage
    ? GARAGE_CATALOG.nitro.find((n) => n.id === garage.nitro)
    : null;
  const nitroHex = nitroObj ? nitroObj.hex : '#38bdf8';

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(primaryHex),
    metalness: style === 'cartoon' ? 0.15 : 0.72,
    roughness: style === 'cartoon' ? 0.42 : 0.24,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.45,
    roughness: 0.55,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x09111f,
    metalness: 0.2,
    roughness: 0.08,
    clearcoat: 1.0,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: skinStyle === 'cyber' ? 0x06b6d4 : 0xf8fafc,
    metalness: 0.5,
    roughness: 0.25,
    emissive: skinStyle === 'cyber' ? new THREE.Color(0x06b6d4) : new THREE.Color(0x000000),
    emissiveIntensity: skinStyle === 'cyber' ? 0.55 : 0,
  });

  // Proportions per vehicle style
  const isMonster = style === 'monster';
  const isFormula = style === 'formula';
  const isCartoon = style === 'cartoon';
  const isBuggy = style === 'buggy';

  const bodyWidth = isFormula ? 1.55 : isMonster ? 2.15 : 1.95;
  const bodyLength = isFormula ? 4.6 : isCartoon ? 3.5 : 4.25;
  const bodyHeight = isMonster ? 0.78 : isFormula ? 0.42 : isCartoon ? 0.68 : 0.56;
  const chassisY = isMonster ? 0.85 : isBuggy ? 0.62 : 0.48;

  // 1. Contact shadow plane grounded at y=0.02
  const shadowGeo = new THREE.PlaneGeometry(bodyWidth * 1.45, bodyLength * 1.2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: getContactShadowTexture(),
    transparent: true,
    depthWrite: false,
    opacity: 0.68,
  });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.025;
  group.add(shadowMesh);

  // 2. Main Chassis Hull
  const hullGeo = new THREE.BoxGeometry(bodyWidth, bodyHeight, bodyLength);
  const hull = new THREE.Mesh(hullGeo, bodyMat);
  hull.position.y = chassisY;
  hull.castShadow = castShadow;
  hull.receiveShadow = true;
  group.add(hull);

  // 3. Nose / Front Splitter
  const noseGeo = new THREE.BoxGeometry(
    isFormula ? 0.72 : bodyWidth * 0.96,
    bodyHeight * 0.45,
    0.75
  );
  const nose = new THREE.Mesh(noseGeo, isFormula ? bodyMat : trimMat);
  nose.position.set(0, chassisY - bodyHeight * 0.16, -bodyLength * 0.5 - 0.12);
  nose.castShadow = castShadow;
  group.add(nose);

  if (isFormula) {
    const frontWing = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.08, 0.48), trimMat);
    frontWing.position.set(0, 0.25, -bodyLength * 0.5 - 0.35);
    frontWing.castShadow = castShadow;
    group.add(frontWing);
  }

  // 4. Cabin / Canopy
  const cabinW = isFormula ? 0.75 : bodyWidth * 0.78;
  const cabinL = isFormula ? 1.35 : isCartoon ? 1.85 : 1.95;
  const cabinH = isCartoon ? 0.65 : isFormula ? 0.42 : 0.48;
  const cabinGeo = new THREE.BoxGeometry(cabinW, cabinH, cabinL);
  const cabin = new THREE.Mesh(cabinGeo, isCartoon ? bodyMat : glassMat);
  cabin.position.set(0, chassisY + bodyHeight * 0.5 + cabinH * 0.42, isFormula ? 0.25 : 0.1);
  cabin.castShadow = castShadow;
  group.add(cabin);

  // Windshield for cartoon / rally
  if (isCartoon || style === 'rally' || isMonster) {
    const windGeo = new THREE.BoxGeometry(cabinW * 0.88, cabinH * 0.62, 0.1);
    const wind = new THREE.Mesh(windGeo, glassMat);
    wind.position.set(0, cabin.position.y, cabin.position.z - cabinL * 0.48);
    wind.rotation.x = -0.22;
    group.add(wind);
  }

  // 5. Racing Skin / Stripes (offset slightly so zero Z-fighting)
  if (skinStyle === 'stripe' || skinStyle === 'cyber') {
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.03, bodyLength * 0.96),
      accentMat
    );
    stripe.position.set(0, chassisY + bodyHeight * 0.5 + 0.018, 0);
    group.add(stripe);
  } else if (skinStyle === 'dual') {
    [-0.26, 0.26].forEach((sx) => {
      const s = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.03, bodyLength * 0.96),
        accentMat
      );
      s.position.set(sx, chassisY + bodyHeight * 0.5 + 0.018, 0);
      group.add(s);
    });
  }

  // 6. Headlights & Taillights
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xe0f2fe,
    emissiveIntensity: 1.8,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xff1e42,
    emissive: 0xff1e42,
    emissiveIntensity: 1.5,
  });

  [-bodyWidth * 0.34, bodyWidth * 0.34].forEach((lx) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.08), headMat);
    hl.position.set(lx, chassisY + 0.04, -bodyLength * 0.5 - 0.01);
    group.add(hl);

    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.08), tailMat);
    tl.position.set(lx, chassisY + 0.06, bodyLength * 0.5 + 0.01);
    group.add(tl);
  });

  // 7. Spoiler
  if (spoilerStyle !== 'none') {
    const spWidth = spoilerStyle === 'hyper' ? bodyWidth * 1.15 : bodyWidth * 0.95;
    const spHeight = spoilerStyle === 'hyper' ? 0.52 : spoilerStyle === 'gt' ? 0.42 : 0.25;
    const wing = new THREE.Mesh(
      new THREE.BoxGeometry(spWidth, 0.08, 0.38),
      spoilerStyle === 'gt' ? trimMat : bodyMat
    );
    wing.position.set(0, chassisY + bodyHeight * 0.5 + spHeight, bodyLength * 0.43);
    wing.castShadow = castShadow;
    group.add(wing);

    [-spWidth * 0.32, spWidth * 0.32].forEach((sx) => {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.08, spHeight, 0.2), trimMat);
      strut.position.set(sx, chassisY + bodyHeight * 0.5 + spHeight * 0.5, bodyLength * 0.43);
      group.add(strut);
    });
  }

  // 8. Dual Exhaust & Nitro Flames
  const nitroMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(nitroHex),
    transparent: true,
    opacity: 0.9,
  });
  const flames = [];
  [-0.42, 0.42].forEach((ex) => {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.28, 10), trimMat);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(ex, chassisY - bodyHeight * 0.28, bodyLength * 0.5 + 0.08);
    group.add(pipe);

    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.75, 10), nitroMat);
    flame.rotation.x = Math.PI / 2;
    flame.position.set(ex, chassisY - bodyHeight * 0.28, bodyLength * 0.5 + 0.55);
    flame.visible = false;
    group.add(flame);
    flames.push(flame);
  });

  // 9. Four Wheels (with steering pivots for front wheels)
  const wheelRadius = isMonster ? 0.62 : isCartoon ? 0.38 : 0.4;
  const wheelWidth = isMonster ? 0.45 : isFormula ? 0.38 : 0.3;

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.85,
    metalness: 0.1,
  });

  let rimColor = 0xd1d5db;
  let rimEmissive = 0x000000;
  if (wheelStyle === 'sport') rimColor = 0x475569;
  if (wheelStyle === 'gold') rimColor = 0xf59e0b;
  if (wheelStyle === 'neon') {
    rimColor = 0x22d3ee;
    rimEmissive = 0x06b6d4;
  }

  const rimMat = new THREE.MeshStandardMaterial({
    color: rimColor,
    metalness: 0.88,
    roughness: 0.22,
    emissive: rimEmissive,
    emissiveIntensity: wheelStyle === 'neon' ? 0.85 : 0,
  });

  const tireGeo = new THREE.CylinderGeometry(wheelRadius, wheelRadius, wheelWidth, 20);
  tireGeo.rotateZ(Math.PI / 2);

  const rimGeo = new THREE.CylinderGeometry(wheelRadius * 0.58, wheelRadius * 0.58, wheelWidth + 0.02, 14);
  rimGeo.rotateZ(Math.PI / 2);

  const wheelTrackX = bodyWidth * 0.5 + (isFormula ? 0.16 : 0.04);
  const frontZ = -bodyLength * 0.32;
  const rearZ = bodyLength * 0.32;

  const wheels = [];
  const frontPivots = [];

  const positions = [
    { x: -wheelTrackX, z: frontZ, front: true },
    { x: wheelTrackX, z: frontZ, front: true },
    { x: -wheelTrackX, z: rearZ, front: false },
    { x: wheelTrackX, z: rearZ, front: false },
  ];

  positions.forEach((p) => {
    const pivot = new THREE.Group();
    pivot.position.set(p.x, wheelRadius, p.z);

    const wheelSpin = new THREE.Group();
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = castShadow;
    const rim = new THREE.Mesh(rimGeo, rimMat);
    wheelSpin.add(tire, rim);

    pivot.add(wheelSpin);
    group.add(pivot);

    wheels.push(wheelSpin);
    if (p.front) frontPivots.push(pivot);
  });

  group.userData = {
    wheels,
    frontPivots,
    flames,
    tailMat,
    bodyMat,
    radius: wheelRadius,
  };

  return group;
}
