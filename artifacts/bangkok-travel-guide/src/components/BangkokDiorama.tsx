import { useEffect, useRef, useState } from 'react';

type DioramaProps = { onReady: () => void };
type RendererMode = 'pending' | 'three' | 'fallback';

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

        const scene = new THREE.Scene();
        scene.background = new THREE.Color('#dfb77f');
        scene.fog = new THREE.Fog('#dfb77f', 14, 28);
        const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 80);
        camera.position.set(8.8, 8.2, 10.8);
        camera.lookAt(0, 0.8, 0);
        renderer = new THREE.WebGLRenderer({ canvas, context, antialias: true, alpha: false, powerPreference: 'low-power' });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.18;

        scene.add(new THREE.HemisphereLight('#fff0cc', '#435e56', 2.15));
        const sun = new THREE.DirectionalLight('#ffe0a0', 3.2);
        sun.position.set(-5, 10, 5);
        scene.add(sun);
        const fill = new THREE.DirectionalLight('#83a8a1', 1.25);
        fill.position.set(5, 6, -7);
        scene.add(fill);

        const city = new THREE.Group();
        scene.add(city);
        const materials = {
          earth: new THREE.MeshStandardMaterial({ color: '#d8bb87', roughness: 0.92 }),
          land: new THREE.MeshStandardMaterial({ color: '#789477', roughness: 1 }),
          river: new THREE.MeshStandardMaterial({ color: '#4d9291', roughness: 0.3, metalness: 0.08 }),
          riverLight: new THREE.MeshStandardMaterial({ color: '#9ec5b2', roughness: 0.38 }),
          temple: new THREE.MeshStandardMaterial({ color: '#e8d4a8', roughness: 0.83 }),
          coral: new THREE.MeshStandardMaterial({ color: '#bc7057', roughness: 0.84 }),
          roof: new THREE.MeshStandardMaterial({ color: '#365e58', roughness: 0.78 }),
          ink: new THREE.MeshStandardMaterial({ color: '#354e48', roughness: 0.88 }),
          gold: new THREE.MeshStandardMaterial({ color: '#d9a95f', metalness: 0.23, roughness: 0.48 }),
          foliage: new THREE.MeshStandardMaterial({ color: '#557d65', roughness: 0.95 }),
          foliageLight: new THREE.MeshStandardMaterial({ color: '#86a170', roughness: 0.94 }),
          window: new THREE.MeshStandardMaterial({ color: '#eabf78', emissive: '#8b5f32', emissiveIntensity: 0.22 }),
          hull: new THREE.MeshStandardMaterial({ color: '#6d4939', roughness: 0.68 }),
          sail: new THREE.MeshStandardMaterial({ color: '#ede0c1', roughness: 0.9 }),
        };

        const addMesh = (geometry: import('three').BufferGeometry, material: import('three').Material, x: number, y: number, z: number, parent = city) => {
          const mesh = new THREE.Mesh(geometry, material);
          mesh.position.set(x, y, z);
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          parent.add(mesh);
          return mesh;
        };
        const box = (x: number, y: number, z: number, w: number, h: number, d: number, material: import('three').Material, parent = city) =>
          addMesh(new THREE.BoxGeometry(w, h, d), material, x, y + h / 2, z, parent);
        const cylinder = (x: number, y: number, z: number, top: number, bottom: number, h: number, material: import('three').Material, parent = city, radial = 10) =>
          addMesh(new THREE.CylinderGeometry(top, bottom, h, radial), material, x, y + h / 2, z, parent);
        const sphere = (x: number, y: number, z: number, scale: [number, number, number], material: import('three').Material, parent = city) => {
          const mesh = addMesh(new THREE.SphereGeometry(1, 9, 7), material, x, y, z, parent);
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
        tiers.forEach((tier, index) => {
          cylinder(towerX, tier.y, towerZ, tier.r * 0.73, tier.r, tier.h, index % 2 ? materials.temple : materials.coral, city, 12);
          cylinder(towerX, tier.y + tier.h * 0.11, towerZ, tier.r * 1.02, tier.r * 1.07, 0.075, materials.gold, city, 12);
          cylinder(towerX, tier.y + tier.h * 0.57, towerZ, tier.r * 0.84, tier.r * 0.89, 0.055, materials.temple, city, 12);
          for (let i = 0; i < 8; i += 1) {
            const a = (i / 8) * Math.PI * 2;
            const radius = tier.r * 0.86;
            sphere(towerX + Math.cos(a) * radius, tier.y + tier.h * 0.4, towerZ + Math.sin(a) * radius, [0.045, tier.h * 0.16, 0.045], i % 2 ? materials.gold : materials.temple);
          }
        });
        cylinder(towerX, 2.58, towerZ, 0.055, 0.12, 0.48, materials.gold, city, 8);
        addMesh(new THREE.ConeGeometry(0.105, 0.45, 8), materials.gold, towerX, 3.0, towerZ);
        // Four smaller corner spires give the landmark its unmistakable silhouette.
        [[-0.82, -0.72], [0.52, -0.72], [-0.82, 0.18], [0.52, 0.18]].forEach(([x, z], i) => {
          cylinder(x, 0.28, z, 0.07, 0.15, 0.48, i % 2 ? materials.coral : materials.temple, city, 9);
          addMesh(new THREE.ConeGeometry(0.13, 0.58, 8), materials.gold, x, 0.91, z);
        });
        // Low roofs around the temple, picked out in deep river-teal and old coral.
        for (let i = 0; i < 3; i += 1) {
          const x = -1.35 + i * 0.55;
          box(x, 0.12, 0.42, 0.44, 0.32, 0.36, materials.temple);
          addMesh(new THREE.ConeGeometry(0.34, 0.42, 4), i % 2 ? materials.roof : materials.coral, x, 0.67, 0.42);
        }

        // Riverfront shophouses, with sunlit windows and hand-built rooflines.
        const blocks = [
          { x: -3.72, z: -1.14, w: 1.2, h: 0.72, mat: materials.temple },
          { x: -2.58, z: -1.48, w: 0.92, h: 1.05, mat: materials.coral },
          { x: 1.56, z: -1.2, w: 1.04, h: 0.84, mat: materials.temple },
          { x: 2.68, z: -1.52, w: 0.88, h: 1.16, mat: materials.ink },
          { x: 3.73, z: -1.19, w: 1.12, h: 0.76, mat: materials.coral },
        ];
        blocks.forEach(({ x, z, w, h, mat }, index) => {
          box(x, 0.02, z, w, h, 0.88, mat);
          box(x, h + 0.02, z, w + 0.12, 0.1, 0.96, index % 2 ? materials.roof : materials.coral);
          for (let row = 0; row < Math.max(1, Math.floor(h / 0.27)); row += 1) {
            for (let col = 0; col < 2; col += 1) {
              box(x + (col ? 0.22 : -0.22), 0.17 + row * 0.25, z + 0.451, 0.11, 0.11, 0.035, materials.window);
            }
          }
          if (index % 2 === 0) {
            addMesh(new THREE.ConeGeometry(w * 0.64, 0.34, 4), materials.roof, x, h + 0.37, z);
          }
        });
        // Tiny skyline beyond the riverfront, kept low so the temple stays the hero.
        [-4.05, -3.1, 2.95, 4.1].forEach((x, i) => {
          const h = 0.62 + (i % 2) * 0.4;
          box(x, 0, -2.56, 0.52, h, 0.46, i % 2 ? materials.ink : materials.coral);
          for (let row = 0; row < 3; row += 1) box(x, 0.14 + row * 0.18, -2.315, 0.08, 0.065, 0.025, materials.window);
        });

        // Trees: individual trunks with clustered canopies, not billboard foliage.
        const tree = (x: number, z: number, size = 1) => {
          cylinder(x, 0.02, z, 0.055 * size, 0.075 * size, 0.4 * size, materials.coral, city, 6);
          sphere(x, 0.55 * size, z, [0.32 * size, 0.38 * size, 0.3 * size], materials.foliage);
          sphere(x - 0.18 * size, 0.47 * size, z + 0.08 * size, [0.22 * size, 0.27 * size, 0.22 * size], materials.foliageLight);
          sphere(x + 0.16 * size, 0.5 * size, z - 0.08 * size, [0.2 * size, 0.24 * size, 0.2 * size], materials.foliage);
        };
        [[-4.35, -0.18, 0.85], [-3.2, -0.32, 0.7], [-2.06, -0.05, 0.62], [1.28, -0.02, 0.75], [2.2, -0.18, 0.6], [3.3, -0.23, 0.8], [4.2, 0.05, 0.66]].forEach(([x, z, s]) => tree(x, z, s));

        // Long-tail boats float across the near water; wake lines catch the last light.
        const boat = (x: number, z: number, scale: number, color: import('three').Material, rotation: number) => {
          const craft = new THREE.Group();
          craft.position.set(x, -0.01, z);
          craft.rotation.y = rotation;
          craft.scale.setScalar(scale);
          city.add(craft);
          const hull = addMesh(new THREE.CapsuleGeometry(0.16, 0.9, 3, 8), color, 0, 0.06, 0, craft);
          hull.scale.set(0.68, 0.5, 0.72);
          box(0, 0.14, 0, 0.62, 0.17, 0.2, materials.roof, craft);
          box(0, 0.31, 0, 0.045, 0.43, 0.045, materials.hull, craft);
          const sail = addMesh(new THREE.ConeGeometry(0.22, 0.52, 4), materials.sail, 0, 0.55, 0, craft);
          sail.rotation.z = Math.PI;
          return craft;
        };
        boat(-2.5, 1.78, 0.9, materials.hull, -0.24);
        boat(1.38, 2.5, 0.62, materials.coral, 0.19);
        boat(3.45, 1.15, 0.52, materials.roof, -0.18);
        for (let row = 0; row < 5; row += 1) {
          const z = 0.75 + row * 0.42;
          const pts = [];
          for (let i = 0; i <= 24; i += 1) {
            const x = -4.45 + (i / 24) * 8.9;
            pts.push(new THREE.Vector3(x, -0.075 + row * 0.003, z + Math.sin(i * 0.36 + row) * 0.035));
          }
          const curve = new THREE.CatmullRomCurve3(pts);
          addMesh(new THREE.TubeGeometry(curve, 36, 0.008 + (row % 2) * 0.003, 4, false), materials.riverLight, 0, 0, 0);
        }
        // A few riverbank palms add a soft, unmistakably tropical edge.
        [[-4.38, -0.75], [4.22, -0.62]].forEach(([x, z]) => {
          cylinder(x, 0.04, z, 0.035, 0.055, 0.92, materials.coral, city, 6).rotation.z = -0.08;
          for (let i = 0; i < 6; i += 1) {
            const angle = (i / 6) * Math.PI * 2;
            const frond = addMesh(new THREE.ConeGeometry(0.11, 0.75, 4), materials.foliage, x + Math.cos(angle) * 0.26, 0.95, z + Math.sin(angle) * 0.26);
            frond.rotation.z = Math.cos(angle) * 0.78;
            frond.rotation.x = Math.sin(angle) * 0.78;
          }
        });

        let width = 0;
        let height = 0;
        const resize = () => {
          const rect = host.getBoundingClientRect();
          width = Math.max(1, rect.width);
          height = Math.max(1, rect.height);
          renderer?.setSize(width, height, false);
          camera.aspect = width / height;
          camera.position.set(8.8, width < 480 ? 9.4 : 8.2, 10.8);
          camera.lookAt(0, 0.8, 0);
          camera.updateProjectionMatrix();
          draw();
        };
        const draw = () => renderer?.render(scene, camera);
        const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        let dragging = false;
        let lastX = 0;
        let lastY = 0;
        let targetY = 0;
        let targetX = 0;
        const down = (event: PointerEvent) => {
          dragging = true;
          lastX = event.clientX;
          lastY = event.clientY;
          canvas.setPointerCapture(event.pointerId);
        };
        const move = (event: PointerEvent) => {
          if (!dragging) return;
          targetY += (event.clientX - lastX) * 0.009;
          targetX = Math.max(-0.13, Math.min(0.16, targetX + (event.clientY - lastY) * 0.003));
          lastX = event.clientX;
          lastY = event.clientY;
          city.rotation.y = targetY;
          city.rotation.x = targetX;
          draw();
        };
        const up = () => { dragging = false; };
        const keydown = (event: KeyboardEvent) => {
          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
          event.preventDefault();
          targetY += event.key === 'ArrowLeft' ? -0.12 : event.key === 'ArrowRight' ? 0.12 : 0;
          targetX = Math.max(-0.13, Math.min(0.16, targetX + (event.key === 'ArrowUp' ? -0.04 : event.key === 'ArrowDown' ? 0.04 : 0)));
          city.rotation.y = targetY;
          city.rotation.x = targetX;
          draw();
        };
        canvas.addEventListener('pointerdown', down);
        canvas.addEventListener('pointermove', move);
        canvas.addEventListener('pointerup', up);
        canvas.addEventListener('pointercancel', up);
        canvas.addEventListener('keydown', keydown);
        const observer = new ResizeObserver(resize);
        observer.observe(host);
        resize();

        if (!reduceMotion) {
          const animate = () => {
            if (disposed) return;
            if (!dragging) city.rotation.y += (targetY + Math.sin(performance.now() * 0.00022) * 0.035 - city.rotation.y) * 0.018;
            renderer?.render(scene, camera);
            renderFrame = requestAnimationFrame(animate);
          };
          renderFrame = requestAnimationFrame(animate);
        }
        cleanup = () => {
          observer.disconnect();
          canvas.removeEventListener('pointerdown', down);
          canvas.removeEventListener('pointermove', move);
          canvas.removeEventListener('pointerup', up);
          canvas.removeEventListener('pointercancel', up);
          canvas.removeEventListener('keydown', keydown);
          scene.traverse((object) => {
            if (object instanceof THREE.Mesh) {
              object.geometry.dispose();
              if (Array.isArray(object.material)) object.material.forEach((material) => material.dispose());
              else object.material.dispose();
            }
          });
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
