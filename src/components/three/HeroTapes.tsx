import { useEffect, useRef } from "react";
import * as THREE from "three";
import { SPECS, TapeFactory, TapeRoll, addStudioLights, createRenderer, prefersReducedMotion, shadowGround, type TapeKind } from "./tapeKit";

interface Placement {
  kind: TapeKind;
  x: number;
  z: number;
  scale: number;
  yaw: number;
  pose: "edge" | "flat";
  stackOn?: number; // index of a flat roll this one rests on
}

// Balanced, non-overlapping studio product display: four large rolls on edge at the back,
// three prominent rolls in the middle, and four flat stacks across the front.
const LAYOUT: Placement[] = [
  // Back row (standing on edge)
  { kind: "foil", x: -4.35, z: -2.55, scale: 1.85, yaw: 0.12, pose: "edge" },
  { kind: "fabric", x: -1.45, z: -2.55, scale: 1.82, yaw: -0.06, pose: "edge" },
  { kind: "transparent", x: 1.45, z: -2.55, scale: 1.8, yaw: 0.08, pose: "edge" },
  { kind: "masking", x: 4.35, z: -2.55, scale: 1.85, yaw: -0.11, pose: "edge" },
  // Middle row (standing on edge)
  { kind: "foam-black", x: -3.45, z: -0.35, scale: 1.98, yaw: 0.13, pose: "edge" },
  { kind: "double-sided", x: 0.0, z: -0.35, scale: 1.98, yaw: -0.06, pose: "edge" },
  { kind: "pvc", x: 3.45, z: -0.35, scale: 3.25, yaw: -0.16, pose: "edge" },
  // Front row (flat rolls & stacks)
  { kind: "masking", x: -4.25, z: 2.05, scale: 1.85, yaw: 0.14, pose: "flat" },
  { kind: "fabric", x: -4.25, z: 2.05, scale: 1.72, yaw: -0.35, pose: "flat", stackOn: 7 },
  { kind: "foil", x: -1.42, z: 2.15, scale: 1.82, yaw: 0.05, pose: "flat" },
  { kind: "double-sided", x: -1.42, z: 2.15, scale: 1.72, yaw: 0.55, pose: "flat", stackOn: 9 },
  { kind: "foam-white", x: 1.55, z: 2.05, scale: 1.82, yaw: 0.35, pose: "flat" },
  { kind: "pvc", x: 1.55, z: 2.05, scale: 2.95, yaw: 0.85, pose: "flat", stackOn: 11 },
  { kind: "masking", x: 4.5, z: 2.05, scale: 1.82, yaw: -0.1, pose: "flat" },
  { kind: "transparent", x: 4.5, z: 2.05, scale: 1.75, yaw: 0.3, pose: "flat", stackOn: 13 },
  { kind: "pvc", x: 4.5, z: 2.05, scale: 2.65, yaw: -0.55, pose: "flat", stackOn: 14 },
];

interface Body {
  wrapper: THREE.Group;
  roll: TapeRoll;
  rest: number;
  start: number;
  y: number;
  v: number;
  delay: number;
  landed: boolean;
  settled: boolean;
  landTime: number;
  wobble: number;
  tiltX: number;
  tiltZ: number;
  spin0: number;
  axis: number; // wobble direction
}

