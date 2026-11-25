// Lightweight Three.js Hero Accent: 3D Cinema Prism + GLSL Anamorphic Light-Leak Shader
// Gracefully skips on reduced-motion, narrow mobile viewports, or WebGL unavailability.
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

  const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
  renderer.setPixelRatio(dpr);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
  camera.position.set(0, 0, 5.2);

  // 1. Custom GLSL Anamorphic Light-Leak & Subtle Film Grain Backdrop
  const shaderUniforms = {
    uTime: { value: 0 },
    uMouse: { value: new THREE.Vector2(0.5, 0.5) },
    uResolution: { value: new THREE.Vector2(canvas.clientWidth || 1200, canvas.clientHeight || 700) }
  };

  const bgGeo = new THREE.PlaneGeometry(14, 8);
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
        float t = uTime * 0.25;

        // Anamorphic violet & electric-blue caustic streaks
        float streak1 = exp(-abs(uv.y - 0.48 + sin(uv.x * 3.0 + t) * 0.08) * 10.0);
        float streak2 = exp(-abs(uv.y - 0.56 + cos(uv.x * 2.2 - t * 0.8) * 0.1) * 14.0);
        float cursorGlow = exp(-distance(uv, uMouse) * 3.8);

        vec3 violet = vec3(0.486, 0.227, 0.929); // #7c3aed
        vec3 cyanBlue = vec3(0.376, 0.647, 0.980); // #60a5fa
        vec3 col = violet * (streak1 * 0.28 + cursorGlow * 0.22) + cyanBlue * (streak2 * 0.16);

        // Subtle cinema grain
        float grain = (hash(uv * 512.0 + fract(uTime)) - 0.5) * 0.035;
        col += grain;

        float alpha = clamp(streak1 * 0.35 + streak2 * 0.25 + cursorGlow * 0.30, 0.0, 0.55);
        gl_FragColor = vec4(col, alpha);
      }
    `
  });
  const bgMesh = new THREE.Mesh(bgGeo, bgMat);
  bgMesh.position.z = -1.8;
  scene.add(bgMesh);

  // 2. 3D Cinema Aperture / Faceted Prism Group
  const prismGroup = new THREE.Group();
  prismGroup.position.set(1.65, 0.08, 0);
  scene.add(prismGroup);

  const coreGeo = new THREE.OctahedronGeometry(1.05, 0);
  const coreMat = new THREE.MeshPhysicalMaterial({
    color: 0x7c3aed,
    emissive: 0x1e1038,
    roughness: 0.12,
    metalness: 0.15,
    transmission: 0.55,
    thickness: 1.2,
    ior: 1.45,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    transparent: true,
    opacity: 0.88
  });
  const coreMesh = new THREE.Mesh(coreGeo, coreMat);
  prismGroup.add(coreMesh);

  // Outer wireframe lens ring
  const wireGeo = new THREE.IcosahedronGeometry(1.42, 0);
  const wireMat = new THREE.MeshBasicMaterial({
    color: 0xa78bfa,
    wireframe: true,
    transparent: true,
    opacity: 0.24
  });
  const wireMesh = new THREE.Mesh(wireGeo, wireMat);
  prismGroup.add(wireMesh);

  // Subtle rim lights
  const keyLight = new THREE.PointLight(0xa78bfa, 18, 15);
  keyLight.position.set(3.2, 2.4, 3.5);
  scene.add(keyLight);

  const rimLight = new THREE.PointLight(0x60a5fa, 14, 15);
  rimLight.position.set(-2.5, -1.8, 2.5);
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
    shaderUniforms.uResolution.value.set(w, h);
    prismGroup.position.x = w < 1024 ? 1.1 : 1.75;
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

  let isVisible = true;
  if (typeof IntersectionObserver === "function") {
    new IntersectionObserver((entries) => {
      isVisible = entries[0]?.isIntersecting ?? true;
    }, { threshold: 0.05 }).observe(canvas);
  }

  const clock = new THREE.Clock();
  const animate = () => {
    requestAnimationFrame(animate);
    if (!isVisible) return;

    const t = clock.getElapsedTime();
    shaderUniforms.uTime.value = t;

    mouseX += (targetMouseX - mouseX) * 0.05;
    mouseY += (targetMouseY - mouseY) * 0.05;

    const scrollFactor = Math.min(1, window.scrollY / 600);
    coreMesh.rotation.y = t * 0.28 + mouseX * 0.45 + scrollFactor * 1.2;
    coreMesh.rotation.x = Math.sin(t * 0.4) * 0.18 - mouseY * 0.35;
    wireMesh.rotation.y = -t * 0.16 + mouseX * 0.25;
    wireMesh.rotation.z = t * 0.12;
    prismGroup.position.y = 0.08 + Math.sin(t * 0.9) * 0.08 - scrollFactor * 0.45;

    renderer.render(scene, camera);
  };
  animate();
})();
