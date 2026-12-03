import { useEffect, useRef } from "react";
import * as THREE from "three";
import { TapeFactory, addStudioLights, createRenderer, prefersReducedMotion } from "./tapeKit";

/**
 * A single continuous, gently undulating 3D adhesive tape strip that flows along
 * soft organic waves through the centre of the homepage as the visitor scrolls.
 * No zig-zag corners, no tape roll, and no unwinding animation — just a calm,
 * physical lavender-and-silver strip with subtle studio shimmer.
 */

const TIP = 0.68; // tape tip follows this fraction of the viewport height
const MIN_LEAD = 28; // subtle starting length at the top of the page (px)

interface Sample {
  x: number;
  y: number; // page y (down positive)
  z: number; // gentle 3D elevation above the page
  tilt: number; // subtle banking angle along the wave (radians)
  s: number; // accumulated arc length
}

/**
 * Generates procedural PBR maps for a soft lavender, light lilac, pearl white,
 * and subtle silver adhesive tape with fine, sophisticated micro-glitter facets.
 */
function makeFlowTapeTextures(): {
  map: HTMLCanvasElement;
  bump: HTMLCanvasElement;
  rough: HTMLCanvasElement;
  metal: HTMLCanvasElement;
} {
  const W = 1024;
  const H = 256;

  let seed = 73;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

  // 1) Color map: soft lavender, light lilac, pearl white & subtle silver border
  const map = document.createElement("canvas");
  map.width = W;
  map.height = H;
  const mctx = map.getContext("2d")!;

  const crossGrad = mctx.createLinearGradient(0, 0, 0, H);
  crossGrad.addColorStop(0, "#b9a4de");
  crossGrad.addColorStop(0.08, "#dcd0f4");
  crossGrad.addColorStop(0.35, "#f3edfc");
  crossGrad.addColorStop(0.55, "#fbf9fe");
  crossGrad.addColorStop(0.85, "#e2d5f7");
  crossGrad.addColorStop(0.94, "#cfc0eb");
  crossGrad.addColorStop(1, "#b49ed9");
  mctx.fillStyle = crossGrad;
  mctx.fillRect(0, 0, W, H);

  // Gentle longitudinal lavender-pearl-silver tonal drift
  const longGrad = mctx.createLinearGradient(0, 0, W, 0);
  longGrad.addColorStop(0, "rgba(216, 200, 242, 0.22)");
  longGrad.addColorStop(0.32, "rgba(255, 255, 255, 0.18)");
  longGrad.addColorStop(0.65, "rgba(229, 217, 248, 0.24)");
  longGrad.addColorStop(1, "rgba(216, 200, 242, 0.22)");
  mctx.fillStyle = longGrad;
  mctx.fillRect(0, 0, W, H);

  // Fine longitudinal satin extrusion lines
  for (let i = 0; i < 600; i++) {
    const x = rnd() * W;
    const y = rnd() * H;
    const len = 24 + rnd() * 90;
    mctx.strokeStyle = rnd() > 0.5 ? `rgba(255,255,255,${0.14 + rnd() * 0.16})` : `rgba(148,125,196,${0.03 + rnd() * 0.05})`;
    mctx.lineWidth = 0.6 + rnd() * 0.7;
    mctx.beginPath();
    mctx.moveTo(x, y);
    mctx.lineTo(x + len, y + (rnd() - 0.5) * 0.6);
    mctx.stroke();
  }

  // 2) Bump, Roughness, and Metalness maps for delicate studio-lit shimmer
  const bump = document.createElement("canvas");
  bump.width = W;
  bump.height = H;
  const bctx = bump.getContext("2d")!;
  bctx.fillStyle = "#808080";
  bctx.fillRect(0, 0, W, H);

  const rough = document.createElement("canvas");
  rough.width = W;
  rough.height = H;
  const rctx = rough.getContext("2d")!;
  rctx.fillStyle = "#626262"; // satin base (~0.38 roughness)
  rctx.fillRect(0, 0, W, H);

  const metal = document.createElement("canvas");
  metal.width = W;
  metal.height = H;
  const mtctx = metal.getContext("2d")!;
  mtctx.fillStyle = "#181818"; // subtle pearlescent base
  mtctx.fillRect(0, 0, W, H);

  // Subtle satin grain in bump map
  for (let i = 0; i < 800; i++) {
    const x = rnd() * W;
    const y = rnd() * H;
    bctx.strokeStyle = rnd() > 0.5 ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.1)";
    bctx.lineWidth = 0.7;
    bctx.beginPath();
    bctx.moveTo(x, y);
    bctx.lineTo(x + 16 + rnd() * 44, y);
    bctx.stroke();
  }

  // Fine, sophisticated micro-glitter particles catching studio light
  const glitterCount = 520;
  for (let i = 0; i < glitterCount; i++) {
    const gx = rnd() * W;
    const gy = 8 + rnd() * (H - 16);
    const gr = 0.7 + rnd() * 1.15;
    const isSilver = rnd() > 0.45;

    // Crisp pearl-white or soft silver-lilac fleck
    mctx.fillStyle = isSilver ? `rgba(244, 242, 252, ${0.55 + rnd() * 0.35})` : `rgba(255, 255, 255, ${0.65 + rnd() * 0.3})`;
    mctx.beginPath();
    mctx.arc(gx, gy, gr, 0, Math.PI * 2);
    mctx.fill();

    // Low roughness + subtle metallic facet so light glints naturally as the tape curves
    rctx.fillStyle = rnd() > 0.3 ? "#141414" : "#242424";
    rctx.beginPath();
    rctx.arc(gx, gy, gr * 1.1, 0, Math.PI * 2);
    rctx.fill();

    mtctx.fillStyle = isSilver ? "#b8b8b8" : "#888888";
    mtctx.beginPath();
    mtctx.arc(gx, gy, gr * 1.05, 0, Math.PI * 2);
    mtctx.fill();

    bctx.fillStyle = rnd() > 0.5 ? "rgba(255,255,255,0.35)" : "rgba(0,0,0,0.25)";
    bctx.beginPath();
    bctx.arc(gx, gy, gr, 0, Math.PI * 2);
    bctx.fill();
  }

  return { map, bump, rough, metal };
}

