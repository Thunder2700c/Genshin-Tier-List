import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const MODEL_PATH = '/assets/models/geo-404.glb';
const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ==========================================================================
   1. CLEAN ASSET FALLBACKS & NAVIGATION
   ========================================================================== */
function initUI() {
  const btnGoBack = document.getElementById('btnGoBack');
  const paimonImg = document.getElementById('paimonImg');
  const paimonThumb = document.getElementById('paimonThumb');
  const geoSigil = document.getElementById('geoSigil');

  if (btnGoBack) {
    btnGoBack.addEventListener('click', () => {
      if (window.history.length > 1) {
        window.history.back();
      } else {
        window.location.href = '/';
      }
    });
  }

  // Silently hide optional 2D art if not uploaded yet (no broken icons)
  if (paimonImg) {
    paimonImg.addEventListener('error', () => {
      paimonThumb?.classList.add('is-hidden');
    });
  }

  if (geoSigil) {
    geoSigil.addEventListener('error', () => {
      geoSigil.style.display = 'none';
    });
  }
}

/* ==========================================================================
   2. CUSTOM CURSOR, MAGNETIC BUTTONS & ENTRANCE MOTION
   ========================================================================== */
function initInteractions() {
  if (typeof window.gsap === 'undefined') return;
  const isTouch = window.matchMedia('(pointer: coarse)').matches;

  // Custom Cursor
  if (!isTouch) {
    const cursor = document.querySelector('.cursor');
    const follower = document.querySelector('.cursor-follower');

    if (cursor && follower) {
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

      document.querySelectorAll('a, button, .three-mount').forEach((el) => {
        el.addEventListener('mouseenter', () => follower.classList.add('is-active'));
        el.addEventListener('mouseleave', () => follower.classList.remove('is-active'));
      });
    }

    // Subtle Magnetic Pull on Primary & Secondary Buttons
    if (!REDUCED_MOTION) {
      document.querySelectorAll('.magnetic').forEach((btn) => {
        const mx = gsap.quickTo(btn, 'x', { duration: 0.35, ease: 'power3.out' });
        const my = gsap.quickTo(btn, 'y', { duration: 0.35, ease: 'power3.out' });

        btn.addEventListener('mousemove', (e) => {
          const rect = btn.getBoundingClientRect();
          const dx = (e.clientX - rect.left - rect.width / 2) * 0.22;
          const dy = (e.clientY - rect.top - rect.height / 2) * 0.28;
          mx(dx);
          my(dy);
        });

        btn.addEventListener('mouseleave', () => {
          mx(0);
          my(0);
        });
      });

      // Gentle Parallax on the 404 Watermark
      const watermark = document.getElementById('stageWatermark');
      if (watermark) {
        const wx = gsap.quickTo(watermark, 'x', { duration: 0.9, ease: 'power2.out' });
        const wy = gsap.quickTo(watermark, 'y', { duration: 0.9, ease: 'power2.out' });

        window.addEventListener('mousemove', (e) => {
          const nx = (e.clientX / window.innerWidth - 0.5) * -28;
          const ny = (e.clientY / window.innerHeight - 0.5) * -18;
          wx(nx);
          wy(ny);
        });
      }
    }
  }

  // Clean Editorial Reveal
  if (!REDUCED_MOTION) {
    gsap.from('.top-header, .eyebrow, .display-heading, .lead-copy, .paimon-quote-block, .action-group, .tier-panel, .stage-dock', {
      y: 18,
      opacity: 0,
      duration: 0.8,
      stagger: 0.055,
      ease: 'power3.out',
      clearProps: 'transform,opacity'
    });
  }
}

/* ==========================================================================
   3. THREE.JS GEO 3D STAGE (ZERO DUMMY GEOMETRY + TIER-REACTIVE LIGHTING)
   ========================================================================== */
