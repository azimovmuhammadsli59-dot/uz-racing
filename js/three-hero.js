import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createProceduralCar } from './car-builder.js';
import { getState } from './storage.js';

export function detectSoftwareWebGL() {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class CarShowcase3D {
  constructor(mountEl, { interactiveDrag = false } = {}) {
    this.mountEl = mountEl;
    this.interactiveDrag = interactiveDrag;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.frameId = 0;
    this.destroyed = false;
    this.yaw = 0.55;
    this.targetYaw = 0.55;
    this.isDragging = false;
    this.lastX = 0;
    this.carGroup = null;

    this.init();
  }

  init() {
    if (!this.mountEl) return;
    const w = Math.max(this.mountEl.clientWidth, 280);
    const h = Math.max(this.mountEl.clientHeight, 240);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x090e1f);
    this.scene.fog = new THREE.Fog(0x090e1f, 8, 22);

    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 100);
    this.camera.position.set(0, 2.25, 6.2);
    this.camera.lookAt(0, 0.7, 0);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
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

    // Three-point studio lighting
    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.75);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.8);
    keyLight.position.set(5, 8, 5);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.1);
    rimLight.position.set(-5, 4, -5);
    this.scene.add(rimLight);

    // Showroom turntable platform
    const platform = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 3.4, 0.16, 48),
      new THREE.MeshStandardMaterial({
        color: 0x111827,
        metalness: 0.7,
        roughness: 0.25,
      })
    );
    platform.position.y = -0.08;
    platform.receiveShadow = true;
    this.scene.add(platform);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(3.05, 3.16, 48),
      new THREE.MeshBasicMaterial({ color: 0x06b6d4, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.01;
    this.scene.add(ring);

    this.rebuildCar();

    if (this.interactiveDrag) {
      const dom = this.renderer.domElement;
      dom.style.cursor = 'grab';
      this._onDown = (e) => {
        this.isDragging = true;
        this.lastX = e.clientX || (e.touches && e.touches[0].clientX) || 0;
        dom.style.cursor = 'grabbing';
      };
      this._onMove = (e) => {
        if (!this.isDragging) return;
        const cx = e.clientX || (e.touches && e.touches[0].clientX) || 0;
        const dx = cx - this.lastX;
        this.lastX = cx;
        this.targetYaw += dx * 0.012;
      };
      this._onUp = () => {
        this.isDragging = false;
        dom.style.cursor = 'grab';
      };
      dom.addEventListener('pointerdown', this._onDown);
      window.addEventListener('pointermove', this._onMove);
      window.addEventListener('pointerup', this._onUp);
    }

    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);

    this.clock = new THREE.Clock();
    this.tick();
  }

  rebuildCar() {
    if (this.carGroup) {
      this.scene.remove(this.carGroup);
    }
    const { garage } = getState();
    this.carGroup = createProceduralCar({
      style: 'hypercar',
      garage,
      castShadow: !this.isSoftwareGl,
    });
    this.scene.add(this.carGroup);
  }

  resize() {
    if (!this.mountEl || !this.renderer || this.destroyed) return;
    const w = Math.max(this.mountEl.clientWidth, 240);
    const h = Math.max(this.mountEl.clientHeight, 200);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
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
    const dt = Math.min(this.clock.getDelta(), 0.1);
    if (!this.isDragging) {
      this.targetYaw += dt * 0.35;
    }
    this.yaw = THREE.MathUtils.damp(this.yaw, this.targetYaw, 6, dt);
    if (this.carGroup) {
      this.carGroup.rotation.y = this.yaw;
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
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this._onResize);
    if (this.interactiveDrag) {
      window.removeEventListener('pointermove', this._onMove);
      window.removeEventListener('pointerup', this._onUp);
    }
    if (this.envRT) this.envRT.dispose();
    if (this.renderer) {
      this.renderer.dispose();
    }
  }
}
