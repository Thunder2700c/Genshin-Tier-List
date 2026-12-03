import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const MODEL_PATH = 'assets/models/geo-404.glb';
const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ==========================================================================
   1. TELEMETRY & NAVIGATION CONTROLS
   ========================================================================== */
function initTelemetry() {
  const pathPill = document.getElementById('brokenPathPill');
  const coordReadout = document.getElementById('coordReadout');
  const goBackBtn = document.getElementById('goBackBtn');
  const paimonImg = document.getElementById('paimonImg');
  const geoSigilImg = document.getElementById('geoSigilImg');

  // Show the actual broken route the visitor hit
  const currentPath = window.location.pathname || '/unknown';
  if (pathPill) {
    pathPill.textContent = currentPath;
    pathPill.title = currentPath;
  }

  // Generate deterministic Teyvat-style coordinate hash from the broken URL
  let hash = 0;
  for (let i = 0; i < currentPath.length; i++) {
    hash = (hash * 31 + currentPath.charCodeAt(i)) % 9999;
  }
  if (coordReadout) {
    coordReadout.textContent = `SECTOR: LIYUE-${String(Math.abs(hash)).padStart(4, '0')}`;
  }

  // Back button fallback to homepage if no history
  if (goBackBtn) {
    goBackBtn.addEventListener('click', () => {
      if (window.history.length > 1) {
        window.history.back();
      } else {
        window.location.href = 'index.html';
      }
    });
  }

  // Cleanly hide optional 2D image layers if the user hasn't dropped them in yet
  if (paimonImg) {
    paimonImg.addEventListener('error', () => {
      paimonImg.style.display = 'none';
      paimonImg.parentElement?.classList.add('is-missing');
    });
  }

  if (geoSigilImg) {
    geoSigilImg.addEventListener('error', () => {
      geoSigilImg.style.display = 'none';
    });
  }
}

/* ==========================================================================
   2. HOMEPAGE-MATCHED GSAP CUSTOM CURSOR & SPATIAL INTERACTIONS
   ========================================================================== */
function initSmoothCursor() {
  if (typeof window.gsap === 'undefined') return;
  if (window.matchMedia('(pointer: coarse)').matches) return;

  const cursor = document.querySelector('.cursor');
  const follower = document.querySelector('.cursor-follower');
  if (!cursor || !follower) return;

  const xTo = gsap.quickTo(cursor, 'x', { duration: 0.1, ease: 'power3.out' });
  const yTo = gsap.quickTo(cursor, 'y', { duration: 0.1, ease: 'power3.out' });
  const fxTo = gsap.quickTo(follower, 'x', { duration: 0.35, ease: 'power3.out' });
  const fyTo = gsap.quickTo(follower, 'y', { duration: 0.35, ease: 'power3.out' });

  window.addEventListener('mousemove', (e) => {
    xTo(e.clientX);
    yTo(e.clientY);
    fxTo(e.clientX);
    fyTo(e.clientY);
  });

  const interactiveTargets = document.querySelectorAll('a, button, .warp-tile, .three-canvas-mount');
  interactiveTargets.forEach((el) => {
    el.addEventListener('mouseenter', () => follower.classList.add('is-active'));
    el.addEventListener('mouseleave', () => follower.classList.remove('is-active'));
  });
}

function initSpatialEffects() {
  // Cursor specular spotlight on every Bento Warp Tile
  const tiles = document.querySelectorAll('.warp-tile');
  tiles.forEach((tile) => {
    tile.addEventListener('mousemove', (e) => {
      const rect = tile.getBoundingClientRect();
      tile.style.setProperty('--mouse-x', `${e.clientX - rect.left}px`);
      tile.style.setProperty('--mouse-y', `${e.clientY - rect.top}px`);
    });
  });

  // Subtle parallax depth on the giant outlined "404" backdrop
  const backdrop404 = document.getElementById('backdrop404');
  if (backdrop404 && !REDUCED_MOTION && typeof window.gsap !== 'undefined') {
    const pxTo = gsap.quickTo(backdrop404, 'x', { duration: 0.8, ease: 'power2.out' });
    const pyTo = gsap.quickTo(backdrop404, 'y', { duration: 0.8, ease: 'power2.out' });

    window.addEventListener('mousemove', (e) => {
      const nx = (e.clientX / window.innerWidth - 0.5) * -36;
      const ny = (e.clientY / window.innerHeight - 0.5) * -24;
      pxTo(nx);
      pyTo(ny);
    });
  }

  // Smooth staggered entrance for editorial elements
  if (typeof window.gsap !== 'undefined' && !REDUCED_MOTION) {
    gsap.from('.system-bar, .hero-label-wrap, .hero-main-title, .hero-lead, .paimon-hud-strip, .warp-action-row, .warp-tile, .geo-stage-card', {
      y: 20,
      opacity: 0,
      duration: 0.75,
      stagger: 0.055,
      ease: 'power3.out',
      clearProps: 'transform,opacity'
    });
  }
}