/**
 * Builds a single continuous, softly undulating organic wave path centred around
 * `baseX` (the horizontal middle of the page) so it flows gracefully down through
 * the homepage sections without sharp turns or angular zig-zags.
 */
function buildOrganicWavePath(startY: number, endY: number, baseX: number, amp: number): Sample[] {
  const samples: Sample[] = [];
  const totalY = Math.max(240, endY - startY);
  const stepY = 10;
  const count = Math.ceil(totalY / stepY);

  let s = 0;
  let prevX = baseX;
  let prevY = startY;

  for (let i = 0; i <= count; i++) {
    const y = startY + (totalY * i) / count;
    const dy = y - startY;

    // Two gentle, long-wavelength harmonics for a calm, natural ribbon flow around the centre
    const w1 = dy * 0.0072;
    const w2 = dy * 0.0033 + 1.1;
    const x = baseX + amp * (0.72 * Math.sin(w1) + 0.28 * Math.sin(w2));

    // Gentle 3D elevation & subtle banking as the strip curves
    const z = 9 + 5.5 * Math.sin(dy * 0.0065 + 0.6) + 2.5 * Math.cos(dy * 0.011);
    const dxDy = amp * (0.72 * 0.0072 * Math.cos(w1) + 0.28 * 0.0033 * Math.cos(w2));
    const tilt = Math.atan(dxDy) * 0.85 + 0.08 * Math.sin(dy * 0.0055);

    if (i > 0) s += Math.hypot(x - prevX, y - prevY);
    samples.push({ x, y, z, tilt, s });
    prevX = x;
    prevY = y;
  }

  return samples;
}

function lengthForY(samples: Sample[], targetY: number) {
  if (!samples.length) return 0;
  if (targetY <= samples[0].y) return 0;
  let lo = 0;
  let hi = samples.length - 1;
  if (targetY >= samples[hi].y) return samples[hi].s;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].y < targetY) lo = mid;
    else hi = mid;
  }
  const a = samples[lo];
  const b = samples[hi];
  const f = b.y > a.y ? (targetY - a.y) / (b.y - a.y) : 1;
  return a.s + (b.s - a.s) * f;
}

