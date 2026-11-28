// Three.js 3D Studio Monolith Flythrough + UnrealBloomPass + Tap Shockwaves + GLSL Shader
// Gracefully skips on reduced-motion, narrow mobile viewports (<768px), or WebGL unavailability.
(async function initHeroWebGL() {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduceMotion || window.innerWidth < 768) return;

  const canvas = document.getElementById("hero-webgl-canvas");
  if (!canvas) return;

  let THREE, EffectComposer, RenderPass, UnrealBloomPass;
  try {
    THREE = await import("https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js");
  } catch (err) {
    console.warn("[webgl-hero] Three.js load skipped:", err?.message);
    return;
  }

  try {
    const [compMod, passMod, bloomMod] = await Promise.all([
      import("https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/postprocessing/EffectComposer.js"),
      import("https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/postprocessing/RenderPass.js"),
      import("https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/postprocessing/UnrealBloomPass.js")
    ]);
    EffectComposer = compMod.EffectComposer;
    RenderPass = passMod.RenderPass;
    UnrealBloomPass = bloomMod.UnrealBloomPass;
  } catch {
    // Fallback to direct renderer if postprocessing fails
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: "high-performance"
    });
  } catch {
    return;
  }

  const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
  renderer.setPixelRatio(dpr);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x06040a, 0.068);

  const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 90);
  camera.position.set(0.4, 0.35, 8.6);

  let composer = null;
  let bloomPass = null;
  if (EffectComposer && RenderPass && UnrealBloomPass) {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloomPass = new UnrealBloomPass(new THREE.Vector2(1280, 720), 0.58, 0.45, 0.62);
    composer.addPass(bloomPass);
  }

  // 1. Custom GLSL Anamorphic Light-Leak & Cinema Grain Backdrop
  const shaderUniforms = {
    uTime: { value: 0 },
    uMouse: { value: new THREE.Vector2(0.5, 0.5) },
    uPulse: { value: 0 }
  };

  const bgMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: shaderUniforms,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec2 uMouse;
      uniform float uPulse;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      void main() {
        vec2 uv = vUv;
        float t = uTime * 0.35;

        float streak1 = exp(-abs(uv.y - 0.45 + sin(uv.x * 3.4 + t) * 0.08) * 10.0);
        float streak2 = exp(-abs(uv.y - 0.56 + cos(uv.x * 2.6 - t * 0.9) * 0.1) * 13.0);
        float cursorGlow = exp(-distance(uv, uMouse) * 3.0);

        vec3 violet = vec3(0.58, 0.25, 0.98);
        vec3 cyanBlue = vec3(0.25, 0.72, 1.0);
        vec3 col = violet * (streak1 * 0.42 + cursorGlow * 0.35 + uPulse * 0.3) + cyanBlue * (streak2 * 0.28);

        float grain = (hash(uv * 512.0 + fract(uTime)) - 0.5) * 0.03;
        col += grain;

        float alpha = clamp(streak1 * 0.42 + streak2 * 0.3 + cursorGlow * 0.35, 0.0, 0.65);
        gl_FragColor = vec4(col, alpha);
      }
    `
  });
  const bgMesh = new THREE.Mesh(new THREE.PlaneGeometry(40, 22), bgMat);
  bgMesh.position.set(0, 0, -15);
  scene.add(bgMesh);

  // 2. Architectural 3D Monolith Corridor (vivid neon rim edges)
  const worldGroup = new THREE.Group();
  scene.add(worldGroup);

  const monolithMat = new THREE.MeshPhysicalMaterial({
    color: 0x0c0618,
    emissive: 0x240b4c,
    emissiveIntensity: 0.75,
    roughness: 0.14,
    metalness: 0.72,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08
  });
  const edgeMatViolet = new THREE.LineBasicMaterial({ color: 0xc084fc, transparent: true, opacity: 0.85 });
  const edgeMatBlue = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.8 });
  const edgeMatPink = new THREE.LineBasicMaterial({ color: 0xf472b6, transparent: true, opacity: 0.75 });

  const monolithSpecs = [
    { x: 2.2, y: -0.2, z: 3.2, w: 0.95, h: 4.6, d: 0.95, tone: 0 },
    { x: 3.8, y: 0.35, z: 0.6, w: 1.25, h: 5.8, d: 1.1, tone: 1 },
    { x: 1.5, y: -0.5, z: -2.0, w: 0.85, h: 4.0, d: 0.85, tone: 2 },
    { x: 4.3, y: 0.1, z: -4.4, w: 1.5, h: 6.4, d: 1.2, tone: 0 },
    { x: -2.8, y: -0.35, z: 1.8, w: 1.1, h: 4.9, d: 1.0, tone: 1 },
    { x: -4.1, y: 0.25, z: -1.4, w: 1.35, h: 6.0, d: 1.15, tone: 0 },
    { x: 0.5, y: -0.7, z: -6.0, w: 1.8, h: 6.6, d: 1.4, tone: 1 },
    { x: -1.7, y: -0.3, z: -5.2, w: 1.1, h: 4.8, d: 1.0, tone: 2 }
  ];

  const monoliths = [];
  monolithSpecs.forEach((s, idx) => {
    const geo = new THREE.BoxGeometry(s.w, s.h, s.d);
    const mesh = new THREE.Mesh(geo, monolithMat);
    mesh.position.set(s.x, s.y, s.z);

    const mat = s.tone === 1 ? edgeMatBlue : (s.tone === 2 ? edgeMatPink : edgeMatViolet);
    mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), mat));
    worldGroup.add(mesh);
    monoliths.push({ mesh, baseY: s.y, baseRotY: 0, phase: idx * 0.85 });
  });

  // 3. Sweeping Anamorphic Laser Beams & Glowing Orbital Nodes
  const beamGeo = new THREE.PlaneGeometry(18, 0.06);
  const beam1 = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: 0xc084fc, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending }));
  beam1.position.set(1.2, 0.55, 1.8);
  worldGroup.add(beam1);

  const beam2 = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending }));
  beam2.position.set(-0.5, -0.45, -1.2);
  worldGroup.add(beam2);

  // Floating glowing data spheres
  const nodeGroup = new THREE.Group();
  const nodeGeo = new THREE.SphereGeometry(0.085, 16, 16);
  const nodeColors = [0xc084fc, 0x38bdf8, 0xf472b6, 0xfacc15];
  const nodes = [];
  for (let i = 0; i < 14; i++) {
    const nMat = new THREE.MeshBasicMaterial({ color: nodeColors[i % nodeColors.length] });
    const nMesh = new THREE.Mesh(nodeGeo, nMat);
    const angle = (i / 14) * Math.PI * 2;
    const radius = 1.8 + (i % 3) * 0.9;
    nMesh.position.set(Math.cos(angle) * radius + 0.8, (Math.random() - 0.5) * 2.2, Math.sin(angle) * radius - 0.5);
    nodeGroup.add(nMesh);
    nodes.push({ mesh: nMesh, angle, radius, speed: 0.25 + (i % 4) * 0.08, baseY: nMesh.position.y });
  }
  worldGroup.add(nodeGroup);

  // 4. Floating Cinema Dust / Bokeh Particles
  const pCount = 340;
  const pPos = new Float32Array(pCount * 3);
  for (let i = 0; i < pCount; i++) {
    pPos[i * 3] = (Math.random() - 0.5) * 16;
    pPos[i * 3 + 1] = (Math.random() - 0.5) * 9;
    pPos[i * 3 + 2] = (Math.random() - 0.5) * 16 - 1;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
  const particles = new THREE.Points(
    pGeo,
    new THREE.PointsMaterial({ color: 0xd8b4fe, size: 0.065, transparent: true, opacity: 0.82, blending: THREE.AdditiveBlending })
  );
  worldGroup.add(particles);

  // 5. Interactive Tap Shockwaves in 3D Space
  const shockwaves = [];
  const spawnShockwave = (normX, normY) => {
    const ringGeo = new THREE.TorusGeometry(0.35, 0.025, 12, 48);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.set((normX - 0.5) * 5.0, (0.5 - normY) * 2.8, 2.2);
    worldGroup.add(ring);
    shockwaves.push({ mesh: ring, mat: ringMat, age: 0 });
    shaderUniforms.uPulse.value = 1.0;
    if (bloomPass) bloomPass.strength = 1.15;
  };

  const heroEl = canvas.closest(".hero") || canvas.parentElement;
  if (heroEl) {
    heroEl.addEventListener("pointerdown", (e) => {
      spawnShockwave(e.clientX / window.innerWidth, e.clientY / window.innerHeight);
    }, { passive: true });
  }

  // 6. Studio Rim Lights
  const keyLight = new THREE.PointLight(0xa855f7, 34, 24);
  keyLight.position.set(3.2, 2.8, 4.5);
  scene.add(keyLight);

  const rimLight = new THREE.PointLight(0x38bdf8, 28, 24);
  rimLight.position.set(-3.5, -1.6, 3.0);
  scene.add(rimLight);

  const resize = () => {
    const parent = canvas.parentElement;
    if (!parent) return;
    const w = parent.clientWidth;
    const h = parent.clientHeight;
    if (w === 0 || h === 0) return;
    renderer.setSize(w, h, false);
    if (composer) composer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize();
  window.addEventListener("resize", resize, { passive: true });

  let mouseX = 0;
  let mouseY = 0;
  let targetMouseX = 0;
  let targetMouseY = 0;

  window.addEventListener("pointermove", (e) => {
    if (e.pointerType && e.pointerType !== "mouse" && e.pointerType !== "pen") return;
    targetMouseX = (e.clientX / window.innerWidth) * 2 - 1;
    targetMouseY = -((e.clientY / window.innerHeight) * 2 - 1);
    shaderUniforms.uMouse.value.set(
      e.clientX / window.innerWidth,
      1.0 - e.clientY / window.innerHeight
    );
  }, { passive: true });

  const flyPath = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.4, 0.35, 8.6),
    new THREE.Vector3(1.1, 0.2, 4.8),
    new THREE.Vector3(-0.2, -0.1, 1.2),
    new THREE.Vector3(0.3, -0.25, -2.2)
  ]);

  let isVisible = true;
  if (typeof IntersectionObserver === "function") {
    new IntersectionObserver((entries) => {
      isVisible = entries[0]?.isIntersecting ?? true;
    }, { threshold: 0.05 }).observe(canvas);
  }

  const clock = new THREE.Clock();
  const camTarget = new THREE.Vector3();
  const animate = () => {
    requestAnimationFrame(animate);
    if (!isVisible) return;

    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    shaderUniforms.uTime.value = t;
    shaderUniforms.uPulse.value *= 0.92;
    if (bloomPass) bloomPass.strength += (0.58 - bloomPass.strength) * 0.08;

    mouseX += (targetMouseX - mouseX) * 0.06;
    mouseY += (targetMouseY - mouseY) * 0.06;

    const scrollProgress = Math.max(0, Math.min(1, window.scrollY / 750));
    flyPath.getPoint(scrollProgress, camTarget);

    // Subtle continuous idle orbit + scroll flythrough + mouse parallax
    camera.position.x = camTarget.x + Math.sin(t * 0.4) * 0.28 + mouseX * 0.7;
    camera.position.y = camTarget.y + Math.cos(t * 0.35) * 0.14 + mouseY * 0.4;
    camera.position.z = camTarget.z - Math.sin(t * 0.25) * 0.25;
    camera.lookAt(0.3 + mouseX * 0.3, mouseY * 0.2, -4.5);

    monoliths.forEach((m) => {
      m.mesh.position.y = m.baseY + Math.sin(t * 0.8 + m.phase) * 0.22;
      m.mesh.rotation.y = Math.sin(t * 0.3 + m.phase) * 0.08;
    });

    nodes.forEach((n) => {
      const a = n.angle + t * n.speed;
      n.mesh.position.x = Math.cos(a) * n.radius + 0.6;
      n.mesh.position.z = Math.sin(a) * n.radius - 0.8;
      n.mesh.position.y = n.baseY + Math.sin(t * 1.4 + n.angle) * 0.25;
    });

    beam1.position.x = Math.sin(t * 0.55) * 2.0 + 0.6;
    beam2.position.x = Math.cos(t * 0.45) * 2.0 - 0.4;
    particles.rotation.y = t * 0.04;

    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const sw = shockwaves[i];
      sw.age += dt;
      const s = 1 + sw.age * 11;
      sw.mesh.scale.set(s, s, 1);
      sw.mat.opacity = Math.max(0, 0.95 - sw.age * 1.25);
      if (sw.age >= 0.78) {
        worldGroup.remove(sw.mesh);
        shockwaves.splice(i, 1);
      }
    }

    if (composer) composer.render();
    else renderer.render(scene, camera);
  };
  animate();
})();