function initGeoStage() {
  const mount = document.getElementById('threeMount');
  const silentLoader = document.getElementById('silentLoader');
  const silentLoaderBar = document.getElementById('silentLoaderBar');
  const pulseRing = document.getElementById('geoPulseRing');

  const btnSpin = document.getElementById('btnSpin');
  const btnPulse = document.getElementById('btnPulse');
  const btnReset = document.getElementById('btnReset');

  if (!mount) return;

  const scene = new THREE.Scene();

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance'
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(mount.clientWidth, Math.max(mount.clientHeight, 1));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  mount.appendChild(renderer.domElement);

  // Subtle Studio PBR Environment
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.7;

  // Responsive Camera Framing per Device Class
  function getDefaultCamZ() {
    if (window.innerWidth >= 1366) return 4.6;
    if (window.innerWidth >= 768) return 4.1;
    return 3.85;
  }

  const camera = new THREE.PerspectiveCamera(
    38,
    mount.clientWidth / Math.max(mount.clientHeight, 1),
    0.1,
    100
  );
  camera.position.set(0, 0.3, getDefaultCamZ());

  // OrbitControls
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.enablePan = false;
  controls.minDistance = 2.1;
  controls.maxDistance = 7.8;
  controls.autoRotate = !REDUCED_MOTION;
  controls.autoRotateSpeed = 1.25;

  // Warm Geo Studio Lighting
  const hemiLight = new THREE.HemisphereLight(0xfff5de, 0x0b0b12, 1.05);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xf6c96b, 2.6);
  keyLight.position.set(4, 6, 5);
  scene.add(keyLight);

  const rimColorDefault = new THREE.Color('#e6b35a');
  const rimColorTarget = new THREE.Color('#e6b35a');
  const rimLight = new THREE.DirectionalLight(rimColorDefault, 1.7);
  rimLight.position.set(-5, 2.5, -4);
  scene.add(rimLight);

  const pulseLight = new THREE.PointLight(0xe6b35a, 1.4, 12);
  pulseLight.position.set(0, 0.4, 2.3);
  scene.add(pulseLight);

  // Hovering Tier Rows on Desktop/PC Shifts 3D Rim Light Hue Smoothly
  document.querySelectorAll('.tier-row[data-accent]').forEach((row) => {
    row.addEventListener('mouseenter', () => {
      rimColorTarget.set(row.dataset.accent);
    });
    row.addEventListener('mouseleave', () => {
      rimColorTarget.copy(rimColorDefault);
    });
  });

  // Model Pivot Group
  const modelPivot = new THREE.Group();
  scene.add(modelPivot);

  let mixer = null;
  let loadedModel = null;
  let pulseEnergy = 0;

  // Pointer-reactive light drift
  const pointer = { x: 0, y: 0 };
  window.addEventListener('mousemove', (e) => {
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.y = -((e.clientY / window.innerHeight) * 2 - 1);
  });

  // Load Real External .GLB Asset (Silent Fail if Not Dropped In Yet)
  const loader = new GLTFLoader();
  const dracoLoader = new DRACOLoader();
  dracoLoader.setDecoderPath('https://unpkg.com/three@0.164.1/examples/jsm/libs/draco/');
  loader.setDRACOLoader(dracoLoader);

  if (silentLoader) silentLoader.classList.add('is-loading');

  loader.load(
    MODEL_PATH,
    (gltf) => {
      loadedModel = gltf.scene;

      const box = new THREE.Box3().setFromObject(loadedModel);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z) || 1;
      const scale = 2.45 / maxDim;

      loadedModel.scale.setScalar(scale);
      loadedModel.position.sub(center.multiplyScalar(scale));
      modelPivot.add(loadedModel);

      if (gltf.animations && gltf.animations.length > 0) {
        mixer = new THREE.AnimationMixer(loadedModel);
        mixer.clipAction(gltf.animations[0]).play();
      }

      silentLoader?.classList.remove('is-loading');

      if (typeof window.gsap !== 'undefined' && !REDUCED_MOTION) {
        gsap.from(modelPivot.scale, {
          x: 0.82,
          y: 0.82,
          z: 0.82,
          duration: 1.0,
          ease: 'power3.out'
        });
      }
    },
    (xhr) => {
      if (xhr.lengthComputable && silentLoaderBar) {
        const pct = Math.min(100, Math.round((xhr.loaded / xhr.total) * 100));
        silentLoaderBar.style.width = `${pct}%`;
      }
    },
    () => {
      // Quietly clear progress line without showing fake developer errors to visitors
      silentLoader?.classList.remove('is-loading');
    }
  );

  // Trigger Geo Pulse Helper
  function triggerGeoPulse() {
    pulseEnergy = 1.0;

    if (pulseRing) {
      pulseRing.classList.remove('is-pulsing');
      void pulseRing.offsetWidth;
      pulseRing.classList.add('is-pulsing');
    }

    if (typeof window.gsap !== 'undefined' && !REDUCED_MOTION) {
      gsap.to(modelPivot.rotation, {
        y: modelPivot.rotation.y + Math.PI * 0.5,
        duration: 1.1,
        ease: 'power3.out'
      });
    }
  }

  // Reset Camera Helper
  function resetCamera() {
    const targetZ = getDefaultCamZ();
    if (typeof window.gsap !== 'undefined') {
      gsap.to(camera.position, {
        x: 0,
        y: 0.3,
        z: targetZ,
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
      camera.position.set(0, 0.3, targetZ);
      controls.target.set(0, 0, 0);
    }
  }

  // Dock Controls
  if (btnSpin) {
    if (REDUCED_MOTION) btnSpin.classList.remove('is-active');
    btnSpin.addEventListener('click', () => {
      controls.autoRotate = !controls.autoRotate;
      btnSpin.classList.toggle('is-active', controls.autoRotate);
    });
  }

  btnPulse?.addEventListener('click', triggerGeoPulse);
  btnReset?.addEventListener('click', resetCamera);

  // PC Keyboard Shortcuts (Space = Geo Pulse, R = Reset View)
  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
    if (e.code === 'Space') {
      e.preventDefault();
      triggerGeoPulse();
    } else if (e.key === 'r' || e.key === 'R') {
      resetCamera();
    }
  });

  // Seamless Resize Across Mobile / Desktop / PC Modes
  const resizeObserver = new ResizeObserver(() => {
    const width = mount.clientWidth;
    const height = Math.max(mount.clientHeight, 1);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
  });
  resizeObserver.observe(mount);

  // Animation Loop
  const clock = new THREE.Clock();

  function animate() {
    requestAnimationFrame(animate);
    const delta = clock.getDelta();
    const elapsed = clock.getElapsedTime();

    if (mixer) mixer.update(delta);

    if (loadedModel && !REDUCED_MOTION) {
      modelPivot.position.y = Math.sin(elapsed * 1.35) * 0.09;
    }

    // Smooth Tier-Color Rim Transition & Pointer Light Follow
    rimLight.color.lerp(rimColorTarget, 0.06);
    pulseLight.position.x += (pointer.x * 2.4 - pulseLight.position.x) * 0.05;
    pulseLight.position.y += (pointer.y * 1.6 + 0.35 - pulseLight.position.y) * 0.05;

    if (pulseEnergy > 0.005) {
      pulseEnergy *= 0.93;
    } else {
      pulseEnergy = 0;
    }
    pulseLight.intensity = 1.4 + pulseEnergy * 9.0;
    keyLight.intensity = 2.6 + pulseEnergy * 3.0;

    controls.update();
    renderer.render(scene, camera);
  }

  animate();
}

document.addEventListener('DOMContentLoaded', () => {
  initUI();
  initInteractions();
  initGeoStage();
});
