import { useEffect, useRef } from "react";
import * as THREE from "three";
import { SPECS, TapeFactory, TapeRoll, TapeStrip, addStudioLights, arcPath, createRenderer, prefersReducedMotion, radiusFor, shadowGround, type TapeKind } from "./tapeKit";

export interface CutEvent {
  id: number;
  rollId: string;
  original: number;
  before: number;
  cut: number;
  after: number;
}

interface Props {
  kind: TapeKind;
  original: number;
  available: number;
  /** Valid cutting length currently entered (0 when none). */
  cut: number;
  event: CutEvent | null;
  onDone?: () => void;
  cutLabel: string;
  remainingLabel: string;
}

const LEAD = 0.3; // free tape end beyond the roll footprint (roll units)
const MAX_VIS = 1.55; // visual length used for a full roll
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp01 = (t: number) => Math.max(0, Math.min(1, t));

/**
 * Physically connected cutting visual for the selected roll. Roll diameter reflects the
 * real remaining length, the pulled strip reflects the entered cutting length, and on a
 * confirmed cut the blade slices at that point and the cut piece separates from the roll.
 */
export default function CuttingScene(props: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cutLabelRef = useRef<HTMLSpanElement>(null);
  const remLabelRef = useRef<HTMLSpanElement>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const apiRef = useRef<{ kick: () => void } | null>(null);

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
    const kind = props.kind;
    const spec = SPECS[kind];
    const factory = new TapeFactory(renderer);
    const scene = new THREE.Scene();
    addStudioLights(scene, factory, 5);
    const ground = shadowGround(30, 0.22);
    scene.add(ground);

    const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 60);
    const target = new THREE.Vector3(-0.15, 0.35, 0);

    const unit = 0.85 / spec.outer; // normalises every tape type to a similar on-screen size
    const roll = new TapeRoll(factory, kind);
    const orient = new THREE.Group();
    orient.rotation.x = Math.PI / 2; // roll axis towards the camera, sitting on the table
    orient.scale.setScalar(unit);
    orient.add(roll.group);
    const wrapper = new THREE.Group();
    wrapper.rotation.y = -0.32;
    wrapper.add(orient);
    scene.add(wrapper);

    const thickness = Math.max(spec.thickness, 0.012);
    const uScale = 3 / (2 * Math.PI * spec.outer);
    const stub = new TapeStrip(roll.mats.surface, spec.width, thickness, uScale);
    const pieceMat = factory.track(roll.mats.surface.clone());
    pieceMat.transparent = true;
    const piece = new TapeStrip(pieceMat, spec.width, thickness, uScale);
    roll.group.add(stub.mesh, piece.mesh);
    piece.mesh.visible = false;

    // Cut-position marker on the tape surface.
    const markerMat = factory.track(new THREE.MeshBasicMaterial({ color: "#7952b3", transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
    const marker = new THREE.Mesh(new THREE.PlaneGeometry(0.012, spec.width * 1.08), markerMat);
    roll.group.add(marker);

    // Utility blade with handle; local frame: X along the strip, Y across width, +Z towards the table.
    const blade = new THREE.Group();
    const bw = spec.width * 0.95 + 0.12;
    const shape = new THREE.Shape();
    shape.moveTo(-bw / 2, 0);
    shape.lineTo(bw / 2, 0);
    shape.lineTo(bw / 2 + 0.07, 0.3);
    shape.lineTo(-bw / 2 - 0.02, 0.3);
    shape.closePath();
    const bladeGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.014, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1 });
    bladeGeo.translate(0, 0, -0.007);
    bladeGeo.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0)));
    const steel = factory.track(new THREE.MeshPhysicalMaterial({ color: "#d4d8de", metalness: 1, roughness: 0.2, envMap: factory.envMap, envMapIntensity: 1.3, clearcoat: 0.5 }));
    const bladeMesh = new THREE.Mesh(bladeGeo, steel);
    bladeMesh.castShadow = true;
    const handleGeo = new THREE.BoxGeometry(0.07, bw * 1.05, 0.3);
    const handleMat = factory.track(new THREE.MeshPhysicalMaterial({ color: "#3d3160", roughness: 0.45, clearcoat: 0.6, clearcoatRoughness: 0.3 }));
    const handle = new THREE.Mesh(handleGeo, handleMat);
    handle.position.z = -0.3 - 0.15;
    handle.castShadow = true;
    const gripGeo = new THREE.BoxGeometry(0.075, bw * 0.6, 0.12);
    const gripMat = factory.track(new THREE.MeshPhysicalMaterial({ color: "#b69ae8", roughness: 0.6 }));
    const grip = new THREE.Mesh(gripGeo, gripMat);
    grip.position.z = -0.48;
    blade.add(bladeMesh, handle, grip);
    roll.group.add(blade);

    /**
     * Frames the camera so the whole composition (full-size roll, longest strip and raised
     * blade) is centred in the preview box with balanced margins at any aspect ratio.
     */
    const dir = new THREE.Vector3(0.1, 0.8, 1).normalize();
    const fit = () => {
      const w = canvas.clientWidth || 1;
      const h = canvas.clientHeight || 1;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();

      const prevR = roll.radius;
      const prevY = wrapper.position.y;
      roll.setRadius(spec.outer);
      wrapper.position.y = (spec.outer + thickness) * unit;
      scene.updateMatrixWorld(true);
      const pts: THREE.Vector3[] = [];
      const R = spec.outer;
      // Points on the real roll rims (an axis-aligned box would over-estimate the size).
      for (let i = 0; i < 24; i++) {
        const th = (i / 24) * Math.PI * 2;
        for (const y of [spec.width / 2, -spec.width / 2]) pts.push(roll.group.localToWorld(new THREE.Vector3(Math.cos(th) * R, y, Math.sin(th) * R)));
      }
      const cutX = R + LEAD;
      const local = [
        [cutX + MAX_VIS + 0.15, spec.width / 2, R],
        [cutX + MAX_VIS + 0.15, -spec.width / 2, R],
        [cutX, bw / 2 + 0.05, R - 0.75 - 0.62],
        [cutX, -bw / 2 - 0.05, R - 0.75 - 0.62],
      ];
      local.forEach(([x, y, z]) => pts.push(roll.group.localToWorld(new THREE.Vector3(x, y, z))));
      roll.setRadius(prevR);
      wrapper.position.y = prevY;

      // The roll sits exactly at the centre of the box; the camera distance is chosen so the
      // longest strip and the raised blade still fit inside with balanced margins.
      roll.setRadius(spec.outer);
      wrapper.position.y = (spec.outer + thickness) * unit;
      scene.updateMatrixWorld(true);
      const center = roll.group.getWorldPosition(new THREE.Vector3());
      roll.setRadius(prevR);
      wrapper.position.y = prevY;
      const ndc = new THREE.Vector3();
      const fitsAt = (d: number) => {
        camera.position.copy(center).addScaledVector(dir, d);
        camera.lookAt(center);
        camera.updateMatrixWorld();
        return pts.every((p) => {
          ndc.copy(p).project(camera);
          return Math.abs(ndc.x) <= 0.93 && Math.abs(ndc.y) <= 0.86;
        });
      };
      let lo = 0.5;
      let hi = 80;
      for (let i = 0; i < 32; i++) {
        const mid = (lo + hi) / 2;
        if (fitsAt(mid)) hi = mid;
        else lo = mid;
      }
      fitsAt(hi);
      if (import.meta.env.DEV) {
        const ex = pts.map((p) => p.clone().project(camera)).reduce((m, v) => ({ x0: Math.min(m.x0, v.x), x1: Math.max(m.x1, v.x), y0: Math.min(m.y0, v.y), y1: Math.max(m.y1, v.y) }), { x0: 9, x1: -9, y0: 9, y1: -9 });
        console.debug("[cut-fit]", w, h, hi.toFixed(2), JSON.stringify(ex));
      }
      target.copy(center);
    };

    // Displayed state (smoothed towards the props).
    const visFor = (cut: number, original: number) => (cut > 0 && original > 0 ? Math.max(0.35, (cut / original) * MAX_VIS) : 0);
    let shownVis = visFor(props.cut, props.original);
    let shownRem = props.available - props.cut;
    let anim: { ev: CutEvent; t: number } | null = null;
    let lastEventId = props.event?.id ?? 0;
    let raf = 0;
    let last = performance.now();
    const tmp = new THREE.Vector3();

    const project = (local: THREE.Vector3, el: HTMLElement | null, visible: boolean) => {
      if (!el) return;
      if (!visible) {
        el.style.opacity = "0";
        return;
      }
      tmp.copy(local);
      roll.group.localToWorld(tmp);
      tmp.project(camera);
      const x = ((tmp.x + 1) / 2) * canvas.clientWidth;
      const y = ((1 - tmp.y) / 2) * canvas.clientHeight;
      el.style.opacity = "1";
      el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
    };

    const build = () => {
      const p = propsRef.current;
      let vis = shownVis;
      let rem = shownRem;
      let bladeZ: number;
      let bladeVisible = vis > 0.01;
      let split = false;
      let slide = 0;
      let fade = 1;
      const original = anim ? anim.ev.original : p.original;
      if (anim) {
        const t = anim.t;
        vis = visFor(anim.ev.cut, anim.ev.original);
        rem = anim.ev.after;
        const down = ease(clamp01(t / 0.45));
        const up = ease(clamp01((t - 0.55) / 0.35));
        bladeVisible = true;
        split = t >= 0.42;
        slide = ease(clamp01((t - 0.5) / 0.9)) * 0.75;
        fade = 1 - clamp01((t - 1.0) / 0.6);
        const idle = -0.75;
        const depth = 0.02;
        bladeZ = THREE.MathUtils.lerp(idle, depth, down) + (depth - idle) * -up;
      } else bladeZ = -0.75;

      const R = radiusFor(spec, Math.max(0, rem), original || 1);
      roll.setRadius(R);
      wrapper.position.y = (R + thickness) * unit;
      const r = R + thickness / 2;
      const base = arcPath(r, Math.PI / 2 + 0.95, Math.PI / 2, 14);
      const segs = 24;
      // The tape leaves the roll at its contact point (x = 0); the blade cuts just past the roll.
      const cutAt = R + LEAD;
      const end = cutAt + vis;
      if (!split) {
        for (let i = 1; i <= segs; i++) base.push(new THREE.Vector2((end * i) / segs, r));
        stub.update(base);
        piece.mesh.visible = false;
      } else {
        for (let i = 1; i <= 6; i++) base.push(new THREE.Vector2((cutAt * i) / 6 - 0.004, r));
        stub.update(base);
        const pp: THREE.Vector2[] = [];
        for (let i = 0; i <= segs; i++) pp.push(new THREE.Vector2(cutAt + 0.004 + slide + ((end - cutAt) * i) / segs, r));
        piece.update(pp, cutAt);
        piece.mesh.visible = fade > 0.01;
        pieceMat.opacity = fade;
      }
      // Unwinding rotation corresponds to the pulled length.
      roll.spin.rotation.y = (vis + cutAt) / R;
      blade.visible = bladeVisible;
      blade.position.set(cutAt, 0, r - thickness / 2 + bladeZ);
      marker.visible = vis > 0.01 && !split;
      marker.position.set(cutAt, 0, r - thickness / 2 - 0.002);

      scene.updateMatrixWorld();
      project(new THREE.Vector3(cutAt + vis / 2 + slide, 0, r - 0.05), cutLabelRef.current, vis > 0.01 && fade > 0.3);
      project(new THREE.Vector3(0, 0, -R - 0.08), remLabelRef.current, true);
    };

    const frame = (now: number) => {
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      const p = propsRef.current;
      let active = false;
      if (anim) {
        anim.t += reduced ? 10 : dt;
        if (anim.t >= 1.7) {
          anim = null;
          shownVis = visFor(p.cut, p.original);
          shownRem = p.available - p.cut;
          p.onDone?.();
        }
        active = true;
      } else {
        const tv = visFor(p.cut, p.original);
        const tr = p.available - p.cut;
        const k = reduced ? 1 : Math.min(1, dt * 10);
        shownVis += (tv - shownVis) * k;
        shownRem += (tr - shownRem) * k;
        if (Math.abs(tv - shownVis) < 0.002 && Math.abs(tr - shownRem) < 0.01) {
          shownVis = tv;
          shownRem = tr;
        } else active = true;
      }
      build();
      renderer.render(scene, camera);
      raf = active ? requestAnimationFrame(frame) : 0;
    };
    const kick = () => {
      const p = propsRef.current;
      if (p.event && p.event.id !== lastEventId) {
        lastEventId = p.event.id;
        anim = { ev: p.event, t: 0 };
      }
      if (!raf) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };
    apiRef.current = { kick };

    fit();
    // Paint the first frame immediately rather than waiting for the next animation frame.
    build();
    renderer.render(scene, camera);
    kick();
    if (import.meta.env.DEV)
      ((window as unknown as Record<string, unknown>).__mbStep ??= []) && ((window as unknown as { __mbStep: ((dt: number) => void)[] }).__mbStep.push((dt: number) => {
        const p = propsRef.current;
        if (p.event && p.event.id !== lastEventId) {
          lastEventId = p.event.id;
          anim = { ev: p.event, t: 0 };
        }
        cancelAnimationFrame(raf);
        raf = 0;
        last = performance.now() - dt * 1000;
        frame(performance.now());
        cancelAnimationFrame(raf);
        raf = 0;
      }));
    const ro = new ResizeObserver(() => {
      fit();
      kick();
    });
    ro.observe(canvas);

    return () => {
      apiRef.current = null;
      cancelAnimationFrame(raf);
      ro.disconnect();
      stub.dispose();
      piece.dispose();
      roll.dispose();
      marker.geometry.dispose();
      bladeGeo.dispose();
      handleGeo.dispose();
      gripGeo.dispose();
      ground.geometry.dispose();
      (ground.material as THREE.Material).dispose();
      factory.dispose();
      renderer.dispose();
    };
    // The scene is rebuilt only when the tape material changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.kind]);

  useEffect(() => {
    apiRef.current?.kick();
  }, [props.cut, props.available, props.original, props.event]);

  return (
    <div className="cut-stage">
      <canvas ref={canvasRef} aria-label={`Tape cutting preview: ${props.cutLabel}, ${props.remainingLabel}`} role="img" />
      <span ref={cutLabelRef} className="cut-tag cut">{props.cutLabel}</span>
      <span ref={remLabelRef} className="cut-tag rem">{props.remainingLabel}</span>
    </div>
  );
}
