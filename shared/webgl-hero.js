// Three.js 3D Studio Monolith Flythrough + Light Beams + Bokeh Particles + GLSL Anamorphic Shader
// Gracefully skips on reduced-motion, narrow mobile viewports (<768px), or WebGL unavailability.
(async function initHeroWebGL() {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduceMotion || window.innerWidth < 768) return;

  const canvas = document.getElementById("hero-webgl-canvas");
  if (!canvas) return;

  let THREE;
  try {
    THREE = await import("https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js");
  } catch (err) {
    console.warn("[webgl-hero] Three.js load skipped:", err?.message);
    return;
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

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x07050b, 0.085);

  const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 80);
  camera.position.set(0, 0.3, 8.5);

  // 1. Custom GLSL Anamorphic Light-Leak & Cinema Grain Backdrop
  const shaderUniforms = {
    uTime: { value: 0 },
    uMouse: { value: new THREE.Vector2(0.5, 0.5) }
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
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      void main() {
        vec2 uv = vUv;
        float t = uTime * 0.28;

        float streak1 = exp(-abs(uv.y - 0.46 + sin(uv.x * 3.2 + t) * 0.07) * 11.0);
        float streak2 = exp(-abs(uv.y - 0.55 + cos(uv.x * 2.4 - t * 0.9) * 0.09) * 15.0);
        float cursorGlow = exp(-distance(uv, uMouse) * 3.4);

        vec3 violet = vec3(0.486, 0.227, 0.929);
        vec3 cyanBlue = vec3(0.376, 0.647, 0.980);
        vec3 col = violet * (streak1 * 0.34 + cursorGlow * 0.26) + cyanBlue * (streak2 * 0.22);

        float grain = (hash(uv * 512.0 + fract(uTime)) - 0.5) * 0.035;
        col += grain;

        float alpha = clamp(streak1 * 0.38 + streak2 * 0.26 + cursorGlow * 0.32, 0.0, 0.58);
        gl_FragColor = vec4(col, alpha);
      }
    `
  });
  const bgMesh = new THREE.Mesh(new THREE.PlaneGeometry(36, 20), bgMat);
  bgMesh.position.set(0, 0, -14);
  scene.add(bgMesh);

  // 2. Architectural 3D Monolith Corridor (Quai-style depth + studio rim edges)
  const worldGroup = new THREE.Group();
  scene.add(worldGroup);

  const monolithMat = new THREE.MeshPhysicalMaterial({
    color: 0x0d0718,
    emissive: 0x16092e,
    roughness: 0.18,
    metalness: 0.65,
    clearcoat: 1.0,
    clearcoatRoughness: 0.12
  });
  const edgeMatViolet = new THREE.LineBasicMaterial({ color: 0xa78bfa, transparent: true, opacity: 0.48 });
  const edgeMatBlue = new THREE.LineBasicMaterial({ color: 0x60a5fa, transparent: true, opacity: 0.38 });

  const monolithSpecs = [
    { x: 2.3, y: -0.2, z: 2.8, w: 0.95, h: 4.4, d: 0.95, blue: false },
    { x: 3.9, y: 0.3, z: 0.4, w: 1.25, h: 5.6, d: 1.1, blue: true },
    { x: 1.6, y: -0.6, z: -2.2, w: 0.8, h: 3.8, d: 0.8, blue: false },
    { x: 4.4, y: 0.1, z: -4.6, w: 1.5, h: 6.2, d: 1.2, blue: false },
    { x: -2.9, y: -0.4, z: 1.5, w: 1.1, h: 4.8, d: 1.0, blue: true },
    { x: -4.2, y: 0.2, z: -1.6, w: 1.35, h: 5.8, d: 1.15, blue: false },
    { x: 0.6, y: -0.8, z: -6.2, w: 1.8, h: 6.4, d: 1.4, blue: true },
    { x: -1.8, y: -0.3, z: -5.4, w: 1.1, h: 4.6, d: 1.0, blue: false }
  ];

  const monoliths = [];
  monolithSpecs.forEach((s, idx) => {
    const geo = new THREE.BoxGeometry(s.w, s.h, s.d);
    const mesh = new THREE.Mesh(geo, monolithMat);
    mesh.position.set(s.x, s.y, s.z);

    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(geo),
      s.blue ? edgeMatBlue : edgeMatViolet
    );
    mesh.add(edges);
    worldGroup.add(mesh);
    monoliths.push({ mesh, baseY: s.y, phase: idx * 0.9 });
  });

  // 3. Sweeping Anamorphic Light Beams
  const beamGeo = new THREE.PlaneGeometry(14, 0.045);
  const beamMat1 = new THREE.MeshBasicMaterial({ color: 0xa78bfa, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending });
  const beamMat2 = new THREE.MeshBasicMaterial({ color: 0x60a5fa, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending });
  const beam1 = new THREE.Mesh(beamGeo, beamMat1);
  beam1.position.set(1.2, 0.6, 1.4);
  worldGroup.add(beam1);

  const beam2 = new THREE.Mesh(beamGeo, beamMat2);
  beam2.position.set(-0.5, -0.5, -1.5);
  worldGroup.add(beam2);

  // 4. Floating Cinema Dust / Bokeh Particles
  const pCount = 260;
  const pPos = new Float32Array(pCount * 3);
  for (let i = 0; i < pCount; i++) {
    pPos[i * 3] = (Math.random() - 0.5) * 14;
    pPos[i * 3 + 1] = (Math.random() - 0.5) * 8;
    pPos[i * 3 + 2] = (Math.random() - 0.5) * 14 - 1;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
  const pMat = new THREE.PointsMaterial({
    color: 0xc4b5fd,
    size: 0.055,
    transparent: true,
    opacity: 0.65,
    blending: THREE.AdditiveBlending
  });
  const particles = new THREE.Points(pGeo, pMat);
  worldGroup.add(particles);

  // 5. Studio Rim Lights
  const keyLight = new THREE.PointLight(0xa78bfa, 26, 22);
  keyLight.position.set(3.2, 2.8, 4.5);
  scene.add(keyLight);

  const rimLight = new THREE.PointLight(0x60a5fa, 22, 22);
  rimLight.position.set(-3.5, -1.6, 3.0);
  scene.add(rimLight);

  const resize = () => {
    const parent = canvas.parentElement;
    if (!parent) return;
    const w = parent.clientWidth;
    const h = parent.clientHeight;
    if (w === 0 || h === 0) return;
    renderer.setSize(w, h, false);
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

  // Scroll-driven CatmullRomCurve3 camera flythrough path
  const flyPath = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.4, 0.35, 8.6),
    new THREE.Vector3(0.9, 0.15, 5.2),
    new THREE.Vector3(0.2, -0.1, 1.8),
    new THREE.Vector3(-0.3, -0.25, -1.2)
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

    const t = clock.getElapsedTime();
    shaderUniforms.uTime.value = t;

    mouseX += (targetMouseX - mouseX) * 0.05;
    mouseY += (targetMouseY - mouseY) * 0.05;

    const scrollProgress = Math.max(0, Math.min(1, window.scrollY / 750));
    flyPath.getPoint(scrollProgress, camTarget);

    camera.position.x = camTarget.x + mouseX * 0.55;
    camera.position.y = camTarget.y + mouseY * 0.32;
    camera.position.z = camTarget.z;
    camera.lookAt(0.4 + mouseX * 0.25, mouseY * 0.15, -4);

    monoliths.forEach((m) => {
      m.mesh.position.y = m.baseY + Math.sin(t * 0.65 + m.phase) * 0.14;
    });

    beam1.position.x = Math.sin(t * 0.35) * 1.4 + 0.8;
    beam2.position.x = Math.cos(t * 0.28) * 1.4 - 0.5;
    particles.rotation.y = t * 0.025;

    renderer.render(scene, camera);
  };
  animate();
})();