function pointAt(samples: Sample[], s: number): Sample {
  let lo = 0;
  let hi = samples.length - 1;
  if (s <= 0) return samples[0];
  if (s >= samples[hi].s) return samples[hi];
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].s < s) lo = mid;
    else hi = mid;
  }
  const a = samples[lo];
  const b = samples[hi];
  const f = (s - a.s) / Math.max(1e-6, b.s - a.s);
  return {
    x: a.x + (b.x - a.x) * f,
    y: a.y + (b.y - a.y) * f,
    z: a.z + (b.z - a.z) * f,
    tilt: a.tilt + (b.tilt - a.tilt) * f,
    s,
  };
}

interface StripSample {
  p: THREE.Vector3;
  n: THREE.Vector3;
  b: THREE.Vector3;
  s: number;
}

/**
 * Writes a true 3D extruded tape strip with top surface, underside, and left/right
 * thickness edges (material group 0 = face, material group 1 = edges).
 */
function write3DTape(geometry: THREE.BufferGeometry, pts: StripSample[], halfW: number, halfT: number, uScale: number) {
  const n = pts.length;
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const faceIdx: number[] = [];
  const edgeIdx: number[] = [];

  const pushStrip = (
    offsetA: (pt: StripSample) => THREE.Vector3,
    offsetB: (pt: StripSample) => THREE.Vector3,
    normalFn: (pt: StripSample) => THREE.Vector3,
    targetIdx: number[],
    v0: number,
    v1: number,
  ) => {
    const base = pos.length / 3;
    for (let i = 0; i < n; i++) {
      const pt = pts[i];
      const a = offsetA(pt);
      const b = offsetB(pt);
      const nm = normalFn(pt);
      pos.push(a.x, a.y, a.z, b.x, b.y, b.z);
      nor.push(nm.x, nm.y, nm.z, nm.x, nm.y, nm.z);
      uv.push(pt.s * uScale, v0, pt.s * uScale, v1);
    }
    const va = new THREE.Vector3();
    const vb = new THREE.Vector3();
    const vc = new THREE.Vector3();
    for (let i = 0; i < n - 1; i++) {
      const a = base + i * 2;
      va.set(pos[a * 3], pos[a * 3 + 1], pos[a * 3 + 2]);
      vb.set(pos[(a + 1) * 3], pos[(a + 1) * 3 + 1], pos[(a + 1) * 3 + 2]);
      vc.set(pos[(a + 2) * 3], pos[(a + 2) * 3 + 1], pos[(a + 2) * 3 + 2]);
      const g = new THREE.Vector3().crossVectors(vb.sub(va), vc.sub(va));
      const sn = new THREE.Vector3(nor[a * 3], nor[a * 3 + 1], nor[a * 3 + 2]);
      if (g.dot(sn) >= 0) targetIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      else targetIdx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  };

  // Top face (+n)
  pushStrip(
    (pt) => pt.p.clone().addScaledVector(pt.b, -halfW).addScaledVector(pt.n, halfT),
    (pt) => pt.p.clone().addScaledVector(pt.b, halfW).addScaledVector(pt.n, halfT),
    (pt) => pt.n,
    faceIdx,
    0,
    1,
  );
  // Bottom face (-n)
  pushStrip(
    (pt) => pt.p.clone().addScaledVector(pt.b, -halfW).addScaledVector(pt.n, -halfT),
    (pt) => pt.p.clone().addScaledVector(pt.b, halfW).addScaledVector(pt.n, -halfT),
    (pt) => pt.n.clone().negate(),
    faceIdx,
    0,
    1,
  );
  // Left edge (-b)
  pushStrip(
    (pt) => pt.p.clone().addScaledVector(pt.b, -halfW).addScaledVector(pt.n, -halfT),
    (pt) => pt.p.clone().addScaledVector(pt.b, -halfW).addScaledVector(pt.n, halfT),
    (pt) => pt.b.clone().negate(),
    edgeIdx,
    0,
    1,
  );
  // Right edge (+b)
  pushStrip(
    (pt) => pt.p.clone().addScaledVector(pt.b, halfW).addScaledVector(pt.n, -halfT),
    (pt) => pt.p.clone().addScaledVector(pt.b, halfW).addScaledVector(pt.n, halfT),
    (pt) => pt.b,
    edgeIdx,
    0,
    1,
  );

  const allIdx = [...faceIdx, ...edgeIdx];
  geometry.clearGroups();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(allIdx);
  geometry.addGroup(0, faceIdx.length, 0);
  geometry.addGroup(faceIdx.length, edgeIdx.length, 1);
  geometry.computeBoundingSphere();
}

function writeShadowRibbon(geometry: THREE.BufferGeometry, pts: StripSample[], halfW: number) {
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i < pts.length; i++) {
    const pt = pts[i];
    const ox = 2.4 + pt.p.z * 0.24;
    const oy = -3.4 - pt.p.z * 0.28;
    const oz = -4;
    const a = pt.p.clone().addScaledVector(pt.b, -halfW * 1.03);
    const b = pt.p.clone().addScaledVector(pt.b, halfW * 1.03);
    pos.push(a.x + ox, a.y + oy, oz, b.x + ox, b.y + oy, oz);
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geometry.setIndex(idx);
  geometry.computeBoundingSphere();
}

export default function ZigzagTape() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = createRenderer(canvas, false);
    } catch {
      return;
    }
    const reduced = prefersReducedMotion();
    const factory = new TapeFactory(renderer);
    const scene = new THREE.Scene();
    addStudioLights(scene, factory);
    scene.environmentIntensity = 0.85;

    const camera = new THREE.OrthographicCamera(0, 1, 0, -1, -2000, 2000);
    camera.position.z = 800;

    const tex = makeFlowTapeTextures();
    const mapTex = factory.tex(tex.map, true);
    const bumpTex = factory.tex(tex.bump, false);
    const roughTex = factory.tex(tex.rough, false);
    const metalTex = factory.tex(tex.metal, false);

    const faceMat = factory.track(
      new THREE.MeshPhysicalMaterial({
        map: mapTex,
        bumpMap: bumpTex,
        bumpScale: 0.4,
        roughnessMap: roughTex,
        roughness: 0.9,
        metalnessMap: metalTex,
        metalness: 0.55,
        clearcoat: 0.45,
        clearcoatRoughness: 0.22,
        iridescence: 0.22,
        iridescenceIOR: 1.3,
        sheen: 0.45,
        sheenRoughness: 0.6,
        sheenColor: new THREE.Color("#d8c8f2"),
        envMap: factory.envMap,
        envMapIntensity: 1.05,
        side: THREE.DoubleSide,
      }),
    );

    const edgeMat = factory.track(
      new THREE.MeshStandardMaterial({
        color: "#c8b9e6",
        roughness: 0.34,
        metalness: 0.24,
        envMap: factory.envMap,
        envMapIntensity: 0.85,
        side: THREE.DoubleSide,
      }),
    );

    const tapeGeo = new THREE.BufferGeometry();
    const tape = new THREE.Mesh(tapeGeo, [faceMat, edgeMat]);
    const shadowMat = factory.track(new THREE.MeshBasicMaterial({ color: "#2b1e4d", transparent: true, opacity: 0.1, depthWrite: false }));
    const shadowGeo = new THREE.BufferGeometry();
    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.renderOrder = -1;
    scene.add(shadow, tape);

    let vw = 1;
    let vh = 1;
    let tapeW = 20;
    let tapeT = 2.6;
    let samples: Sample[] = [];
    let total = 1;
    let shownL = MIN_LEAD;
    let raf = 0;
    let last = performance.now();

    const layout = () => {
      vw = document.documentElement.clientWidth;
      vh = window.innerHeight;
      renderer.setSize(vw, vh, false);
      camera.left = 0;
      camera.right = vw;
      camera.top = 0;
      camera.bottom = -vh;
      camera.updateProjectionMatrix();

      tapeW = vw < 640 ? 15 : Math.max(22, Math.min(28, vw * 0.019));
      tapeT = Math.max(2.0, tapeW * 0.13);

      // Flow in gentle, organic waves around the horizontal centre of the webpage
      const baseX = vw * 0.5;
      const amp = Math.max(26, Math.min(110, vw * 0.09));

      const sy = window.scrollY;
      const hero = document.getElementById("home")?.getBoundingClientRect();
      const startY = hero ? Math.max(240, hero.bottom + sy - 90) : 520;
      const footer = document.querySelector(".footer")?.getBoundingClientRect();
      const endY = footer ? footer.top + sy - 36 : document.documentElement.scrollHeight - 80;

      samples = buildOrganicWavePath(startY, endY, baseX, amp);
      total = samples[samples.length - 1]?.s ?? 1;
    };

    const targetLength = () => {
      const targetY = window.scrollY + vh * TIP;
      return Math.max(MIN_LEAD, Math.min(total, lengthForY(samples, targetY)));
    };

    const build = (L: number) => {
      const sy = window.scrollY;
      camera.position.y = -sy;
      camera.updateMatrixWorld();

      if (samples.length < 2) {
        tape.visible = false;
        shadow.visible = false;
        renderer.render(scene, camera);
        return;
      }

      const visibleTop = sy - 220;
      const visibleBottom = sy + vh + 220;
      const visibleSamples: Sample[] = [];
      let started = false;

      for (const q of samples) {
        if (q.s >= L) break;
        if (q.y < visibleTop || q.y > visibleBottom) {
          if (started) break;
          continue;
        }
        started = true;
        visibleSamples.push(q);
      }
      const end = pointAt(samples, L);
      if (end.y >= visibleTop && end.y <= visibleBottom) visibleSamples.push(end);

      tapeGeo.dispose();
      shadowGeo.dispose();

      if (visibleSamples.length >= 2) {
        const stripPts: StripSample[] = [];
        const tangent = new THREE.Vector3();
        const up = new THREE.Vector3(0, 0, 1);
        for (let i = 0; i < visibleSamples.length; i++) {
          const prev = visibleSamples[Math.max(0, i - 1)];
          const next = visibleSamples[Math.min(visibleSamples.length - 1, i + 1)];
          const cur = visibleSamples[i];
          tangent.set(next.x - prev.x, -(next.y - prev.y), next.z - prev.z).normalize();
          const n = up.clone().applyAxisAngle(tangent, cur.tilt).normalize();
          const b = new THREE.Vector3().crossVectors(tangent, n).normalize();
          stripPts.push({ p: new THREE.Vector3(cur.x, -cur.y, cur.z), n, b, s: cur.s });
        }
        const uScale = 1 / 220;
        write3DTape(tapeGeo, stripPts, tapeW / 2, tapeT / 2, uScale);
        writeShadowRibbon(shadowGeo, stripPts, tapeW / 2);
        tape.visible = true;
        shadow.visible = true;
      } else {
        tape.visible = false;
        shadow.visible = false;
      }
      renderer.render(scene, camera);
    };

    const frame = (now: number) => {
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      const target = targetLength();
      // Calm, unhurried tracking so scroll movement feels gentle and fluid
      shownL = reduced ? target : shownL + (target - shownL) * Math.min(1, dt * 6.5);
      const active = Math.abs(target - shownL) >= 0.4;
      if (!active) shownL = target;
      build(shownL);
      raf = active ? requestAnimationFrame(frame) : 0;
    };

    const kick = () => {
      if (!raf) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };

    layout();
    shownL = targetLength();
    build(shownL);

    const onScroll = () => {
      if (reduced) {
        build(targetLength());
        return;
      }
      kick();
    };

    let resizeTimer = 0;
    const onResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        layout();
        shownL = targetLength();
        build(shownL);
      }, 60);
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    const ro = new ResizeObserver(onResize);
    ro.observe(document.body);

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(resizeTimer);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      ro.disconnect();
      tapeGeo.dispose();
      shadowGeo.dispose();
      factory.dispose();
      renderer.dispose();
    };
  }, []);

  return <canvas ref={canvasRef} className="zigzag-tape" aria-hidden="true" />;
}