/* ==========================================================================
   3. THREE.JS GEO 3D STAGE (REAL .GLB LOADER — ZERO DUMMY GEOMETRY)
   ========================================================================== */
function initGeo3DStage() {
  const mount = document.getElementById('threeMount');
  const overlay = document.getElementById('stageOverlay');
  const overlayTitle = document.getElementById('overlayTitle');
  const overlayDesc = document.getElementById('overlayDesc');
  const loadBarTrack = document.getElementById('loadBarTrack');
  const loadBarFill = document.getElementById('loadBarFill');
  const statusTag = document.getElementById('modelStatusTag');
  const resonanceWave = document.getElementById('resonanceWave');

  const btnAutoRotate = document.getElementById('btnAutoRotate');
  const btnResonance = document.getElementById('btnResonance');
  const btnResetCam = document.getElementById('btnResetCam');

  if (!mount) return;

  // Scene & Transparent Renderer
  const scene = new THREE.Scene();

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance'
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(mount.clientWidth, mount.clientHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  mount.appendChild(renderer.domElement);

  // Studio PBR Reflections so gold/metallic Geo trims shine cleanly
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.75;

  // Camera
  const defaultCamPos = new THREE.Vector3(0, 0.35, 4.2);
  const camera = new THREE.PerspectiveCamera(
    40,
    mount.clientWidth / Math.max(mount.clientHeight, 1),
    0.1,
    100
  );
  camera.position.copy(defaultCamPos);

  // Orbit Controls
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.enablePan = false;
  controls.minDistance = 2.0;
  controls.maxDistance = 8.0;
  controls.autoRotate = !REDUCED_MOTION;
  controls.autoRotateSpeed = 1.4;

  // Genshin Geo Studio Lighting Rig
  const hemiLight = new THREE.HemisphereLight(0xfff4d6, 0x0b1224, 1.1);
  scene.add(hemiLight);

  const geoKeyLight = new THREE.DirectionalLight(0xffcf5c, 2.8);
  geoKeyLight.position.set(4, 6, 5);
  scene.add(geoKeyLight);

  const abyssRimLight = new THREE.DirectionalLight(0x38bdf8, 1.5);
  abyssRimLight.position.set(-5, 2, -4);
  scene.add(abyssRimLight);

  const geoPulseLight = new THREE.PointLight(0xf59e0b, 1.6, 12);
  geoPulseLight.position.set(0, 0.5, 2.2);
  scene.add(geoPulseLight);

  // Pivot group for loaded .glb model
  const modelPivot = new THREE.Group();
  scene.add(modelPivot);

  let mixer = null;
  let loadedModel = null;
  let resonanceIntensity = 0;

  // Pointer-reactive dynamic light shift
  const pointerTarget = { x: 0, y: 0 };
  mount.addEventListener('mousemove', (e) => {
    const rect = mount.getBoundingClientRect();
    pointerTarget.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointerTarget.y = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
  });

  // Load Real User .GLB Asset (with Draco decompression support)
  const loader = new GLTFLoader();
  const dracoLoader = new DRACOLoader();
  dracoLoader.setDecoderPath('https://unpkg.com/three@0.164.1/examples/jsm/libs/draco/');
  loader.setDRACOLoader(dracoLoader);

  loader.load(
    MODEL_PATH,
    (gltf) => {
      loadedModel = gltf.scene;

      // Auto-center and normalize scale for ANY downloaded .glb asset
      const box = new THREE.Box3().setFromObject(loadedModel);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z) || 1;
      const normalizedScale = 2.45 / maxDim;

      loadedModel.scale.setScalar(normalizedScale);
      loadedModel.position.sub(center.multiplyScalar(normalizedScale));

      modelPivot.add(loadedModel);

      // Play embedded animation clip if the .glb includes one (e.g. idle/Geo pose animation)
      if (gltf.animations && gltf.animations.length > 0) {
        mixer = new THREE.AnimationMixer(loadedModel);
        const action = mixer.clipAction(gltf.animations[0]);
        action.play();
      }

      if (statusTag) statusTag.textContent = 'RESONANCE ACTIVE';
      if (overlay) overlay.classList.add('is-hidden');

      // Subtle scale-in entrance
      if (typeof window.gsap !== 'undefined' && !REDUCED_MOTION) {
        gsap.from(modelPivot.scale, {
          x: 0.78,
          y: 0.78,
          z: 0.78,
          duration: 1.0,
          ease: 'power3.out'
        });
      }
    },
    (xhr) => {
      if (xhr.lengthComputable && loadBarFill) {
        const pct = Math.min(100, Math.round((xhr.loaded / xhr.total) * 100));
        loadBarFill.style.width = `${pct}%`;
        if (statusTag) statusTag.textContent = `LOADING ${pct}%`;
      }
    },
    () => {
      // Clean diagnostic prompt when user hasn't placed geo-404.glb yet (never creates dummy 3D shapes)
      if (statusTag) statusTag.textContent = 'AWAITING ASSET';
      if (overlayTitle) overlayTitle.textContent = '3D MODEL ASSET PENDING';
      if (overlayDesc) {
        overlayDesc.innerHTML =
          `Drop your Genshin 3D model at <code>${MODEL_PATH}</code> to activate the interactive Geo construct.`;
      }
      if (loadBarTrack) loadBarTrack.style.display = 'none';
    }
  );

  // Interactive Stage Controls
  if (btnAutoRotate) {
    if (REDUCED_MOTION) {
      btnAutoRotate.classList.remove('active');
      btnAutoRotate.textContent = 'ORBIT: OFF';
    }
    btnAutoRotate.addEventListener('click', () => {
      controls.autoRotate = !controls.autoRotate;
      btnAutoRotate.classList.toggle('active', controls.autoRotate);
      btnAutoRotate.textContent = controls.autoRotate ? 'ORBIT: ON' : 'ORBIT: OFF';
    });
  }

  if (btnResetCam) {
    btnResetCam.addEventListener('click', () => {
      if (typeof window.gsap !== 'undefined') {
        gsap.to(camera.position, {
          x: defaultCamPos.x,
          y: defaultCamPos.y,
          z: defaultCamPos.z,
          duration: 0.85,
          ease: 'power3.out'
        });
        gsap.to(controls.target, {
          x: 0,
          y: 0,
          z: 0,
          duration: 0.85,
          ease: 'power3.out'
        });
      } else {
        camera.position.copy(defaultCamPos);
        controls.target.set(0, 0, 0);
      }
    });
  }

  if (btnResonance) {
    btnResonance.addEventListener('click', () => {
      resonanceIntensity = 1.0;

      // Trigger golden CSS shockwave ring
      if (resonanceWave) {
        resonanceWave.classList.remove('is-pulsing');
        void resonanceWave.offsetWidth;
        resonanceWave.classList.add('is-pulsing');
      }

      // Micro FOV punch & model lift
      if (typeof window.gsap !== 'undefined' && !REDUCED_MOTION) {
        gsap.fromTo(
          modelPivot.rotation,
          { y: modelPivot.rotation.y },
          { y: modelPivot.rotation.y + Math.PI * 0.5, duration: 1.1, ease: 'power3.out' }
        );
      }
    });
  }

  // Responsive Resize Observer
  const resizeObserver = new ResizeObserver(() => {
    const width = mount.clientWidth;
    const height = Math.max(mount.clientHeight, 1);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
  });
  resizeObserver.observe(mount);

  // Render Loop
  const clock = new THREE.Clock();

  function animate() {
    requestAnimationFrame(animate);
    const delta = clock.getDelta();
    const elapsed = clock.getElapsedTime();

    if (mixer) mixer.update(delta);

    // Smooth levitation bobbing on loaded 3D model
    if (loadedModel && !REDUCED_MOTION) {
      modelPivot.position.y = Math.sin(elapsed * 1.45) * 0.1;
    }

    // Smooth cursor-tracking Geo light + Resonance decay
    geoPulseLight.position.x += (pointerTarget.x * 2.5 - geoPulseLight.position.x) * 0.06;
    geoPulseLight.position.y += (pointerTarget.y * 1.8 + 0.4 - geoPulseLight.position.y) * 0.06;

    if (resonanceIntensity > 0.005) {
      resonanceIntensity *= 0.93;
    } else {
      resonanceIntensity = 0;
    }
    geoPulseLight.intensity = 1.6 + resonanceIntensity * 9.5;
    geoKeyLight.intensity = 2.8 + resonanceIntensity * 3.5;

    controls.update();
    renderer.render(scene, camera);
  }

  animate();
}

/* ==========================================================================
   BOOT
   ========================================================================== */
document.addEventListener('DOMContentLoaded', () => {
  initTelemetry();
  initSmoothCursor();
  initSpatialEffects();
  initGeo3DStage();
});
