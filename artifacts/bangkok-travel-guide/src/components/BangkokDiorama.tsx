import { useEffect, useRef, useState } from 'react';

type DioramaProps = { onReady: () => void };
type RendererMode = 'pending' | 'three' | 'fallback';

const ANIMATION = {
  cycleSeconds: 48,
  introSeconds: 2,
  idleResumeDelaySeconds: 3,
  idleDriftRadians: 0.012,
  idleDriftRate: 0.00018,
  boatSpeed: 0.105,
  boatBob: 0.025,
  boatBobFrequency: 2.1,
  boatBobPhaseStep: 2.4,
  boatPathRateReference: 8.9,
  boatCount: 3,
  reducedBoatCount: 2,
  boatProfiles: [
    { scale: 0.9, direction: 1, speed: 1, phase: 0.04 },
    { scale: 0.62, direction: -1, speed: 0.76, phase: 0.49 },
    { scale: 0.52, direction: 1, speed: 1.18, phase: 0.77 },
  ],
  wakeLength: 0.48,
  wakeSpread: 0.045,
  wakeCenterOffset: 0.13,
  sparkleCount: 9,
  reducedSparkleCount: 4,
  sparkleRisePeriod: 2.8,
  sparkleDrift: 0.08,
  sparkleTwinkleRate: 3,
  sparkleSpeedBase: 0.11,
  sparkleSpeedStep: 0.025,
  cloudCount: 4,
  cloudSpeedBase: 0.055,
  cloudSpeedStep: 0.014,
  cloudDriftRate: 0.24,
  cloudBob: 0.045,
  cloudWrapWidth: 12,
  waterRippleSpeed: 0.13,
  waterRippleIntensity: 0.5,
  windowDayGlow: 0.12,
  windowNightGlow: 1.15,
  hemisphereDayIntensity: 2.15,
  hemisphereNightIntensity: 0.55,
  sunDayIntensity: 3.2,
  sunNightIntensity: 0.24,
  fillDayIntensity: 1.26,
  fillNightIntensity: 0.78,
  templeGlowNightIntensity: 1.7,
  spireDayGlow: 0.08,
  spireNightGlow: 1.7,
  lanternDayGlow: 0.22,
  lanternNightGlow: 1.3,
  lanternDayOpacity: 0.12,
  lanternNightOpacity: 0.88,
  cloudNightOpacity: 0.5,
  cloudDayOpacity: 0.78,
  entranceRise: 0.34,
  maxPixelRatioDesktop: 2,
  maxPixelRatioMobile: 1.5,
  cameraDriftSecondaryRate: 0.71,
  cameraDriftHorizontal: 0.055,
  cameraDriftVertical: 0.035,
} as const;

let sceneIntroPlayed = false;

