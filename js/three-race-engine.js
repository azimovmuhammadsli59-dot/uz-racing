import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createProceduralCar } from './car-builder.js';
import { detectSoftwareWebGL } from './three-hero.js';
import { getState } from './storage.js';
import { soundEngine } from './audio.js';

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _tangent = new THREE.Vector3();
const _normal = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

function makeRoadTexture(biome, palette) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  if (biome === 'rainbow') {
    const bands = ['#ef4444', '#f59e0b', '#fde047', '#22c55e', '#38bdf8', '#8b5cf6'];
    const bw = 256 / bands.length;
    bands.forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.fillRect(i * bw, 0, bw + 1, 512);
    });
  } else {
    ctx.fillStyle = palette.road || '#1e293b';
    ctx.fillRect(0, 0, 256, 512);

    // Subtle asphalt grain
    for (let i = 0; i < 650; i++) {
      const gx = (i * 79) % 256;
      const gy = (i * 137) % 512;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.08)';
      ctx.fillRect(gx, gy, 2, 2);
    }
  }

  // Kerb / shoulder stripes
  const kerbA = palette.secondary || '#f8fafc';
  const kerbB = biome === 'city_night' ? '#06b6d4' : '#ef4444';
  for (let y = 0; y < 512; y += 64) {
    ctx.fillStyle = (y / 64) % 2 === 0 ? kerbA : kerbB;
    ctx.fillRect(0, y, 14, 64);
    ctx.fillRect(242, y, 14, 64);
  }

  // Center lane dashes
  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  for (let y = 24; y < 512; y += 128) {
    ctx.fillRect(124, y, 8, 64);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeFinishTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const size = 16;
  for (let y = 0; y < 64; y += size) {
    for (let x = 0; x < 256; x += size) {
      ctx.fillStyle = ((x / size + y / size) % 2 === 0) ? '#ffffff' : '#0f172a';
      ctx.fillRect(x, y, size, size);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function generateTrackPoints(game) {
  const seed = game.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const rBase = game.ageGroup === '3-5' ? 88 : game.ageGroup === '6-9' ? 115 : 148;
  const count = 24;
  const pts = [];

  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    let mod = 1;
    if (game.mode === 'drift' || game.biome === 'mountain') {
      mod = 1 + 0.28 * Math.sin(a * 3 + seed) + 0.14 * Math.cos(a * 5);
    } else if (game.ageGroup !== '3-5') {
      mod = 1 + 0.22 * Math.sin(a * 2 + seed * 0.5) + 0.12 * Math.sin(a * 4);
    } else {
      mod = 1 + 0.1 * Math.sin(a * 2);
    }
    const rx = Math.cos(a) * rBase * mod;
    const rz = Math.sin(a) * rBase * (0.78 + 0.18 * Math.cos(a * 2 + seed));
    const ry =
      game.biome === 'mountain' || game.mode === 'offroad'
        ? Math.max(0, Math.sin(a * 3 + seed) * 2.4)
        : 0;
    pts.push(new THREE.Vector3(rx, ry, rz));
  }
  return pts;
}

export class RaceEngine3D {
  constructor(mountEl, game, callbacks) {
    this.mountEl = mountEl;
    this.game = game;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.destroyed = false;
    this.paused = false;
    this.started = false;
    this.finished = false;
    this.frameId = 0;
    this.cameraMode = 0;

    this.input = {
      up: false,
      down: false,
      left: false,
      right: false,
      handbrake: false,
      nitro: false,
    };

    // Player physics state
    this.player = {
      pos: new THREE.Vector3(),
      heading: 0,
      speed: 0,
      steerAngle: 0,
      driftSlip: 0,
      nitro: 100,
      lap: 1,
      checkpointMask: 0,
      trackT: 0,
      distance: 0,
      coinsCollected: 0,
      score: 0,
      driftPoints: 0,
      boostTimer: 0,
      mesh: null,
    };

    this.aiCars = [];
    this.collectibles = [];
    this.boostPads = [];
    this.obstacles = [];
    this.particles = [];
    this.weatherPoints = null;
    this.elapsed = 0;
    this.roadWidth = game.ageGroup === '3-5' ? 18 : game.ageGroup === '6-9' ? 16 : 14.5;

    this.initScene();
  }

  initScene() {
    const w = Math.max(this.mountEl.clientWidth, 320);
    const h = Math.max(this.mountEl.clientHeight, 240);

    this.scene = new THREE.Scene();
    const skyColor = new THREE.Color(this.game.palette.sky);
    this.scene.background = skyColor;
    this.scene.fog = new THREE.FogExp2(skyColor.getHex(), this.game.weather === 'sandstorm' ? 0.011 : 0.0042);

    this.camera = new THREE.PerspectiveCamera(62, w / h, 0.2, 600);
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.mountEl.innerHTML = '';
    this.mountEl.appendChild(this.renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();

    this.setupLighting();
    this.buildEnvironment();

    if (this.game.mode === 'traffic') {
      this.buildHighwayTrack();
    } else {
      this.buildSplineTrack();
    }

    this.spawnPlayerAndAI();
    this.buildWeatherParticles();
    this.bindInputListeners();

    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);

    // Pre-position camera so ready screen looks awesome behind modal
    this.updateCamera(1);
    this.renderer.render(this.scene, this.camera);

    this.clock = new THREE.Clock();
    this.tick();

    if (this.callbacks.onReady) {
      this.callbacks.onReady();
    }
  }

  setupLighting() {
    const isNight = this.game.weather === 'night';
    const isSunset = this.game.weather === 'sunset';

    this.hemiLight = new THREE.HemisphereLight(
      isNight ? 0x3b82f6 : isSunset ? 0xfdba74 : 0xbae6fd,
      new THREE.Color(this.game.palette.ground).getHex(),
      isNight ? 0.55 : 0.85
    );
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(
      isNight ? 0x93c5fd : isSunset ? 0xfb923c : 0xfffbeb,
      isNight ? 0.9 : 1.75
    );
    this.sunLight.position.set(80, 120, 60);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 350;
    const d = 140;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
  }

  buildEnvironment() {
    // Ground plane extending to horizon fog
    const groundGeo = new THREE.PlaneGeometry(1400, 1400);
    const groundMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(this.game.palette.ground),
      roughness: 0.92,
      metalness: 0.04,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.05;
    ground.receiveShadow = true;
    this.scene.add(ground);

    if (this.game.biome === 'beach') {
      const sea = new THREE.Mesh(
        new THREE.PlaneGeometry(1400, 500),
        new THREE.MeshStandardMaterial({
          color: 0x0284c7,
          roughness: 0.18,
          metalness: 0.35,
        })
      );
      sea.rotation.x = -Math.PI / 2;
      sea.position.set(0, 0.0, -320);
      this.scene.add(sea);
    }
  }

  buildSplineTrack() {
    const pts = generateTrackPoints(this.game);
    this.curve = new THREE.CatmullRomCurve3(pts, true);
    this.trackLength = this.curve.getLength();

    const segments = 260;
    const halfW = this.roadWidth * 0.5;

    const positions = [];
    const uvs = [];
    const indices = [];

    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const p = this.curve.getPointAt(t % 1);
      const tang = this.curve.getTangentAt(t % 1).normalize();
      const side = new THREE.Vector3().crossVectors(_up, tang).normalize();

      const left = p.clone().addScaledVector(side, -halfW);
      const right = p.clone().addScaledVector(side, halfW);

      positions.push(left.x, left.y + 0.04, left.z);
      positions.push(right.x, right.y + 0.04, right.z);

      uvs.push(0, t * 38);
      uvs.push(1, t * 38);

      if (i < segments) {
        const a = i * 2;
        const b = i * 2 + 1;
        const c = (i + 1) * 2;
        const d = (i + 1) * 2 + 1;
        indices.push(a, c, b, b, c, d);
      }
    }

    const roadGeo = new THREE.BufferGeometry();
    roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    roadGeo.setIndex(indices);
    roadGeo.computeVertexNormals();

    const roadTex = makeRoadTexture(this.game.biome, this.game.palette);
    roadTex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();

    const roadMat = new THREE.MeshStandardMaterial({
      map: roadTex,
      roughness: this.game.weather === 'rain' ? 0.25 : 0.72,
      metalness: this.game.weather === 'rain' ? 0.35 : 0.05,
    });

    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.receiveShadow = true;
    this.scene.add(roadMesh);

    // Start / Finish Gantry at t = 0
    this.buildStartGantry(0);

    // Populate roadside scenery safely outside track
    this.populateSplineScenery();

    // Populate Coins / Boost Pads / Obstacles on track
    this.populateTrackItems();
  }

  buildStartGantry(t) {
    const p = this.curve.getPointAt(t);
    const tang = this.curve.getTangentAt(t).normalize();
    const angle = Math.atan2(tang.x, tang.z);

    const gantry = new THREE.Group();
    gantry.position.copy(p);
    gantry.rotation.y = angle;

    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.6, roughness: 0.3 });
    const halfW = this.roadWidth * 0.5 + 0.8;

    [-halfW, halfW].forEach((x) => {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.9, 6.2, 0.9), pillarMat);
      pil.position.set(x, 3.1, 0);
      pil.castShadow = !this.isSoftwareGl;
      gantry.add(pil);
    });

    const banner = new THREE.Mesh(
      new THREE.BoxGeometry(halfW * 2 + 1.2, 1.5, 0.6),
      new THREE.MeshBasicMaterial({ map: makeFinishTexture() })
    );
    banner.position.set(0, 5.8, 0);
    gantry.add(banner);

    const finishStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(this.roadWidth, 2.2),
      new THREE.MeshBasicMaterial({
        map: makeFinishTexture(),
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    finishStrip.rotation.x = -Math.PI / 2;
    finishStrip.position.set(0, 0.065, 0);
    gantry.add(finishStrip);

    this.scene.add(gantry);
  }

  populateSplineScenery() {
    const isCity = this.game.biome === 'city_day' || this.game.biome === 'city_night';
    const isDesert = this.game.biome === 'desert';
    const isMountain = this.game.biome === 'mountain';
    const isRainbow = this.game.biome === 'rainbow';

    const count = 88;
    const dummy = new THREE.Object3D();

    if (isCity) {
      const bGeo = new THREE.BoxGeometry(1, 1, 1);
      const bMat = new THREE.MeshStandardMaterial({
        color: this.game.weather === 'night' ? 0x111827 : 0x475569,
        roughness: 0.5,
        metalness: 0.4,
      });
      const inst = new THREE.InstancedMesh(bGeo, bMat, count);
      const color = new THREE.Color();

      for (let i = 0; i < count; i++) {
        const t = (i / count + 0.02) % 1;
        const p = this.curve.getPointAt(t);
        const tang = this.curve.getTangentAt(t).normalize();
        const side = new THREE.Vector3().crossVectors(_up, tang).normalize();
        const dir = i % 2 === 0 ? 1 : -1;
        const dist = this.roadWidth * 0.5 + 10 + (i % 5) * 4.5;
        const h = 12 + ((i * 7) % 28);
        const w = 6 + (i % 4) * 2;

        dummy.position.set(p.x + side.x * dir * dist, h * 0.5 - 0.1, p.z + side.z * dir * dist);
        dummy.scale.set(w, h, w);
        dummy.rotation.set(0, (i * 0.4) % Math.PI, 0);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);

        if (this.game.weather === 'night') {
          color.setHex(i % 3 === 0 ? 0x1e293b : i % 3 === 1 ? 0x1e1b4b : 0x0f172a);
        } else {
          color.setHex(i % 2 === 0 ? 0x64748b : 0x475569);
        }
        inst.setColorAt(i, color);
      }
      inst.computeBoundingSphere();
      this.scene.add(inst);
    } else {
      // Trees / Rocks / Cactuses using InstancedMesh
      const trunkGeo = new THREE.CylinderGeometry(0.35, 0.5, 3, 7);
      const trunkMat = new THREE.MeshStandardMaterial({
        color: isDesert ? 0x15803d : 0x78350f,
        roughness: 0.9,
      });
      const crownGeo = isMountain || isDesert
        ? new THREE.ConeGeometry(2.4, 5.5, 7)
        : new THREE.DodecahedronGeometry(2.3, 0);
      const crownMat = new THREE.MeshStandardMaterial({
        color: isDesert ? 0xb45309 : isRainbow ? 0xf472b6 : 0x16a34a,
        roughness: 0.8,
      });

      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
      const crowns = new THREE.InstancedMesh(crownGeo, crownMat, count);
      const tint = new THREE.Color();

      for (let i = 0; i < count; i++) {
        const t = (i / count + 0.015) % 1;
        const p = this.curve.getPointAt(t);
        const tang = this.curve.getTangentAt(t).normalize();
        const side = new THREE.Vector3().crossVectors(_up, tang).normalize();
        const dir = i % 2 === 0 ? 1 : -1;
        const dist = this.roadWidth * 0.5 + 8 + ((i * 3) % 18);
        const sc = 0.85 + ((i * 17) % 30) / 100;

        const px = p.x + side.x * dir * dist;
        const pz = p.z + side.z * dir * dist;

        dummy.position.set(px, 1.4 * sc, pz);
        dummy.scale.set(sc, sc, sc);
        dummy.rotation.set(0, i, 0);
        dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);

        dummy.position.set(px, (isMountain ? 4.2 : 3.8) * sc, pz);
        dummy.updateMatrix();
        crowns.setMatrixAt(i, dummy.matrix);

        if (isRainbow) {
          const rc = [0xf472b6, 0x38bdf8, 0xfacc15, 0x34d399, 0xa855f7][i % 5];
          tint.setHex(rc);
        } else if (isDesert) {
          tint.setHex(i % 2 === 0 ? 0xd97706 : 0xb45309);
        } else {
          tint.setHex(i % 2 === 0 ? 0x22c55e : 0x15803d);
        }
        crowns.setColorAt(i, tint);
      }

      trunks.computeBoundingSphere();
      crowns.computeBoundingSphere();
      this.scene.add(trunks, crowns);
    }
  }

  populateTrackItems() {
    const coinGeo = new THREE.CylinderGeometry(0.65, 0.65, 0.16, 16);
    coinGeo.rotateX(Math.PI / 2);
    const coinMat = new THREE.MeshStandardMaterial({
      color: this.game.biome === 'fruitland' ? 0xf97316 : 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.45,
      metalness: 0.8,
      roughness: 0.2,
    });

    const coinCount = this.game.mode === 'collect' ? 26 : 16;
    for (let i = 0; i < coinCount; i++) {
      const t = (0.06 + (i / coinCount) * 0.9) % 1;
      const p = this.curve.getPointAt(t);
      const tang = this.curve.getTangentAt(t).normalize();
      const side = new THREE.Vector3().crossVectors(_up, tang).normalize();
      const offset = ((i % 3) - 1) * (this.roadWidth * 0.24);

      const mesh = new THREE.Mesh(coinGeo, coinMat);
      mesh.position.set(p.x + side.x * offset, p.y + 0.95, p.z + side.z * offset);
      this.scene.add(mesh);
      this.collectibles.push({ mesh, active: true, respawn: 0 });
    }

    // Boost pads
    const padGeo = new THREE.PlaneGeometry(3.4, 5.2);
    const padMat = new THREE.MeshBasicMaterial({
      color: 0x06b6d4,
      transparent: true,
      opacity: 0.85,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    for (let i = 0; i < 4; i++) {
      const t = 0.18 + i * 0.22;
      const p = this.curve.getPointAt(t);
      const tang = this.curve.getTangentAt(t).normalize();
      const pad = new THREE.Mesh(padGeo, padMat);
      pad.position.set(p.x, p.y + 0.08, p.z);
      pad.rotation.x = -Math.PI / 2;
      pad.rotation.z = -Math.atan2(tang.x, tang.z);
      this.scene.add(pad);
      this.boostPads.push({ pos: p.clone() });
    }

    // Cones / obstacles for offroad or junior
    if (this.game.mode === 'offroad' || this.game.ageGroup === '6-9') {
      const coneGeo = new THREE.ConeGeometry(0.55, 1.3, 10);
      const coneMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5 });
      for (let i = 0; i < 10; i++) {
        const t = 0.12 + i * 0.085;
        const p = this.curve.getPointAt(t % 1);
        const tang = this.curve.getTangentAt(t % 1).normalize();
        const side = new THREE.Vector3().crossVectors(_up, tang).normalize();
        const offset = (i % 2 === 0 ? 1 : -1) * (this.roadWidth * 0.3);
        const cone = new THREE.Mesh(coneGeo, coneMat);
        cone.position.set(p.x + side.x * offset, p.y + 0.65, p.z + side.z * offset);
        this.scene.add(cone);
        this.obstacles.push({ mesh: cone, pos: cone.position.clone() });
      }
    }
  }

  buildHighwayTrack() {
    this.roadWidth = 18;
    const roadTex = makeRoadTexture('highway', this.game.palette);
    roadTex.repeat.set(2, 160);
    roadTex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();

    const highwayGeo = new THREE.PlaneGeometry(this.roadWidth, 4000);
    const highwayMat = new THREE.MeshStandardMaterial({
      map: roadTex,
      roughness: 0.65,
      metalness: 0.1,
    });
    this.highwayMesh = new THREE.Mesh(highwayGeo, highwayMat);
    this.highwayMesh.rotation.x = -Math.PI / 2;
    this.highwayMesh.position.set(0, 0.03, -1600);
    this.highwayMesh.receiveShadow = true;
    this.scene.add(this.highwayMesh);

    // Roadside barriers & poles
    const postGeo = new THREE.BoxGeometry(0.4, 3.2, 0.4);
    const postMat = new THREE.MeshStandardMaterial({ color: 0x334155 });
    const inst = new THREE.InstancedMesh(postGeo, postMat, 120);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 120; i++) {
      const z = 40 - i * 32;
      const side = i % 2 === 0 ? -10.5 : 10.5;
      dummy.position.set(side, 1.6, z);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.computeBoundingSphere();
    this.scene.add(inst);

    // Coins on highway
    const coinGeo = new THREE.CylinderGeometry(0.65, 0.65, 0.16, 16);
    coinGeo.rotateX(Math.PI / 2);
    const coinMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 0.5 });
    for (let i = 0; i < 24; i++) {
      const m = new THREE.Mesh(coinGeo, coinMat);
      const laneX = [-5.5, -1.8, 1.8, 5.5][i % 4];
      m.position.set(laneX, 0.95, -80 - i * 95);
      this.scene.add(m);
      this.collectibles.push({ mesh: m, active: true, respawn: 0 });
    }
  }

  spawnPlayerAndAI() {
    const { garage } = getState();
    this.player.mesh = createProceduralCar({
      style: this.game.carStyle,
      garage,
      castShadow: !this.isSoftwareGl,
    });
    this.scene.add(this.player.mesh);

    if (this.game.mode === 'traffic') {
      this.player.pos.set(0, 0, 0);
      this.player.heading = 0;

      const trafficColors = ['#ef4444', '#f59e0b', '#10b981', '#a855f7', '#ec4899', '#e2e8f0'];
      const lanes = [-6, -2, 2, 6];
      for (let i = 0; i < this.game.aiCount; i++) {
        const mesh = createProceduralCar({
          style: i % 3 === 0 ? 'muscle' : 'rally',
          overrideColor: trafficColors[i % trafficColors.length],
          castShadow: false,
        });
        const laneX = lanes[i % lanes.length];
        const z = -65 - i * 62;
        mesh.position.set(laneX, 0, z);
        this.scene.add(mesh);
        this.aiCars.push({
          mesh,
          laneX,
          z,
          speed: 24 + (i % 4) * 5,
        });
      }
    } else {
      const startPt = this.curve.getPointAt(0);
      const startTang = this.curve.getTangentAt(0).normalize();
      const startAngle = Math.atan2(-startTang.x, -startTang.z);

      this.player.pos.copy(startPt);
      this.player.heading = startAngle;
      this.player.mesh.position.copy(startPt);
      this.player.mesh.rotation.y = startAngle;

      const aiColors = ['#ef4444', '#f59e0b', '#10b981', '#a855f7', '#06b6d4'];
      for (let i = 0; i < this.game.aiCount; i++) {
        const tStart = (0.012 + i * 0.01) % 1;
        const p = this.curve.getPointAt(tStart);
        const tang = this.curve.getTangentAt(tStart).normalize();
        const side = new THREE.Vector3().crossVectors(_up, tang).normalize();
        const lateralOffset = (i % 2 === 0 ? -1 : 1) * 3.2;

        const mesh = createProceduralCar({
          style: this.game.carStyle,
          overrideColor: aiColors[i % aiColors.length],
          castShadow: false,
        });
        this.scene.add(mesh);

        this.aiCars.push({
          mesh,
          t: tStart,
          lap: 1,
          lateralOffset,
          speed: (this.game.topSpeed * (0.72 + (i % 3) * 0.06)) / this.trackLength,
        });
      }
    }
  }

  buildWeatherParticles() {
    if (this.game.weather !== 'rain' && this.game.weather !== 'snow' && this.game.weather !== 'sandstorm') {
      return;
    }
    const count = this.isSoftwareGl ? 220 : 600;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 110;
      positions[i * 3 + 1] = Math.random() * 35;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 110;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: this.game.weather === 'sandstorm' ? 0xf59e0b : 0xe2e8f0,
      size: this.game.weather === 'snow' ? 0.45 : 0.25,
      transparent: true,
      opacity: 0.72,
    });
    this.weatherPoints = new THREE.Points(geo, mat);
    this.scene.add(this.weatherPoints);
  }

  bindInputListeners() {
    this._onKeyDown = (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      if (e.code === 'KeyW' || e.code === 'ArrowUp') this.input.up = true;
      if (e.code === 'KeyS' || e.code === 'ArrowDown') this.input.down = true;
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') this.input.left = true;
      if (e.code === 'KeyD' || e.code === 'ArrowRight') this.input.right = true;
      if (e.code === 'Space') this.input.handbrake = true;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.input.nitro = true;
      if (e.code === 'KeyC' && !e.repeat) this.cycleCamera();
      if (e.code === 'Escape' && this.started && !this.finished && this.callbacks.onEscape) {
        this.callbacks.onEscape();
      }
    };

    this._onKeyUp = (e) => {
      if (e.code === 'KeyW' || e.code === 'ArrowUp') this.input.up = false;
      if (e.code === 'KeyS' || e.code === 'ArrowDown') this.input.down = false;
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') this.input.left = false;
      if (e.code === 'KeyD' || e.code === 'ArrowRight') this.input.right = false;
      if (e.code === 'Space') this.input.handbrake = false;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.input.nitro = false;
    };

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
  }

  setInput(key, val) {
    this.input[key] = Boolean(val);
  }

  cycleCamera() {
    this.cameraMode = (this.cameraMode + 1) % 4;
    const names = ['Orqa kamera', 'Yaqin kamera', 'Kapot kamerasi', 'Yuqori kamera'];
    if (this.callbacks.onEventBanner) {
      this.callbacks.onEventBanner(names[this.cameraMode]);
    }
  }

  start() {
    this.started = true;
    this.paused = false;
    soundEngine.startRaceAudio(this.game.ageGroup === '3-5');
  }

  setPaused(val) {
    this.paused = Boolean(val);
    if (this.paused) {
      soundEngine.stopRaceAudio();
    } else if (this.started && !this.finished) {
      soundEngine.startRaceAudio(this.game.ageGroup === '3-5');
    }
  }

  resize() {
    if (!this.mountEl || !this.renderer || this.destroyed) return;
    const w = Math.max(this.mountEl.clientWidth, 300);
    const h = Math.max(this.mountEl.clientHeight, 220);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  findClosestTrackT(pos) {
    let bestT = this.player.trackT;
    let bestDistSq = Infinity;
    const samples = 48;
    const windowRadius = 0.14;
    for (let i = -samples / 2; i <= samples / 2; i++) {
      let t = (this.player.trackT + (i / samples) * windowRadius) % 1;
      if (t < 0) t += 1;
      this.curve.getPointAt(t, _v1);
      const dSq = _v1.distanceToSquared(pos);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestT = t;
      }
    }
    // Global fallback if off-track far
    if (bestDistSq > 900) {
      for (let i = 0; i < 60; i++) {
        const t = i / 60;
        this.curve.getPointAt(t, _v1);
        const dSq = _v1.distanceToSquared(pos);
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestT = t;
        }
      }
    }
    return { t: bestT, dist: Math.sqrt(bestDistSq) };
  }

  updatePhysics(dt) {
    const p = this.player;
    const maxSpeed = this.game.topSpeed;
    const accelRate = this.game.ageGroup === '3-5' ? 28 : 42;
    const brakeRate = 55;

    const usingNitro = this.input.nitro && p.nitro > 4 && p.speed > 5;
    if (usingNitro) {
      p.nitro = Math.max(0, p.nitro - dt * 28);
      if (Math.random() < 0.15) soundEngine.playNitro();
    } else {
      p.nitro = Math.min(100, p.nitro + dt * 10);
    }

    if (p.boostTimer > 0) p.boostTimer -= dt;

    const effectiveMax = maxSpeed * (usingNitro || p.boostTimer > 0 ? 1.32 : 1.0);

    if (this.input.up) {
      p.speed += accelRate * (usingNitro ? 1.55 : 1) * dt;
    } else if (this.input.down) {
      if (p.speed > 2) {
        p.speed -= brakeRate * dt;
      } else {
        p.speed -= accelRate * 0.55 * dt;
      }
    } else {
      p.speed *= Math.exp(-1.15 * dt);
    }

    if (this.input.handbrake && Math.abs(p.speed) > 10) {
      p.speed *= Math.exp(-1.6 * dt);
      if (Math.random() < 0.08) soundEngine.playBrakeScreech();
    }

    p.speed = THREE.MathUtils.clamp(p.speed, -maxSpeed * 0.35, effectiveMax);

    // Steering
    const steerInput = (this.input.left ? 1 : 0) - (this.input.right ? 1 : 0);
    p.steerAngle = THREE.MathUtils.damp(p.steerAngle, steerInput * 0.45, 10, dt);

    const speedFactor = THREE.MathUtils.clamp(Math.abs(p.speed) / 18, 0.15, 1.1);
    const turnRate = (this.input.handbrake ? 2.65 : 1.85) * speedFactor * (p.speed >= 0 ? 1 : -1);
    p.heading += steerInput * turnRate * dt;

    // Drift slip angle
    const targetSlip = this.input.handbrake && Math.abs(p.speed) > 14 ? steerInput * 0.36 : steerInput * 0.08;
    p.driftSlip = THREE.MathUtils.damp(p.driftSlip, targetSlip, 7, dt);

    if ((this.input.handbrake || Math.abs(p.driftSlip) > 0.2) && Math.abs(p.speed) > 18) {
      const gained = Math.round(Math.abs(p.speed) * dt * 2.2);
      p.driftPoints += gained;
      p.score += gained;
    }

    // Forward movement
    const moveAngle = p.heading - p.driftSlip * 0.35;
    const vx = -Math.sin(moveAngle) * p.speed;
    const vz = -Math.cos(moveAngle) * p.speed;

    p.pos.x += vx * dt;
    p.pos.z += vz * dt;
    p.distance += Math.abs(p.speed) * dt;

    if (this.game.mode === 'traffic') {
      // Clamp within 4-lane highway
      const limitX = this.roadWidth * 0.5 - 1.4;
      if (p.pos.x < -limitX) {
        p.pos.x = -limitX;
        p.heading = THREE.MathUtils.damp(p.heading, 0, 8, dt);
      } else if (p.pos.x > limitX) {
        p.pos.x = limitX;
        p.heading = THREE.MathUtils.damp(p.heading, 0, 8, dt);
      }
      p.heading = THREE.MathUtils.clamp(p.heading, -0.55, 0.55);
      p.heading = THREE.MathUtils.damp(p.heading, 0, 1.6, dt);

      // Scroll highway texture illusion by resetting z periodically
      if (this.highwayMesh) {
        this.highwayMesh.position.z = p.pos.z - 1600;
      }

      if (p.distance >= (this.game.targetDistance || 1500)) {
        this.finishRace(1);
      }
    } else {
      const { t, dist } = this.findClosestTrackT(p.pos);
      const prevT = p.trackT;
      p.trackT = t;

      // Track terrain Y height + gentle assist for kids or boundary barrier
      this.curve.getPointAt(t, _v1);
      this.curve.getTangentAt(t, _tangent).normalize();
      p.pos.y = THREE.MathUtils.damp(p.pos.y, _v1.y, 12, dt);

      const maxEdge = this.roadWidth * 0.5 + 1.2;
      if (dist > maxEdge) {
        // Gentle bounce / guide back onto track
        _v2.subVectors(_v1, p.pos).setY(0).normalize();
        p.pos.x += _v2.x * (dist - maxEdge) * 0.6;
        p.pos.z += _v2.z * (dist - maxEdge) * 0.6;
        p.speed *= 0.96;
      }

      if (this.game.steeringAssist > 0.3 && Math.abs(p.speed) > 4) {
        const idealHeading = Math.atan2(-_tangent.x, -_tangent.z);
        let diff = idealHeading - p.heading;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        p.heading += diff * this.game.steeringAssist * dt * 1.4;
      }

      // Quarter-lap checkpoint validation
      if (t > 0.2 && t < 0.35) p.checkpointMask |= 1;
      if (t > 0.45 && t < 0.65) p.checkpointMask |= 2;
      if (t > 0.7 && t < 0.88) p.checkpointMask |= 4;

      if (prevT > 0.85 && t < 0.15 && (p.checkpointMask & 7) === 7) {
        p.checkpointMask = 0;
        p.lap += 1;
        p.score += 250;
        if (p.lap > this.game.laps) {
          this.finishRace(this.computeRank());
        } else if (this.callbacks.onEventBanner) {
          this.callbacks.onEventBanner(`${p.lap}-aylana!`);
        }
      }
    }

    // Update car visual transform & spinning wheels
    p.mesh.position.copy(p.pos);
    p.mesh.rotation.y = p.heading + p.driftSlip;
    p.mesh.rotation.z = THREE.MathUtils.damp(p.mesh.rotation.z, -steerInput * 0.045, 8, dt);

    const { wheels, frontPivots, flames, tailMat } = p.mesh.userData;
    wheels.forEach((w) => {
      w.rotation.x -= p.speed * dt * 1.6;
    });
    frontPivots.forEach((fp) => {
      fp.rotation.y = p.steerAngle;
    });
    flames.forEach((f) => {
      f.visible = usingNitro || p.boostTimer > 0;
      if (f.visible) {
        f.scale.y = 0.8 + Math.random() * 0.5;
      }
    });
    if (tailMat) {
      tailMat.emissiveIntensity = this.input.down || this.input.handbrake ? 3.5 : 1.3;
    }

    // Check collectibles
    for (let i = 0; i < this.collectibles.length; i++) {
      const c = this.collectibles[i];
      if (!c.active) continue;
      c.mesh.rotation.y += dt * 3;
      if (c.mesh.position.distanceToSquared(p.pos) < 8.5) {
        c.active = false;
        c.mesh.visible = false;
        p.coinsCollected += 5;
        p.score += 60;
        soundEngine.playCoin();

        if (this.game.mode === 'collect') {
          const collectedCount = Math.round(p.coinsCollected / 5);
          if (collectedCount >= (this.game.targetCount || 12)) {
            this.finishRace(1);
          }
        }
      }
    }

    // Check boost pads
    for (let i = 0; i < this.boostPads.length; i++) {
      if (this.boostPads[i].pos.distanceToSquared(p.pos) < 12) {
        p.boostTimer = 1.6;
        p.speed = Math.max(p.speed, this.game.topSpeed * 1.25);
        soundEngine.playNitro();
      }
    }

    // Check obstacles
    for (let i = 0; i < this.obstacles.length; i++) {
      const ob = this.obstacles[i];
      if (ob.pos.distanceToSquared(p.pos) < 5.5) {
        p.speed *= 0.6;
        ob.pos.y = -50;
        ob.mesh.visible = false;
        soundEngine.playCollision();
      }
    }

    soundEngine.updateEngine(Math.abs(p.speed) / this.game.topSpeed, usingNitro || p.boostTimer > 0);
  }

  updateAI(dt) {
    if (this.game.mode === 'traffic') {
      this.aiCars.forEach((ai) => {
        ai.z -= ai.speed * dt;
        // Recycle ahead of player
        if (ai.z > this.player.pos.z + 35) {
          ai.z = this.player.pos.z - 220 - Math.random() * 140;
          this.player.score += 45;
        }
        ai.mesh.position.set(ai.laneX, 0, ai.z);

        if (ai.mesh.position.distanceToSquared(this.player.pos) < 7.2) {
          this.player.speed *= 0.45;
          ai.z -= 28;
          soundEngine.playCollision();
          if (this.callbacks.onEventBanner) {
            this.callbacks.onEventBanner('Ehtiyot bo‘ling!');
          }
        }
      });
      return;
    }

    this.aiCars.forEach((ai) => {
      ai.t += ai.speed * dt;
      if (ai.t >= 1) {
        ai.t -= 1;
        ai.lap += 1;
      }
      this.curve.getPointAt(ai.t, _v1);
      this.curve.getTangentAt(ai.t, _tangent).normalize();
      _normal.crossVectors(_up, _tangent).normalize();

      ai.mesh.position.set(
        _v1.x + _normal.x * ai.lateralOffset,
        _v1.y,
        _v1.z + _normal.z * ai.lateralOffset
      );
      ai.mesh.rotation.y = Math.atan2(-_tangent.x, -_tangent.z);

      ai.mesh.userData.wheels.forEach((w) => {
        w.rotation.x -= dt * 18;
      });
    });
  }

  computeRank() {
    if (this.game.mode === 'traffic' || this.game.mode === 'collect') return 1;
    const playerProgress = (this.player.lap - 1) + this.player.trackT;
    let rank = 1;
    this.aiCars.forEach((ai) => {
      const aiProgress = (ai.lap - 1) + ai.t;
      if (aiProgress > playerProgress) rank += 1;
    });
    return rank;
  }

  updateCamera(dt) {
    const p = this.player;
    const speedRatio = Math.min(Math.abs(p.speed) / this.game.topSpeed, 1.3);
    const targetFov = 60 + speedRatio * 14;
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5, dt);
    this.camera.updateProjectionMatrix();

    const forwardX = -Math.sin(p.heading);
    const forwardZ = -Math.cos(p.heading);

    if (this.cameraMode === 0) {
      // Chase cam
      _v1.set(p.pos.x - forwardX * 9.5, p.pos.y + 4.2, p.pos.z - forwardZ * 9.5);
      _v2.set(p.pos.x + forwardX * 8, p.pos.y + 1.2, p.pos.z + forwardZ * 8);
    } else if (this.cameraMode === 1) {
      // Close action cam
      _v1.set(p.pos.x - forwardX * 6.5, p.pos.y + 2.4, p.pos.z - forwardZ * 6.5);
      _v2.set(p.pos.x + forwardX * 10, p.pos.y + 0.9, p.pos.z + forwardZ * 10);
    } else if (this.cameraMode === 2) {
      // Hood / cockpit view
      _v1.set(p.pos.x + forwardX * 0.4, p.pos.y + 1.65, p.pos.z + forwardZ * 0.4);
      _v2.set(p.pos.x + forwardX * 18, p.pos.y + 1.2, p.pos.z + forwardZ * 18);
    } else {
      // Elevated broadcast cam
      _v1.set(p.pos.x - forwardX * 14, p.pos.y + 11.5, p.pos.z - forwardZ * 14);
      _v2.set(p.pos.x + forwardX * 6, p.pos.y + 0.5, p.pos.z + forwardZ * 6);
    }

    if (dt >= 1) {
      this.camera.position.copy(_v1);
    } else {
      this.camera.position.lerp(_v1, 1 - Math.exp(-8.5 * dt));
    }
    this.camera.lookAt(_v2);
  }

  updateWeather(dt) {
    if (!this.weatherPoints) return;
    this.weatherPoints.position.set(this.player.pos.x, 0, this.player.pos.z);
    const attr = this.weatherPoints.geometry.getAttribute('position');
    const fallSpeed = this.game.weather === 'rain' ? 32 : this.game.weather === 'snow' ? 6 : 12;
    for (let i = 0; i < attr.count; i++) {
      let y = attr.getY(i) - fallSpeed * dt;
      if (y < 0) y = 34;
      attr.setY(i, y);
    }
    attr.needsUpdate = true;
  }

  finishRace(rank) {
    if (this.finished) return;
    this.finished = true;
    soundEngine.stopRaceAudio();
    soundEngine.playFinishFanfare(rank === 1);

    const timeBonus = Math.max(0, Math.round(350 - this.elapsed * 2));
    const rankBonus = rank === 1 ? 400 : rank === 2 ? 220 : 100;
    const totalScore = Math.round(this.player.score + timeBonus + rankBonus);
    const totalCoins = this.game.rewardCoins + this.player.coinsCollected + (rank === 1 ? 25 : 0);

    if (this.callbacks.onFinish) {
      this.callbacks.onFinish({
        rank,
        elapsed: this.elapsed,
        score: totalScore,
        coinsEarned: totalCoins,
      });
    }
  }

  afterDraw(cb) {
    const gl = this.renderer.getContext();
    const sync = gl.fenceSync && gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.destroyed) return;
      const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  tick = () => {
    if (this.destroyed) return;
    const dt = Math.min(this.clock.getDelta(), 0.06);

    if (this.started && !this.paused && !this.finished) {
      this.elapsed += dt;
      this.updatePhysics(dt);
      this.updateAI(dt);
      this.updateWeather(dt);
      this.updateCamera(dt);

      if (this.callbacks.onHudUpdate) {
        const kmh = Math.round(Math.abs(this.player.speed) * 2.8);
        this.callbacks.onHudUpdate({
          speedKmh: kmh,
          rpmRatio: Math.min(Math.abs(this.player.speed) / this.game.topSpeed, 1),
          nitro: this.player.nitro,
          elapsed: this.elapsed,
          lap: Math.min(this.player.lap, this.game.laps),
          totalLaps: this.game.laps,
          rank: this.computeRank(),
          totalRacers: this.game.aiCount + 1,
          coins: this.player.coinsCollected,
          score: Math.round(this.player.score),
          distance: Math.round(this.player.distance),
          targetDistance: this.game.targetDistance || 0,
          collectedCount: Math.round(this.player.coinsCollected / 5),
          targetCount: this.game.targetCount || 0,
        });
      }
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  dispose() {
    this.destroyed = true;
    soundEngine.stopRaceAudio();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);

    if (this.scene) {
      this.scene.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });
    }
    if (this.envRT) this.envRT.dispose();
    if (this.renderer) this.renderer.dispose();
  }
}