export default function HeroTapes({ onReady }: { onReady?: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = createRenderer(canvas);
    } catch {
      return;
    }
    const reduced = prefersReducedMotion();
    const factory = new TapeFactory(renderer);
    const scene = new THREE.Scene();
    addStudioLights(scene, factory, 14);
    scene.environmentIntensity = 0.72;
    scene.add(shadowGround(60, 0.19));

    const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 100);
    const target = new THREE.Vector3(0.0, 0.78, 0.15);

    const bodies: Body[] = LAYOUT.map((p, i) => {
      const roll = new TapeRoll(factory, p.kind);
      const s = roll.spec;
      const orient = new THREE.Group();
      orient.scale.setScalar(p.scale);
      if (p.pose === "edge") orient.rotation.x = Math.PI / 2;
      orient.add(roll.group);
      const wrapper = new THREE.Group();
      wrapper.add(orient);
      wrapper.position.set(p.x, 0, p.z);
      wrapper.rotation.y = p.yaw;
      scene.add(wrapper);
      let rest = p.pose === "edge" ? s.outer * p.scale : (s.width / 2) * p.scale;
      let cur = p.stackOn;
      let stackDepth = 0;
      while (cur !== undefined) {
        const below = LAYOUT[cur];
        rest += SPECS[below.kind].width * below.scale;
        cur = below.stackOn;
        stackDepth++;
      }
      const start = rest + 13.5 + (i % 4) * 0.6;
      return {
        wrapper,
        roll,
        rest,
        start,
        y: reduced ? rest : start,
        v: 0,
        delay: reduced ? 0 : 0.14 + i * 0.052 + stackDepth * 0.16,
        landed: reduced,
        settled: reduced,
        landTime: 0,
        wobble: 0,
        tiltX: (((i * 37) % 10) / 10 - 0.5) * 1.05,
        tiltZ: (((i * 53) % 10) / 10 - 0.5) * 1.05,
        spin0: (i % 2 ? 1 : -1) * (2.8 + (i % 3) * 1.0),
        axis: (i * 1.7) % (Math.PI * 2),
      };
    });

    const fit = () => {
      const w = canvas.clientWidth || 1;
      const h = canvas.clientHeight || 1;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      // Frame the full display tightly so the larger rolls command the hero at every aspect ratio.
      const halfW = 5.05;
      const halfH = 2.25;
      const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const dist = Math.max(halfH / tan, halfW / (tan * camera.aspect));
      const dir = new THREE.Vector3(0, 0.58, 1).normalize();
      camera.position.copy(target).addScaledVector(dir, dist);
      camera.lookAt(target);
      camera.updateProjectionMatrix();
    };

    const G = 46;
    const RESTITUTION = 0.28;
    let raf = 0;
    let last = performance.now();
    let elapsed = 0;
    let visible = true;
    let readyFired = false;

    const step = (dt: number) => {
      elapsed += dt;
      let all = true;
      for (const b of bodies) {
        if (b.settled) continue;
        all = false;
        if (elapsed < b.delay) continue;
        if (!b.landed) {
          b.v -= G * dt;
          b.y += b.v * dt;
          if (b.y <= b.rest) {
            b.y = b.rest;
            const impact = -b.v;
            if (impact < 1.1) {
              b.v = 0;
              b.landed = true;
              b.landTime = elapsed;
              b.wobble = Math.min(0.08, 0.011 * impact + 0.025);
            } else {
              b.v = impact * RESTITUTION;
              b.wobble = Math.min(0.08, impact * 0.0055);
              b.landTime = elapsed;
            }
          }
        } else if (elapsed - b.landTime > 1.1) {
          b.settled = true;
        }
        const frac = Math.max(0, Math.min(1, (b.y - b.rest) / (b.start - b.rest)));
        const fallingIn = Math.pow(frac, 0.82);
        const tau = elapsed - b.landTime;
        const wob = b.landTime > 0 ? b.wobble * Math.exp(-5.8 * tau) * Math.sin(18 * tau) : 0;
        b.wrapper.position.y = b.y;
        b.wrapper.rotation.x = b.tiltX * fallingIn + Math.cos(b.axis) * wob;
        b.wrapper.rotation.z = b.tiltZ * fallingIn + Math.sin(b.axis) * wob;
        b.roll.spin.rotation.y = b.spin0 * fallingIn;
      }
      return all;
    };

    const render = () => renderer.render(scene, camera);
    const loop = (now: number) => {
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      const done = step(dt);
      render();
      if (!readyFired) {
        readyFired = true;
        onReady?.();
      }
      if (!done && visible) raf = requestAnimationFrame(loop);
      else raf = 0;
    };
    const kick = () => {
      if (!raf) {
        last = performance.now();
        raf = requestAnimationFrame(loop);
      }
    };

    fit();
    bodies.forEach((b) => (b.wrapper.position.y = b.y));
    // Paint the first frame immediately rather than waiting for the next animation frame.
    render();
    kick();
    if (import.meta.env.DEV)
      ((window as unknown as Record<string, unknown>).__mbStep ??= []) && ((window as unknown as { __mbStep: ((dt: number) => void)[] }).__mbStep.push((dt: number) => {
        cancelAnimationFrame(raf);
        raf = 0;
        last = performance.now() - dt * 1000;
        loop(performance.now());
        cancelAnimationFrame(raf);
        raf = 0;
      }));


    const ro = new ResizeObserver(() => {
      fit();
      render();
    });
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible) kick();
    });
    io.observe(canvas);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      bodies.forEach((b) => b.roll.dispose());
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh && m.material instanceof THREE.ShadowMaterial) {
          m.geometry.dispose();
          m.material.dispose();
        }
      });
      factory.dispose();
      renderer.dispose();
    };
  }, [onReady]);

  return <canvas ref={canvasRef} className="tape-canvas" aria-hidden="true" />;
}