export function BangkokDiorama({ onReady }: DioramaProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [rendererMode, setRendererMode] = useState<RendererMode>('pending');

  useEffect(() => {
    let disposed = false;
    let renderFrame = 0;
    let renderer: import('three').WebGLRenderer | undefined;
    let cleanup: (() => void) | undefined;
    let cleanupFallback: (() => void) | undefined;

    const start = async () => {
      const canvas = canvasRef.current;
      const host = hostRef.current;
      if (!canvas || !host || disposed) return;
      const activateFallback = () => {
        if (disposed) return;
        host.dataset.renderer = 'fallback';
        setRendererMode('fallback');
        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (!reducedMotion) {
          const parallax = (event: PointerEvent) => {
            const rect = host.getBoundingClientRect();
            const x = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
            const y = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
            host.style.setProperty('--fallback-x', `${Math.max(-1, Math.min(1, x)) * 4}px`);
            host.style.setProperty('--fallback-y', `${Math.max(-1, Math.min(1, y)) * 3}px`);
          };
          const resetParallax = () => {
            host.style.setProperty('--fallback-x', '0px');
            host.style.setProperty('--fallback-y', '0px');
          };
          host.addEventListener('pointermove', parallax);
          host.addEventListener('pointerleave', resetParallax);
          cleanupFallback = () => {
            host.removeEventListener('pointermove', parallax);
            host.removeEventListener('pointerleave', resetParallax);
            resetParallax();
          };
        }
        onReady();
      };
      try {
        // Probe the real render canvas first and pass the successful context through
        // to Three.js, avoiding a second context-creation attempt in unsupported browsers.
        const context = canvas.getContext('webgl2', {
          alpha: false,
          antialias: true,
          powerPreference: 'low-power',
          failIfMajorPerformanceCaveat: true,
        });
        if (!context) {
          activateFallback();
          return;
        }
        const THREE = await import('three');
        if (!canvas || !host || disposed) return;

        const mobile = window.matchMedia('(max-width: 650px)').matches || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
        const memoryGb = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
        const lowQuality = mobile || (navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency <= 4)
          || (typeof memoryGb === 'number' && memoryGb <= 4);
        const pixelRatioCap = mobile ? ANIMATION.maxPixelRatioMobile : ANIMATION.maxPixelRatioDesktop;
        const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const scene = new THREE.Scene();
        scene.background = new THREE.Color('#dfb77f');
        const sceneFog = new THREE.Fog('#dfb77f', 14, 28);
        const daySunColor = new THREE.Color('#ffe0a0');
        const nightSunColor = new THREE.Color('#a9c4d0');
        const dayFillColor = new THREE.Color('#83a8a1');
        const nightFillColor = new THREE.Color('#7898af');
        const dayFogColor = new THREE.Color('#dfb77f');
        const nightFogColor = new THREE.Color('#263d4b');
        scene.fog = sceneFog;
        const cycleUniforms = { time: { value: 0 }, dusk: { value: 0 }, entrance: { value: 1 }, rippleIntensity: { value: ANIMATION.waterRippleIntensity } };
        const sky = new THREE.Mesh(
          new THREE.SphereGeometry(55, 12, 8),
          new THREE.ShaderMaterial({
            uniforms: cycleUniforms,
            side: THREE.BackSide,
            depthWrite: false,
            vertexShader: `
              varying float vSkyY;
              void main() {
                vSkyY = normalize(position).y;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
              }
            `,
            fragmentShader: `
              uniform float dusk;
              varying float vSkyY;
              void main() {
                vec3 daylight = mix(vec3(0.82, 0.69, 0.50), vec3(0.72, 0.79, 0.77), smoothstep(-0.25, 0.75, vSkyY));
                vec3 sunset = mix(vec3(0.78, 0.42, 0.27), vec3(0.27, 0.39, 0.49), smoothstep(-0.12, 0.8, vSkyY));
                vec3 night = mix(vec3(0.13, 0.22, 0.27), vec3(0.12, 0.20, 0.29), smoothstep(-0.1, 0.8, vSkyY));
                vec3 evening = mix(daylight, sunset, smoothstep(0.05, 0.5, dusk));
                gl_FragColor = vec4(mix(evening, night, smoothstep(0.48, 0.9, dusk)), 1.0);
              }
            `,
          }),
        );
        sky.renderOrder = -10;
        scene.add(sky);
        const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 80);
        camera.position.set(8.8, 8.2, 10.8);
        camera.lookAt(0, 0.8, 0);
        renderer = new THREE.WebGLRenderer({ canvas, context, antialias: true, alpha: false, powerPreference: 'low-power' });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pixelRatioCap));
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.18;
        renderer.shadowMap.enabled = !lowQuality;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;

        const hemisphere = new THREE.HemisphereLight('#fff0cc', '#435e56', ANIMATION.hemisphereDayIntensity);
        scene.add(hemisphere);
        const sun = new THREE.DirectionalLight('#ffe0a0', ANIMATION.sunDayIntensity);
        sun.position.set(-5, 10, 5);
        sun.castShadow = !lowQuality;
        if (!lowQuality) {
          sun.shadow.mapSize.set(768, 768);
          sun.shadow.camera.left = -7;
          sun.shadow.camera.right = 7;
          sun.shadow.camera.top = 8;
          sun.shadow.camera.bottom = -5;
          sun.shadow.bias = -0.0004;
        }
        scene.add(sun);
        const fill = new THREE.DirectionalLight('#83a8a1', ANIMATION.fillDayIntensity);
        fill.position.set(5, 6, -7);
        scene.add(fill);
        const templeGlow = new THREE.PointLight('#ffb768', 0, 5.5, 2);
        templeGlow.position.set(-0.15, 2.45, -0.28);
        scene.add(templeGlow);

        const city = new THREE.Group();
        scene.add(city);
        const materials = {
          earth: new THREE.MeshStandardMaterial({ color: '#d8bb87', roughness: 0.92 }),
          land: new THREE.MeshStandardMaterial({ color: '#789477', roughness: 1 }),
          river: new THREE.ShaderMaterial({
            uniforms: cycleUniforms,
            vertexShader: `
              varying vec2 vUv;
              varying vec3 vPosition;
              void main() {
                vUv = uv;
                vPosition = position;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
              }
            `,
            fragmentShader: `
              uniform float time;
              uniform float dusk;
              uniform float entrance;
              uniform float rippleIntensity;
              varying vec2 vUv;
              varying vec3 vPosition;
              void main() {
                float rippleA = sin(vPosition.x * 5.0 + time * 1.8 + sin(vPosition.z * 5.0)) * 0.5 + 0.5;
                float rippleB = sin(vPosition.z * 7.0 - time * 1.25 + vPosition.x * 2.0) * 0.5 + 0.5;
                float bands = smoothstep(0.76, 0.98, rippleA * 0.58 + rippleB * 0.42);
                float reflections = smoothstep(0.86, 0.99, sin(vPosition.x * 2.3 + time * 0.42 + sin(vPosition.z * 2.0)) * 0.5 + 0.5);
                vec3 day = vec3(0.19, 0.43, 0.42);
                vec3 night = vec3(0.055, 0.19, 0.23);
                vec3 base = mix(day, night, dusk * 0.62);
                vec3 light = mix(vec3(0.48, 0.66, 0.57), vec3(0.92, 0.55, 0.30), dusk);
                gl_FragColor = vec4(base + light * (bands * 0.15 + reflections * 0.12) * rippleIntensity, entrance);
              }
            `,
          }),
          riverLight: new THREE.MeshStandardMaterial({ color: '#9ec5b2', roughness: 0.38 }),
          temple: new THREE.MeshStandardMaterial({ color: '#e8d4a8', roughness: 0.83 }),
          coral: new THREE.MeshStandardMaterial({ color: '#bc7057', roughness: 0.84 }),
          roof: new THREE.MeshStandardMaterial({ color: '#365e58', roughness: 0.78 }),
          ink: new THREE.MeshStandardMaterial({ color: '#354e48', roughness: 0.88 }),
          gold: new THREE.MeshStandardMaterial({ color: '#d9a95f', metalness: 0.23, roughness: 0.48 }),
          foliage: new THREE.MeshStandardMaterial({ color: '#557d65', roughness: 0.95 }),
          foliageLight: new THREE.MeshStandardMaterial({ color: '#86a170', roughness: 0.94 }),
          window: new THREE.MeshStandardMaterial({ color: '#eabf78', emissive: '#8b5f32', emissiveIntensity: ANIMATION.windowDayGlow }),
          hull: new THREE.MeshStandardMaterial({ color: '#6d4939', roughness: 0.68 }),
          sail: new THREE.MeshStandardMaterial({ color: '#ede0c1', roughness: 0.9 }),
        };

        const geometryCache = new Map<string, import('three').BufferGeometry>();
        const cachedGeometry = (key: string, make: () => import('three').BufferGeometry) => {
          const existing = geometryCache.get(key);
          if (existing) return existing;
          const geometry = make();
          geometryCache.set(key, geometry);
          return geometry;
        };
        const addMesh = (geometry: import('three').BufferGeometry, material: import('three').Material, x: number, y: number, z: number, parent = city) => {
          const mesh = new THREE.Mesh(geometry, material);
          mesh.position.set(x, y, z);
          mesh.castShadow = !lowQuality;
          mesh.receiveShadow = !lowQuality;
          parent.add(mesh);
          return mesh;
        };
        const box = (x: number, y: number, z: number, w: number, h: number, d: number, material: import('three').Material, parent = city) =>
          addMesh(cachedGeometry(`box:${w}:${h}:${d}`, () => new THREE.BoxGeometry(w, h, d)), material, x, y + h / 2, z, parent);
        const cylinder = (x: number, y: number, z: number, top: number, bottom: number, h: number, material: import('three').Material, parent = city, radial = 10) =>
          addMesh(cachedGeometry(`cylinder:${top}:${bottom}:${h}:${radial}`, () => new THREE.CylinderGeometry(top, bottom, h, radial)), material, x, y + h / 2, z, parent);
        const sphere = (x: number, y: number, z: number, scale: [number, number, number], material: import('three').Material, parent = city) => {
          const mesh = addMesh(cachedGeometry('sphere:9:7', () => new THREE.SphereGeometry(1, 9, 7)), material, x, y, z, parent);
          mesh.scale.set(...scale);
          return mesh;
        };

        // A little cutaway island, with the river kept broad in the foreground.
        box(0, -0.47, 0, 9.8, 0.48, 6.1, materials.earth);
        box(0, -0.19, -1.53, 9.52, 0.12, 3.05, materials.land);
        box(0, -0.15, 1.51, 9.52, 0.12, 2.89, materials.river);

        // Temple platform and a tapered, tiered Wat Arun-inspired prang.
        box(-0.15, -0.04, -0.25, 2.15, 0.18, 1.43, materials.temple);
        box(-0.15, 0.14, -0.25, 1.86, 0.12, 1.18, materials.coral);
        box(-0.15, 0.26, -0.25, 1.62, 0.1, 0.96, materials.temple);
        const towerX = -0.15;
        const towerZ = -0.28;
        const tiers = [
          { y: 0.36, h: 0.52, r: 0.61 },
          { y: 0.83, h: 0.49, r: 0.48 },
          { y: 1.28, h: 0.43, r: 0.36 },
          { y: 1.68, h: 0.4, r: 0.26 },
          { y: 2.05, h: 0.58, r: 0.17 },
        ];
        const spireLights: { x: number; y: number; z: number; phase: number }[] = [];
        tiers.forEach((tier, index) => {
          cylinder(towerX, tier.y, towerZ, tier.r * 0.73, tier.r, tier.h, index % 2 ? materials.temple : materials.coral, city, 12);
          cylinder(towerX, tier.y + tier.h * 0.11, towerZ, tier.r * 1.02, tier.r * 1.07, 0.075, materials.gold, city, 12);
          cylinder(towerX, tier.y + tier.h * 0.57, towerZ, tier.r * 0.84, tier.r * 0.89, 0.055, materials.temple, city, 12);
          for (let i = 0; i < 8; i += 1) {
            const a = (i / 8) * Math.PI * 2;
            const radius = tier.r * 0.86;
            sphere(towerX + Math.cos(a) * radius, tier.y + tier.h * 0.4, towerZ + Math.sin(a) * radius, [0.045, tier.h * 0.16, 0.045], i % 2 ? materials.gold : materials.temple);
            if (i % 2 === 0 && index > 1) {
              spireLights.push({ x: towerX + Math.cos(a) * radius * 1.05, y: tier.y + tier.h * 0.56, z: towerZ + Math.sin(a) * radius * 1.05, phase: i * 0.91 + index });
            }
          }
        });
        cylinder(towerX, 2.58, towerZ, 0.055, 0.12, 0.48, materials.gold, city, 8);
        addMesh(cachedGeometry('main-spire-cone:0.105:0.45:8', () => new THREE.ConeGeometry(0.105, 0.45, 8)), materials.gold, towerX, 3.0, towerZ);
        spireLights.push({ x: towerX, y: 3.18, z: towerZ, phase: 1.2 });
        const spireGlowMaterial = new THREE.MeshStandardMaterial({
          color: '#ffe0a0',
          emissive: '#ffab54',
          emissiveIntensity: ANIMATION.spireDayGlow,
          roughness: 0.4,
        });
        const spireGlow = new THREE.InstancedMesh(
          cachedGeometry('spire-light', () => new THREE.SphereGeometry(0.032, 5, 4)),
          spireGlowMaterial,
          spireLights.length,
        );
        const glowMatrix = new THREE.Object3D();
        spireLights.forEach((light, index) => {
          glowMatrix.position.set(light.x, light.y, light.z);
          glowMatrix.updateMatrix();
          spireGlow.setMatrixAt(index, glowMatrix.matrix);
        });
        spireGlow.castShadow = false;
        city.add(spireGlow);
        // Four smaller corner spires give the landmark its unmistakable silhouette.
        [[-0.82, -0.72], [0.52, -0.72], [-0.82, 0.18], [0.52, 0.18]].forEach(([x, z], i) => {
          cylinder(x, 0.28, z, 0.07, 0.15, 0.48, i % 2 ? materials.coral : materials.temple, city, 9);
          addMesh(cachedGeometry('corner-spire-cone:0.13:0.58:8', () => new THREE.ConeGeometry(0.13, 0.58, 8)), materials.gold, x, 0.91, z);
        });
        // Low roofs around the temple, picked out in deep river-teal and old coral.
        for (let i = 0; i < 3; i += 1) {
          const x = -1.35 + i * 0.55;
          box(x, 0.12, 0.42, 0.44, 0.32, 0.36, materials.temple);
          addMesh(cachedGeometry('temple-roof-cone:0.34:0.42:4', () => new THREE.ConeGeometry(0.34, 0.42, 4)), i % 2 ? materials.roof : materials.coral, x, 0.67, 0.42);
        }

        // Riverfront shophouses, with sunlit windows and hand-built rooflines.
        const blocks = [
          { x: -3.72, z: -1.14, w: 1.2, h: 0.72, mat: materials.temple },
          { x: -2.58, z: -1.48, w: 0.92, h: 1.05, mat: materials.coral },
          { x: 1.56, z: -1.2, w: 1.04, h: 0.84, mat: materials.temple },
          { x: 2.68, z: -1.52, w: 0.88, h: 1.16, mat: materials.ink },
          { x: 3.73, z: -1.19, w: 1.12, h: 0.76, mat: materials.coral },
        ];
        const windowPositions: [number, number, number][] = [];
        blocks.forEach(({ x, z, w, h, mat }, index) => {
          box(x, 0.02, z, w, h, 0.88, mat);
          box(x, h + 0.02, z, w + 0.12, 0.1, 0.96, index % 2 ? materials.roof : materials.coral);
          for (let row = 0; row < Math.max(1, Math.floor(h / 0.27)); row += 1) {
            for (let col = 0; col < 2; col += 1) {
              windowPositions.push([x + (col ? 0.22 : -0.22), 0.17 + row * 0.25 + 0.055, z + 0.451]);
            }
          }
          if (index % 2 === 0) {
            addMesh(cachedGeometry(`roof-cone:${w * 0.64}:0.34:4`, () => new THREE.ConeGeometry(w * 0.64, 0.34, 4)), materials.roof, x, h + 0.37, z);
          }
        });
        // Tiny skyline beyond the riverfront, kept low so the temple stays the hero.
        [-4.05, -3.1, 2.95, 4.1].forEach((x, i) => {
          const h = 0.62 + (i % 2) * 0.4;
          box(x, 0, -2.56, 0.52, h, 0.46, i % 2 ? materials.ink : materials.coral);
          for (let row = 0; row < 3; row += 1) windowPositions.push([x, 0.1725 + row * 0.18, -2.315]);
        });
        const windows = new THREE.InstancedMesh(
          cachedGeometry('window:0.11:0.11:0.035', () => new THREE.BoxGeometry(0.11, 0.11, 0.035)),
          materials.window,
          windowPositions.length,
        );
        windowPositions.forEach(([x, y, z], index) => {
          glowMatrix.position.set(x, y, z);
          glowMatrix.updateMatrix();
          windows.setMatrixAt(index, glowMatrix.matrix);
        });
        windows.castShadow = false;
        city.add(windows);

        // Trees: individual trunks with clustered canopies, not billboard foliage.
        const tree = (x: number, z: number, size = 1) => {
          cylinder(x, 0.02, z, 0.055 * size, 0.075 * size, 0.4 * size, materials.coral, city, 6);
          sphere(x, 0.55 * size, z, [0.32 * size, 0.38 * size, 0.3 * size], materials.foliage);
          sphere(x - 0.18 * size, 0.47 * size, z + 0.08 * size, [0.22 * size, 0.27 * size, 0.22 * size], materials.foliageLight);
          sphere(x + 0.16 * size, 0.5 * size, z - 0.08 * size, [0.2 * size, 0.24 * size, 0.2 * size], materials.foliage);
        };
        [[-4.35, -0.18, 0.85], [-3.2, -0.32, 0.7], [-2.06, -0.05, 0.62], [1.28, -0.02, 0.75], [2.2, -0.18, 0.6], [3.3, -0.23, 0.8], [4.2, 0.05, 0.66]].forEach(([x, z, s]) => tree(x, z, s));

        const cloudGeometry = cachedGeometry('cloud-lobe', () => new THREE.IcosahedronGeometry(0.32, 0));
        const cloudMaterial = new THREE.MeshStandardMaterial({ color: '#f4d7ab', roughness: 1, transparent: true, opacity: ANIMATION.cloudDayOpacity });
        const clouds = new THREE.InstancedMesh(cloudGeometry, cloudMaterial, ANIMATION.cloudCount * 3);
        const cloudData = Array.from({ length: ANIMATION.cloudCount }, (_, index) => ({
          x: -5 + index * 3.1,
          y: 4.35 + (index % 2) * 0.55,
          z: -3.8 - (index % 3) * 1.1,
          speed: ANIMATION.cloudSpeedBase + (index % 3) * ANIMATION.cloudSpeedStep,
          phase: index * 1.8,
        }));
        cloudData.forEach((cloud, index) => {
          for (let lobe = 0; lobe < 3; lobe += 1) {
            glowMatrix.position.set(cloud.x + (lobe - 1) * 0.26, cloud.y + (lobe === 1 ? 0.1 : 0), cloud.z);
            glowMatrix.scale.set(lobe === 1 ? 0.9 : 0.68, lobe === 1 ? 0.72 : 0.64, lobe === 1 ? 0.78 : 0.66);
            glowMatrix.updateMatrix();
            clouds.setMatrixAt(index * 3 + lobe, glowMatrix.matrix);
          }
        });
        clouds.castShadow = false;
        clouds.receiveShadow = false;
        city.add(clouds);

        const sparkleCount = lowQuality ? ANIMATION.reducedSparkleCount : ANIMATION.sparkleCount;
        const sparkleMaterial = new THREE.MeshStandardMaterial({
          color: '#ffd08b',
          emissive: '#f4a85a',
          emissiveIntensity: ANIMATION.lanternDayGlow,
          roughness: 0.35,
          transparent: true,
          opacity: ANIMATION.lanternDayOpacity,
        });
        const sparkles = new THREE.InstancedMesh(
          cachedGeometry('sparkle', () => new THREE.SphereGeometry(0.045, 5, 4)),
          sparkleMaterial,
          sparkleCount,
        );
        const sparkleData = Array.from({ length: sparkleCount }, (_, index) => ({
          x: -3.8 + ((index * 1.73) % 7.6),
          y: 0.8 + ((index * 0.67) % 2.25),
          z: -0.55 + ((index * 1.17) % 0.95),
          phase: index * 2.13,
          speed: ANIMATION.sparkleSpeedBase + (index % 4) * ANIMATION.sparkleSpeedStep,
        }));
        sparkleData.forEach((sparkle, index) => {
          glowMatrix.position.set(sparkle.x, sparkle.y, sparkle.z);
          glowMatrix.updateMatrix();
          sparkles.setMatrixAt(index, glowMatrix.matrix);
        });
        sparkles.castShadow = false;
        city.add(sparkles);

        // Long-tail boats float across the near water; wake lines catch the last light.
        const boat = (x: number, z: number, scale: number, color: import('three').Material, rotation: number) => {
          const craft = new THREE.Group();
          craft.position.set(x, -0.01, z);
          craft.rotation.y = rotation;
          craft.scale.setScalar(scale);
          city.add(craft);
          const hull = addMesh(cachedGeometry('boat-hull:0.16:0.9:3:8', () => new THREE.CapsuleGeometry(0.16, 0.9, 3, 8)), color, 0, 0.06, 0, craft);
          hull.scale.set(0.68, 0.5, 0.72);
          box(0, 0.14, 0, 0.62, 0.17, 0.2, materials.roof, craft);
          box(0, 0.31, 0, 0.045, 0.43, 0.045, materials.hull, craft);
          const sail = addMesh(cachedGeometry('boat-sail:0.22:0.52:4', () => new THREE.ConeGeometry(0.22, 0.52, 4)), materials.sail, 0, 0.55, 0, craft);
          sail.rotation.z = Math.PI;
          return craft;
        };
        const boatMaterials = [materials.hull, materials.coral, materials.roof];
        const boatSpecs = ANIMATION.boatProfiles
          .map((spec, index) => ({ ...spec, color: boatMaterials[index] }))
          .slice(0, lowQuality ? ANIMATION.reducedBoatCount : ANIMATION.boatCount);
        const boatPaths = [
          new THREE.CatmullRomCurve3([
            new THREE.Vector3(-4.2, 0, 1.3), new THREE.Vector3(-3.1, 0, 0.99),
            new THREE.Vector3(0, 0, 0.87), new THREE.Vector3(3.1, 0, 1.02),
            new THREE.Vector3(4.2, 0, 1.3), new THREE.Vector3(3.1, 0, 1.63),
            new THREE.Vector3(0, 0, 1.78), new THREE.Vector3(-3.1, 0, 1.62),
          ], true),
          new THREE.CatmullRomCurve3([
            new THREE.Vector3(-4.05, 0, 2.65), new THREE.Vector3(-3, 0, 2.3),
            new THREE.Vector3(0, 0, 2.18), new THREE.Vector3(3, 0, 2.35),
            new THREE.Vector3(4.05, 0, 2.68), new THREE.Vector3(3, 0, 3.08),
            new THREE.Vector3(0, 0, 3.22), new THREE.Vector3(-3, 0, 3.03),
          ], true),
          new THREE.CatmullRomCurve3([
            new THREE.Vector3(-4.1, 0, 1.92), new THREE.Vector3(-3.05, 0, 1.64),
            new THREE.Vector3(0, 0, 1.51), new THREE.Vector3(3.05, 0, 1.7),
            new THREE.Vector3(4.1, 0, 1.94), new THREE.Vector3(3.05, 0, 2.18),
            new THREE.Vector3(0, 0, 2.3), new THREE.Vector3(-3.05, 0, 2.16),
          ], true),
        ];
        const boats = boatSpecs.map((spec, index) => ({
          craft: boat(-2.5 + index * 1.7, 1.78 + index * 0.36, spec.scale, spec.color, -0.24),
          path: boatPaths[index],
          ...spec,
          phase: spec.phase,
        }));
        const wakeMaterial = new THREE.LineBasicMaterial({ color: '#d6ddc3', transparent: true, opacity: 0.42 });
        const wakes = lowQuality ? [] : boats.map(() => {
            const geometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]);
          const line = new THREE.Line(geometry, wakeMaterial);
          city.add(line);
          return line;
        });
        // A few riverbank palms add a soft, unmistakably tropical edge.
        [[-4.38, -0.75], [4.22, -0.62]].forEach(([x, z]) => {
          cylinder(x, 0.04, z, 0.035, 0.055, 0.92, materials.coral, city, 6).rotation.z = -0.08;
          for (let i = 0; i < 6; i += 1) {
            const angle = (i / 6) * Math.PI * 2;
            const frond = addMesh(cachedGeometry('palm-frond:0.11:0.75:4', () => new THREE.ConeGeometry(0.11, 0.75, 4)), materials.foliage, x + Math.cos(angle) * 0.26, 0.95, z + Math.sin(angle) * 0.26);
            frond.rotation.z = Math.cos(angle) * 0.78;
            frond.rotation.x = Math.sin(angle) * 0.78;
          }
        });

        let width = 0;
        let height = 0;
        let inView = true;
        let elapsed = 0;
        let previousFrameTime = 0;
        let lastInteraction = performance.now();
        const initialCamera = new THREE.Vector3(8.8, 8.2, 10.8);
        const materialStates = new Map<import('three').Material, { opacity: number; transparent: boolean }>();
        city.traverse((object) => {
          if (!(object instanceof THREE.Mesh || object instanceof THREE.Line)) return;
          for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
            if (!materialStates.has(material)) materialStates.set(material, { opacity: material.opacity, transparent: material.transparent });
          }
        });
        const playIntro = !reduceMotion && !sceneIntroPlayed;
        if (playIntro) sceneIntroPlayed = true;
        if (playIntro) {
          city.position.y = -ANIMATION.entranceRise;
          materialStates.forEach((state, material) => {
            material.transparent = true;
            material.opacity = 0;
            material.needsUpdate = true;
          });
          cycleUniforms.entrance.value = 0;
        }
        const draw = () => renderer?.render(scene, camera);
        let introComplete = !playIntro;
        const resize = () => {
          const rect = host.getBoundingClientRect();
          width = Math.max(1, rect.width);
          height = Math.max(1, rect.height);
          renderer?.setSize(width, height, false);
          camera.aspect = width / height;
          initialCamera.set(8.8, width < 480 ? 9.4 : 8.2, 10.8);
          camera.position.copy(initialCamera);
          camera.lookAt(0, 0.8, 0);
          camera.updateProjectionMatrix();
          draw();
        };
        let dragging = false;
        let lastX = 0;
        let lastY = 0;
        let targetY = 0;
        let targetX = 0;
        const down = (event: PointerEvent) => {
          dragging = true;
          lastInteraction = performance.now();
          lastX = event.clientX;
          lastY = event.clientY;
          canvas.setPointerCapture(event.pointerId);
        };
        const move = (event: PointerEvent) => {
          if (!dragging) return;
          lastInteraction = performance.now();
          targetY += (event.clientX - lastX) * 0.009;
          targetX = Math.max(-0.13, Math.min(0.16, targetX + (event.clientY - lastY) * 0.003));
          lastX = event.clientX;
          lastY = event.clientY;
          city.rotation.y = targetY;
          city.rotation.x = targetX;
          draw();
        };
        const up = () => {
          dragging = false;
          lastInteraction = performance.now();
        };
        const keydown = (event: KeyboardEvent) => {
          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
          event.preventDefault();
          lastInteraction = performance.now();
          targetY += event.key === 'ArrowLeft' ? -0.12 : event.key === 'ArrowRight' ? 0.12 : 0;
          targetX = Math.max(-0.13, Math.min(0.16, targetX + (event.key === 'ArrowUp' ? -0.04 : event.key === 'ArrowDown' ? 0.04 : 0)));
          city.rotation.y = targetY;
          city.rotation.x = targetX;
          draw();
        };
        const contextLost = (event: Event) => {
          event.preventDefault();
          activateFallback();
          if (renderFrame) cancelAnimationFrame(renderFrame);
          renderFrame = 0;
          cleanup?.();
          cleanup = undefined;
        };
        canvas.addEventListener('pointerdown', down);
        canvas.addEventListener('pointermove', move);
        canvas.addEventListener('pointerup', up);
        canvas.addEventListener('pointercancel', up);
        canvas.addEventListener('keydown', keydown);
        canvas.addEventListener('webglcontextlost', contextLost);
        const resizeObserver = new ResizeObserver(resize);
        resizeObserver.observe(host);
        const visibilityObserver = 'IntersectionObserver' in window
          ? new IntersectionObserver((entries) => {
            inView = Boolean(entries[0]?.isIntersecting);
            previousFrameTime = 0;
            if (!reduceMotion && inView && !document.hidden && !renderFrame) renderFrame = requestAnimationFrame(animate);
          })
          : undefined;
        visibilityObserver?.observe(host);
        const setTabVisibility = () => {
          previousFrameTime = 0;
          if (!reduceMotion && !document.hidden && inView && !renderFrame) renderFrame = requestAnimationFrame(animate);
          if (document.hidden && renderFrame) {
            cancelAnimationFrame(renderFrame);
            renderFrame = 0;
          }
        };
        document.addEventListener('visibilitychange', setTabVisibility);
        resize();

        const animate = (now: number) => {
          renderFrame = 0;
          if (disposed || document.hidden || !inView) return;
          const delta = previousFrameTime ? Math.min((now - previousFrameTime) / 1000, 0.05) : 0;
          previousFrameTime = now;
          if (!reduceMotion) {
            elapsed += delta;
            const phase = (elapsed % ANIMATION.cycleSeconds) / ANIMATION.cycleSeconds;
            const dusk = THREE.MathUtils.smoothstep((1 - Math.cos(phase * Math.PI * 2)) * 0.5, 0.04, 0.98);
            cycleUniforms.time.value = elapsed * ANIMATION.waterRippleSpeed;
            cycleUniforms.dusk.value = dusk;
            const daylight = 1 - dusk;
            hemisphere.intensity = ANIMATION.hemisphereNightIntensity + daylight * (ANIMATION.hemisphereDayIntensity - ANIMATION.hemisphereNightIntensity);
            sun.intensity = ANIMATION.sunNightIntensity + daylight * (ANIMATION.sunDayIntensity - ANIMATION.sunNightIntensity);
            sun.color.lerpColors(nightSunColor, daySunColor, daylight);
            fill.intensity = ANIMATION.fillNightIntensity + daylight * (ANIMATION.fillDayIntensity - ANIMATION.fillNightIntensity);
            fill.color.lerpColors(nightFillColor, dayFillColor, daylight);
            templeGlow.intensity = dusk * ANIMATION.templeGlowNightIntensity;
            sceneFog.color.lerpColors(nightFogColor, dayFogColor, daylight);
            sceneFog.near = 14 + dusk * 1.8;
            sceneFog.far = 28 - dusk * 4;
            materials.window.emissiveIntensity = ANIMATION.windowDayGlow + dusk * ANIMATION.windowNightGlow;
            spireGlowMaterial.emissiveIntensity = ANIMATION.spireDayGlow + dusk * ANIMATION.spireNightGlow;
            sparkleMaterial.emissiveIntensity = ANIMATION.lanternDayGlow + dusk * ANIMATION.lanternNightGlow;
            sparkleMaterial.transparent = true;
            sparkleMaterial.opacity = ANIMATION.lanternDayOpacity + dusk * ANIMATION.lanternNightOpacity;
            cloudMaterial.opacity = ANIMATION.cloudNightOpacity + daylight * (ANIMATION.cloudDayOpacity - ANIMATION.cloudNightOpacity);

            const intro = Math.min(elapsed / ANIMATION.introSeconds, 1);
            const easedIntro = 1 - Math.pow(1 - intro, 3);
            city.position.y = -ANIMATION.entranceRise * (1 - easedIntro);
            cycleUniforms.entrance.value = easedIntro;
            if (!introComplete) {
              materialStates.forEach((state, material) => {
                material.opacity = state.opacity * easedIntro;
                if (intro >= 1) {
                  material.transparent = state.transparent;
                  material.opacity = state.opacity;
                  material.needsUpdate = true;
                }
              });
              if (intro >= 1) introComplete = true;
            }

            boats.forEach((boatState, index) => {
              const rawProgress = boatState.phase + elapsed * ANIMATION.boatSpeed * boatState.speed * boatState.direction / ANIMATION.boatPathRateReference;
              const pathProgress = ((rawProgress % 1) + 1) % 1;
              const point = boatState.path.getPointAt(pathProgress);
              const tangent = boatState.path.getTangentAt(pathProgress).normalize().multiplyScalar(boatState.direction);
              boatState.craft.position.set(point.x, -0.01 + Math.sin(elapsed * ANIMATION.boatBobFrequency + index * ANIMATION.boatBobPhaseStep) * ANIMATION.boatBob, point.z);
              boatState.craft.rotation.y = Math.atan2(-tangent.z, tangent.x);
              if (wakes[index]) {
                const behind = boatState.craft.position.clone().addScaledVector(tangent, -ANIMATION.wakeLength * boatState.scale);
                const spread = new THREE.Vector3(-tangent.z, 0, tangent.x).multiplyScalar(ANIMATION.wakeSpread * boatState.scale);
                const wakeGeometry = wakes[index].geometry as import('three').BufferGeometry;
                const position = wakeGeometry.getAttribute('position');
                const center = behind.clone().addScaledVector(tangent, -ANIMATION.wakeCenterOffset);
                position.setXYZ(0, behind.x + spread.x, behind.y + spread.y, behind.z + spread.z);
                position.setXYZ(1, center.x, center.y, center.z);
                position.setXYZ(2, behind.x - spread.x, behind.y - spread.y, behind.z - spread.z);
                position.needsUpdate = true;
                wakeGeometry.computeBoundingSphere();
              }
            });
            sparkleData.forEach((sparkle, index) => {
              const rise = (elapsed * sparkle.speed + sparkle.phase) % ANIMATION.sparkleRisePeriod;
              const scale = (0.48 + (Math.sin(elapsed * ANIMATION.sparkleTwinkleRate + sparkle.phase) + 1) * 0.28) * (0.6 + dusk * 0.4);
              glowMatrix.position.set(sparkle.x + Math.sin(elapsed * 0.65 + sparkle.phase) * ANIMATION.sparkleDrift, sparkle.y + rise, sparkle.z);
              glowMatrix.scale.setScalar(scale);
              glowMatrix.updateMatrix();
              sparkles.setMatrixAt(index, glowMatrix.matrix);
            });
            sparkles.instanceMatrix.needsUpdate = true;
            spireLights.forEach((light, index) => {
              const twinkle = 0.72 + (Math.sin(elapsed * ANIMATION.sparkleTwinkleRate + light.phase) + 1) * 0.32;
              glowMatrix.position.set(light.x, light.y, light.z);
              glowMatrix.scale.setScalar(twinkle);
              glowMatrix.updateMatrix();
              spireGlow.setMatrixAt(index, glowMatrix.matrix);
            });
            spireGlow.instanceMatrix.needsUpdate = true;
            cloudData.forEach((cloud, index) => {
              let x = cloud.x + elapsed * cloud.speed;
              x = ((x + ANIMATION.cloudWrapWidth / 2) % ANIMATION.cloudWrapWidth) - ANIMATION.cloudWrapWidth / 2;
              for (let lobe = 0; lobe < 3; lobe += 1) {
                glowMatrix.position.set(x + (lobe - 1) * 0.26, cloud.y + Math.sin(elapsed * ANIMATION.cloudDriftRate + cloud.phase) * ANIMATION.cloudBob + (lobe === 1 ? 0.1 : 0), cloud.z);
                glowMatrix.scale.set(lobe === 1 ? 0.9 : 0.68, lobe === 1 ? 0.72 : 0.64, lobe === 1 ? 0.78 : 0.66);
                glowMatrix.updateMatrix();
                clouds.setMatrixAt(index * 3 + lobe, glowMatrix.matrix);
              }
            });
            clouds.instanceMatrix.needsUpdate = true;
            if (!dragging && now - lastInteraction > ANIMATION.idleResumeDelaySeconds * 1000) {
              const drift = Math.sin(now * ANIMATION.idleDriftRate) * ANIMATION.idleDriftRadians;
              camera.position.set(
                initialCamera.x + Math.sin(now * ANIMATION.idleDriftRate * ANIMATION.cameraDriftSecondaryRate) * ANIMATION.cameraDriftHorizontal,
                initialCamera.y + Math.sin(now * ANIMATION.idleDriftRate) * ANIMATION.cameraDriftVertical,
                initialCamera.z + Math.cos(now * ANIMATION.idleDriftRate * ANIMATION.cameraDriftSecondaryRate) * ANIMATION.cameraDriftHorizontal,
              );
              camera.lookAt(drift, 0.8, 0);
            } else {
              camera.position.copy(initialCamera);
              camera.lookAt(0, 0.8, 0);
            }
          }
          draw();
          if (!reduceMotion) renderFrame = requestAnimationFrame(animate);
        };

        if (!reduceMotion) renderFrame = requestAnimationFrame(animate);
        cleanup = () => {
          resizeObserver.disconnect();
          visibilityObserver?.disconnect();
          document.removeEventListener('visibilitychange', setTabVisibility);
          canvas.removeEventListener('pointerdown', down);
          canvas.removeEventListener('pointermove', move);
          canvas.removeEventListener('pointerup', up);
          canvas.removeEventListener('pointercancel', up);
          canvas.removeEventListener('keydown', keydown);
          canvas.removeEventListener('webglcontextlost', contextLost);
          const geometries = new Set<import('three').BufferGeometry>();
          const sceneMaterials = new Set<import('three').Material>();
          scene.traverse((object) => {
            if (object instanceof THREE.Mesh || object instanceof THREE.Line) {
              geometries.add(object.geometry);
              for (const material of Array.isArray(object.material) ? object.material : [object.material]) sceneMaterials.add(material);
            }
          });
          geometries.forEach((geometry) => geometry.dispose());
          geometryCache.forEach((geometry) => geometry.dispose());
          sceneMaterials.forEach((material) => material.dispose());
          renderer?.dispose();
        };
        if (!disposed) {
          host.dataset.renderer = 'three';
          setRendererMode('three');
          onReady();
        }
      } catch {
        activateFallback();
      }
    };
    void start();
    return () => {
      disposed = true;
      cancelAnimationFrame(renderFrame);
      cleanup?.();
      cleanupFallback?.();
    };
  }, [onReady]);

  return (
    <div ref={hostRef} className="diorama-stage" data-renderer={rendererMode}>
      <div className="diorama-css-fallback" role="img" aria-label="Isometric miniature of the Chao Phraya riverside, with Wat Arun, riverfront buildings, boats and greenery">
        <div className="fallback-sun" />
        <div className="fallback-city">
          <div className="fallback-island">
            <div className="fallback-backbank" />
            <div className="fallback-river">
              <i className="fallback-current current-one" />
              <i className="fallback-current current-two" />
              <i className="fallback-current current-three" />
            </div>
            <div className="fallback-block block-left"><i /><i /><i /></div>
            <div className="fallback-block block-mid"><i /><i /><i /><i /></div>
            <div className="fallback-block block-right"><i /><i /><i /></div>
            <div className="fallback-temple-base" />
            <div className="fallback-prang">
              <i className="prang-tier tier-low" />
              <i className="prang-tier tier-mid" />
              <i className="prang-tier tier-high" />
              <i className="prang-tip" />
              <i className="prang-spire" />
            </div>
            <div className="fallback-grove grove-left"><i /><i /><i /></div>
            <div className="fallback-grove grove-right"><i /><i /><i /></div>
            <div className="fallback-boat boat-one"><i /></div>
            <div className="fallback-boat boat-two"><i /></div>
            <div className="fallback-boat boat-three"><i /></div>
          </div>
          <div className="fallback-island-side" />
        </div>
      </div>
      <canvas
        ref={canvasRef}
        tabIndex={rendererMode === 'three' ? 0 : -1}
        role="img"
        aria-label="Three-dimensional miniature of Wat Arun, Bangkok riverfront and long-tail boats. Drag or use the arrow keys to rotate."
        aria-hidden={rendererMode !== 'three'}
        data-testid="canvas-bangkok-diorama"
      />
    </div>
  );
}
