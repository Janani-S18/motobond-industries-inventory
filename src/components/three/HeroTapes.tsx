import { useEffect, useRef } from "react";
import * as THREE from "three";
import { SPECS, TapeFactory, TapeRoll, TapeStrip, addStudioLights, arcPath, createRenderer, prefersReducedMotion, shadowGround, type TapeKind } from "./tapeKit";

interface Placement {
  kind: TapeKind;
  x: number;
  z: number;
  scale: number;
  yaw: number;
  pose: "edge" | "flat";
  stackOn?: number; // index of a flat roll this one rests on
  featured?: boolean; // primary rotating roll with unwinding curved strip
}

// Sculptural product-advertisement composition: tall edge rolls framing the rear,
// prominent industrial rolls in midground, and a featured foreground lavender roll
// rotating slowly while unwinding a curved adhesive strip across the open front stage.
const LAYOUT: Placement[] = [
  // Back row (standing on edge)
  { kind: "foil", x: -4.2, z: -2.55, scale: 1.85, yaw: 0.14, pose: "edge" },
  { kind: "fabric", x: -1.35, z: -2.6, scale: 1.82, yaw: -0.05, pose: "edge" },
  { kind: "transparent", x: 1.45, z: -2.55, scale: 1.8, yaw: 0.08, pose: "edge" },
  { kind: "masking", x: 4.25, z: -2.5, scale: 1.85, yaw: -0.14, pose: "edge" },
  // Midground (standing on edge)
  { kind: "foam-black", x: -3.65, z: -0.35, scale: 1.92, yaw: 0.16, pose: "edge" },
  { kind: "double-sided", x: -0.15, z: -0.45, scale: 1.98, yaw: -0.06, pose: "edge" },
  { kind: "pvc", x: 3.35, z: -0.35, scale: 3.2, yaw: -0.18, pose: "edge" },
  // Featured foreground rotating lavender PVC roll (unwinds curved strip rightward across front stage)
  { kind: "pvc", x: -3.25, z: 2.05, scale: 3.35, yaw: -0.18, pose: "flat", featured: true },
  // Right foreground balanced stack
  { kind: "foam-white", x: 3.85, z: 1.85, scale: 1.78, yaw: 0.35, pose: "flat" },
  { kind: "foil", x: 3.85, z: 1.85, scale: 1.65, yaw: -0.2, pose: "flat", stackOn: 8 },
  { kind: "transparent", x: 3.85, z: 1.85, scale: 1.55, yaw: 0.45, pose: "flat", stackOn: 9 },
  // Accent flat roll tucked cleanly behind right-mid
  { kind: "double-sided", x: 1.35, z: 1.1, scale: 1.68, yaw: 0.4, pose: "flat" },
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

    // Featured main roll + curved unwinding adhesive tape strip in foreground
    const featuredIdx = LAYOUT.findIndex((p) => p.featured);
    const featuredBody = bodies[featuredIdx];
    const fSpec = featuredBody.roll.spec;
    const fThick = Math.max(fSpec.thickness, 0.01);
    const fR = fSpec.outer + fThick * 0.5;
    const strip = new TapeStrip(featuredBody.roll.mats.surface, fSpec.width, fThick, 3 / (2 * Math.PI * fSpec.outer));
    featuredBody.roll.group.add(strip.mesh);

    const cubic = (p0: number, p1: number, p2: number, p3: number, t: number) => {
      const u = 1 - t;
      return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
    };

    const updateUnwoundStrip = (time: number, unwindFrac: number) => {
      const wrap = arcPath(fR, -Math.PI * 0.65, 0, 22);
      const steps = 36;
      const len = Math.max(0.18, unwindFrac);
      const p0x = fR;
      const p0z = 0;
      const p1x = fR;
      const p1z = 0.58 * len;
      const p2x = fR + 0.92 * len;
      const p2z = 0.28 * len;
      const p3x = fR + 1.52 * len;
      const p3z = 0.62 * len;

      for (let k = 1; k <= steps; k++) {
        const t = k / steps;
        const wave = !reduced ? Math.sin(time * 1.5 - t * 3.8) * 0.028 * t * len : 0;
        const x = cubic(p0x, p1x, p2x, p3x, t);
        const z = cubic(p0z, p1z, p2z, p3z, t) + wave;
        wrap.push(new THREE.Vector2(x, z));
      }
      const sOffset = -time * 0.16 * fR;
      strip.update(wrap, sOffset);
    };
    updateUnwoundStrip(0, reduced ? 1 : 0.22);

    const baseCamPos = new THREE.Vector3();
    const pointer = { x: 0, y: 0, sx: 0, sy: 0 };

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
      baseCamPos.copy(target).addScaledVector(dir, dist);
      camera.position.copy(baseCamPos);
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
      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        if (b.settled) continue;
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
          b.wrapper.position.y = b.rest;
          b.wrapper.rotation.x = 0;
          b.wrapper.rotation.z = 0;
          b.roll.spin.rotation.y = 0;
          continue;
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

      if (!reduced) {
        // Slowly rotate the featured lavender roll and smoothly unwind its curved foreground strip
        if (featuredBody.settled) {
          const spinElapsed = Math.max(0, elapsed - featuredBody.landTime - 1.1);
          featuredBody.roll.spin.rotation.y = -spinElapsed * 0.16;
          const unwindT = Math.min(1, Math.max(0.22, (elapsed - featuredBody.landTime - 0.35) / 1.4));
          const eased = 1 - Math.pow(1 - unwindT, 3);
          updateUnwoundStrip(spinElapsed, eased);
        }

        const damp = Math.min(1, dt * 3.8);
        pointer.sx += (pointer.x - pointer.sx) * damp;
        pointer.sy += (pointer.y - pointer.sy) * damp;
        // Slow studio camera drift + gentle pointer parallax so reflections glide across the rolls
        const driftX = Math.sin(elapsed * 0.42) * 0.24;
        const driftY = Math.cos(elapsed * 0.34) * 0.08;
        camera.position.set(
          baseCamPos.x + driftX + pointer.sx * 0.48,
          baseCamPos.y + driftY + pointer.sy * 0.2,
          baseCamPos.z,
        );
        camera.lookAt(target);
      }

      return reduced;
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

    const heroEl = (canvas.closest(".hero") as HTMLElement | null) ?? canvas;
    const onPointerMove = (e: PointerEvent) => {
      if (reduced || e.pointerType === "touch") return;
      const r = heroEl.getBoundingClientRect();
      if (!r.width || !r.height) return;
      pointer.x = ((e.clientX - r.left) / r.width - 0.5) * 2;
      pointer.y = -((e.clientY - r.top) / r.height - 0.5) * 2;
    };
    const onPointerLeave = () => {
      pointer.x = 0;
      pointer.y = 0;
    };
    heroEl.addEventListener("pointermove", onPointerMove, { passive: true });
    heroEl.addEventListener("pointerleave", onPointerLeave, { passive: true });

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      heroEl.removeEventListener("pointermove", onPointerMove);
      heroEl.removeEventListener("pointerleave", onPointerLeave);
      strip.dispose();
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
