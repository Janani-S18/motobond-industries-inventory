import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/* -------------------------------------------------------------------------- */
/* Shared, physically based adhesive-tape toolkit used by every 3D scene.     */
/* Units: 1 unit = 76 mm (a standard 3" core inner diameter).                  */
/* -------------------------------------------------------------------------- */

export type TapeKind = "double-sided" | "foam-black" | "foam-white" | "pvc" | "transparent" | "foil" | "masking" | "fabric";

export interface TapeSpec {
  coreIn: number;
  coreOut: number;
  outer: number;
  width: number;
  thickness: number;
}

export const SPECS: Record<TapeKind, TapeSpec> = {
  "double-sided": { coreIn: 0.5, coreOut: 0.55, outer: 0.8, width: 0.34, thickness: 0.008 },
  "foam-black": { coreIn: 0.5, coreOut: 0.55, outer: 0.86, width: 0.26, thickness: 0.026 },
  "foam-white": { coreIn: 0.5, coreOut: 0.55, outer: 0.86, width: 0.3, thickness: 0.03 },
  pvc: { coreIn: 0.27, coreOut: 0.31, outer: 0.47, width: 0.25, thickness: 0.006 },
  transparent: { coreIn: 0.5, coreOut: 0.55, outer: 0.78, width: 0.63, thickness: 0.004 },
  foil: { coreIn: 0.5, coreOut: 0.55, outer: 0.72, width: 0.63, thickness: 0.005 },
  masking: { coreIn: 0.5, coreOut: 0.55, outer: 0.75, width: 0.47, thickness: 0.007 },
  fabric: { coreIn: 0.5, coreOut: 0.55, outer: 0.77, width: 0.63, thickness: 0.011 },
};

/** Outer radius of a roll holding `remaining` of `original` metres (tape area is proportional to length). */
export function radiusFor(spec: TapeSpec, remaining: number, original: number) {
  const f = original > 0 ? Math.max(0, Math.min(1, remaining / original)) : 1;
  return Math.sqrt(spec.coreOut ** 2 + (spec.outer ** 2 - spec.coreOut ** 2) * f);
}

export { kindFor, prefersReducedMotion, webglAvailable } from "./support";

/* ------------------------------ Procedural textures ----------------------- */

function seeded(seed: number) {
  let s = seed % 2147483647 || 1;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

function makeCanvas(w: number, h: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number, rnd: () => number) => void, seed = 7) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!, w, h, seeded(seed));
  return c;
}

const shade = (hex: string, amt: number) => {
  const c = new THREE.Color(hex);
  c.offsetHSL(0, 0, amt);
  return `#${c.getHexString()}`;
};

/** Fibre noise used for paper, cardboard and release liners. */
function fibres(ctx: CanvasRenderingContext2D, w: number, h: number, rnd: () => number, count: number, alpha: number, len = 14) {
  for (let i = 0; i < count; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    const a = rnd() * Math.PI;
    const l = 2 + rnd() * len;
    ctx.strokeStyle = rnd() > 0.5 ? `rgba(255,255,255,${alpha * rnd()})` : `rgba(0,0,0,${alpha * rnd()})`;
    ctx.lineWidth = 0.6 + rnd() * 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    ctx.stroke();
  }
}

function speckle(ctx: CanvasRenderingContext2D, w: number, h: number, rnd: () => number, count: number, size: number, light: number, dark: number) {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = rnd() > 0.5 ? `rgba(255,255,255,${light * rnd()})` : `rgba(0,0,0,${dark * rnd()})`;
    const r = size * (0.4 + rnd());
    ctx.beginPath();
    ctx.arc(rnd() * w, rnd() * h, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

interface SurfaceMaps {
  map: HTMLCanvasElement;
  bump?: HTMLCanvasElement;
  rough?: HTMLCanvasElement;
}

/** Texture across the tape face. x = along the tape length, y = across the width. */
function surfaceMaps(kind: TapeKind): SurfaceMaps {
  const W = 1024;
  const H = 256;
  switch (kind) {
    case "masking": {
      const crepe = (ctx: CanvasRenderingContext2D, w: number, h: number, rnd: () => number, base: string | null) => {
        if (base) ctx.fillStyle = base;
        else ctx.fillStyle = "#808080";
        ctx.fillRect(0, 0, w, h);
        // Crepe wrinkles run across the width of the tape.
        for (let x = 0; x < w; x += 1 + rnd() * 2.2) {
          const a = 0.05 + rnd() * 0.12;
          ctx.strokeStyle = rnd() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`;
          ctx.lineWidth = 0.8 + rnd() * 1.4;
          ctx.beginPath();
          ctx.moveTo(x, 0);
          for (let y = 0; y <= h; y += 16) ctx.lineTo(x + Math.sin(y * 0.08 + x) * 1.4, y);
          ctx.stroke();
        }
        fibres(ctx, w, h, rnd, 2500, 0.08, 8);
      };
      return {
        map: makeCanvas(W, H, (c, w, h, r) => crepe(c, w, h, r, "#e4cf9e"), 11),
        bump: makeCanvas(W, H, (c, w, h, r) => crepe(c, w, h, r, null), 11),
      };
    }
    case "fabric": {
      const weave = (ctx: CanvasRenderingContext2D, w: number, h: number, rnd: () => number, base: string, a: number) => {
        ctx.fillStyle = base;
        ctx.fillRect(0, 0, w, h);
        const step = 6;
        for (let y = 0; y < h; y += step)
          for (let x = 0; x < w; x += step) {
            const over = ((x + y) / step) % 2 === 0;
            ctx.fillStyle = over ? `rgba(255,255,255,${a * (0.5 + rnd() * 0.5)})` : `rgba(0,0,0,${a * (0.5 + rnd() * 0.5)})`;
            ctx.fillRect(x + 0.5, y + 0.5, step - 1, step - 1);
          }
        fibres(ctx, w, h, rnd, 1200, 0.1, 6);
      };
      return {
        map: makeCanvas(W, H, (c, w, h, r) => weave(c, w, h, r, "#8c9095", 0.12), 13),
        bump: makeCanvas(W, H, (c, w, h, r) => weave(c, w, h, r, "#808080", 0.45), 13),
      };
    }
    case "foam-black":
    case "foam-white": {
      const base = kind === "foam-black" ? "#2a2a2c" : "#efeee9";
      const cells = (ctx: CanvasRenderingContext2D, w: number, h: number, rnd: () => number, fill: string, light: number, dark: number) => {
        ctx.fillStyle = fill;
        ctx.fillRect(0, 0, w, h);
        speckle(ctx, w, h, rnd, 14000, 1.6, light, dark);
        speckle(ctx, w, h, rnd, 1600, 3.2, light * 0.6, dark * 0.8);
      };
      return {
        map: makeCanvas(W, H, (c, w, h, r) => cells(c, w, h, r, base, kind === "foam-black" ? 0.07 : 0.25, kind === "foam-black" ? 0.35 : 0.08), 17),
        bump: makeCanvas(W, H, (c, w, h, r) => cells(c, w, h, r, "#808080", 0.5, 0.6), 17),
      };
    }
    case "foil": {
      return {
        map: makeCanvas(W, H, (ctx, w, h, rnd) => {
          ctx.fillStyle = "#d9dcdf";
          ctx.fillRect(0, 0, w, h);
          for (let y = 0; y < h; y += 1) {
            ctx.fillStyle = `rgba(${rnd() > 0.5 ? "255,255,255" : "70,75,82"},${rnd() * 0.12})`;
            ctx.fillRect(0, y, w, 1);
          }
        }, 19),
        // Brushed grain along the length plus soft crinkles from handling.
        rough: makeCanvas(W, H, (ctx, w, h, rnd) => {
          ctx.fillStyle = "#5a5a5a";
          ctx.fillRect(0, 0, w, h);
          for (let i = 0; i < 1600; i++) {
            const y = rnd() * h;
            ctx.strokeStyle = `rgba(${rnd() > 0.5 ? "255,255,255" : "0,0,0"},${0.08 + rnd() * 0.18})`;
            ctx.lineWidth = 0.5 + rnd();
            ctx.beginPath();
            const x = rnd() * w;
            ctx.moveTo(x, y);
            ctx.lineTo(x + 40 + rnd() * 200, y + (rnd() - 0.5) * 1.5);
            ctx.stroke();
          }
        }, 23),
        bump: makeCanvas(W, H, (ctx, w, h, rnd) => {
          ctx.fillStyle = "#808080";
          ctx.fillRect(0, 0, w, h);
          for (let i = 0; i < 70; i++) {
            const x = rnd() * w;
            const y = rnd() * h;
            const g = ctx.createLinearGradient(x, y, x + 30, y + 40);
            g.addColorStop(0, "rgba(255,255,255,0.18)");
            g.addColorStop(1, "rgba(0,0,0,0.18)");
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.moveTo(x, y);
            for (let k = 0; k < 4; k++) ctx.lineTo(x + (rnd() - 0.3) * 120, y + (rnd() - 0.5) * 90);
            ctx.fill();
          }
        }, 29),
      };
    }
    case "double-sided":
      return {
        map: makeCanvas(W, H, (ctx, w, h, rnd) => {
          ctx.fillStyle = "#f6f4ee";
          ctx.fillRect(0, 0, w, h);
          fibres(ctx, w, h, rnd, 5000, 0.05, 10);
        }, 31),
        bump: makeCanvas(W, H, (ctx, w, h, rnd) => {
          ctx.fillStyle = "#808080";
          ctx.fillRect(0, 0, w, h);
          fibres(ctx, w, h, rnd, 4000, 0.25, 10);
        }, 31),
      };
    case "pvc":
      return {
        map: makeCanvas(W, H, (ctx, w, h, rnd) => {
          ctx.fillStyle = "#6d569e";
          ctx.fillRect(0, 0, w, h);
          speckle(ctx, w, h, rnd, 1500, 1.2, 0.03, 0.04);
        }, 37),
      };
    case "transparent":
    default:
      return {
        map: makeCanvas(W, H, (ctx, w, h, rnd) => {
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, w, h);
          speckle(ctx, w, h, rnd, 400, 1, 0, 0.03);
        }, 41),
      };
  }
}

/** Wound-layer pattern for the side faces (planar ring UVs). */
function sideCanvas(kind: TapeKind) {
  const S = 1024;
  return makeCanvas(S, S, (ctx, w, h, rnd) => {
    const c = w / 2;
    const palettes: Record<TapeKind, { base: string; vary: number; step: number; line?: string; lineEvery?: number }> = {
      "double-sided": { base: "#ece6d7", vary: 0.05, step: 1.4, line: "rgba(255,255,255,0.7)", lineEvery: 2 },
      "foam-black": { base: "#1f1f21", vary: 0.04, step: 7, line: "rgba(190,35,45,0.7)", lineEvery: 3 },
      "foam-white": { base: "#ecebe6", vary: 0.03, step: 7.5, line: "rgba(190,35,45,0.6)", lineEvery: 3 },
      pvc: { base: "#5e498c", vary: 0.04, step: 1.6 },
      transparent: { base: "#d9c99a", vary: 0.1, step: 1.2, line: "rgba(255,255,255,0.75)", lineEvery: 3 },
      foil: { base: "#bfc3c7", vary: 0.08, step: 1.3, line: "rgba(255,255,255,0.65)", lineEvery: 2 },
      masking: { base: "#d8c08b", vary: 0.05, step: 1.5 },
      fabric: { base: "#7f8388", vary: 0.06, step: 2.4, line: "rgba(40,40,40,0.35)", lineEvery: 2 },
    };
    const p = palettes[kind];
    ctx.fillStyle = p.base;
    ctx.fillRect(0, 0, w, h);
    let i = 0;
    for (let r = c; r > 0; r -= p.step) {
      ctx.strokeStyle = shade(p.base, (rnd() - 0.5) * p.vary * 2);
      ctx.lineWidth = p.step;
      ctx.beginPath();
      ctx.arc(c, c, r, 0, Math.PI * 2);
      ctx.stroke();
      if (p.line && i % (p.lineEvery ?? 1) === 0 && r - p.step / 2 > 0) {
        ctx.strokeStyle = p.line;
        ctx.lineWidth = kind.startsWith("foam") ? 1 : 0.6;
        ctx.beginPath();
        ctx.arc(c, c, r - p.step / 2, 0, Math.PI * 2);
        ctx.stroke();
      }
      i++;
    }
    if (kind.startsWith("foam")) speckle(ctx, w, h, rnd, 9000, 1.2, kind === "foam-black" ? 0.06 : 0.2, 0.2);
  }, 53);
}

function cardboardSurface() {
  return makeCanvas(512, 256, (ctx, w, h, rnd) => {
    ctx.fillStyle = "#b8895a";
    ctx.fillRect(0, 0, w, h);
    fibres(ctx, w, h, rnd, 4000, 0.1, 12);
    // Spiral-wound core seam.
    ctx.strokeStyle = "rgba(90,58,30,0.35)";
    ctx.lineWidth = 2;
    for (let x = -h; x < w; x += 170) {
      ctx.beginPath();
      ctx.moveTo(x, h);
      ctx.lineTo(x + h, 0);
      ctx.stroke();
    }
  }, 61);
}

function cardboardEnd() {
  return makeCanvas(512, 512, (ctx, w, h, rnd) => {
    const c = w / 2;
    ctx.fillStyle = "#c79a66";
    ctx.fillRect(0, 0, w, h);
    for (let r = c; r > 0; r -= 3) {
      ctx.strokeStyle = shade("#c39462", (rnd() - 0.5) * 0.12);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(c, c, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    fibres(ctx, w, h, rnd, 1500, 0.12, 5);
    // A printed batch mark makes roll rotation readable.
    ctx.strokeStyle = "rgba(80,50,120,0.55)";
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(c, c, w * 0.47, -0.2, 0.35);
    ctx.stroke();
  }, 67);
}

/* --------------------------------- Factory -------------------------------- */

export interface TapeMaterials {
  surface: THREE.MeshPhysicalMaterial;
  side: THREE.MeshPhysicalMaterial;
}

/** Owns textures, materials and the environment for one renderer; dispose() frees everything. */
export class TapeFactory {
  private textures: THREE.Texture[] = [];
  private materials = new Map<TapeKind, TapeMaterials>();
  private extra: THREE.Material[] = [];
  coreSurface: THREE.MeshStandardMaterial;
  coreEnd: THREE.MeshStandardMaterial;
  envMap: THREE.Texture;
  private pmrem: THREE.PMREMGenerator;

  constructor(renderer: THREE.WebGLRenderer) {
    this.pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    this.envMap = this.pmrem.fromScene(room, 0.04).texture;
    room.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material | undefined)?.dispose?.();
    });
    const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    this.anisotropy = anisotropy;
    this.coreSurface = new THREE.MeshStandardMaterial({ map: this.tex(cardboardSurface(), true, 2, 1), roughness: 0.92, side: THREE.BackSide });
    this.coreEnd = new THREE.MeshStandardMaterial({ map: this.tex(cardboardEnd(), true), roughness: 0.95, side: THREE.DoubleSide });
  }

  private anisotropy = 4;

  tex(c: HTMLCanvasElement, color: boolean, rx = 1, ry = 1) {
    const t = new THREE.CanvasTexture(c);
    if (color) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    t.anisotropy = this.anisotropy;
    this.textures.push(t);
    return t;
  }

  track<T extends THREE.Material>(m: T) {
    this.extra.push(m);
    return m;
  }

  get(kind: TapeKind): TapeMaterials {
    const hit = this.materials.get(kind);
    if (hit) return hit;
    const maps = surfaceMaps(kind);
    const map = this.tex(maps.map, true);
    const bumpMap = maps.bump ? this.tex(maps.bump, false) : null;
    const roughnessMap = maps.rough ? this.tex(maps.rough, false) : null;
    const sideMap = this.tex(sideCanvas(kind), true);
    const common = { map, bumpMap, roughnessMap, envMap: this.envMap };
    let surface: THREE.MeshPhysicalMaterial;
    let side: THREE.MeshPhysicalMaterial;
    switch (kind) {
      case "foil":
        surface = new THREE.MeshPhysicalMaterial({ ...common, color: "#eef0f3", metalness: 0.68, roughness: 0.3, bumpScale: 0.7, envMapIntensity: 2.2, clearcoat: 0.35 });
        side = new THREE.MeshPhysicalMaterial({ map: sideMap, metalness: 0.9, roughness: 0.3, envMap: this.envMap, envMapIntensity: 2 });
        break;
      case "transparent":
        // Clear glossy film: alpha blending composites cleanly over the page background.
        surface = new THREE.MeshPhysicalMaterial({ ...common, color: "#efe4c2", metalness: 0, roughness: 0.03, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 2.2, transparent: true, opacity: 0.26, depthWrite: false, specularIntensity: 1 });
        side = new THREE.MeshPhysicalMaterial({ map: sideMap, roughness: 0.08, clearcoat: 1, envMap: this.envMap, envMapIntensity: 1.6, transparent: true, opacity: 0.62, depthWrite: false });
        break;
      case "pvc":
        surface = new THREE.MeshPhysicalMaterial({ ...common, roughness: 0.26, clearcoat: 0.7, clearcoatRoughness: 0.18, envMapIntensity: 0.9 });
        side = new THREE.MeshPhysicalMaterial({ map: sideMap, roughness: 0.3, clearcoat: 0.6, envMap: this.envMap });
        break;
      case "foam-black":
      case "foam-white":
        surface = new THREE.MeshPhysicalMaterial({ ...common, roughness: 0.96, bumpScale: 2.2, envMapIntensity: 0.35, sheen: 0.4, sheenRoughness: 0.9 });
        side = new THREE.MeshPhysicalMaterial({ map: sideMap, roughness: 0.95, envMap: this.envMap, envMapIntensity: 0.3 });
        break;
      case "fabric":
        surface = new THREE.MeshPhysicalMaterial({ ...common, roughness: 0.78, bumpScale: 1.4, sheen: 0.5, sheenRoughness: 0.7, sheenColor: new THREE.Color("#c9ccd1"), envMapIntensity: 0.55 });
        side = new THREE.MeshPhysicalMaterial({ map: sideMap, roughness: 0.8, envMap: this.envMap, envMapIntensity: 0.4 });
        break;
      case "masking":
        surface = new THREE.MeshPhysicalMaterial({ ...common, roughness: 0.93, bumpScale: 1.1, envMapIntensity: 0.4 });
        side = new THREE.MeshPhysicalMaterial({ map: sideMap, roughness: 0.85, envMap: this.envMap, envMapIntensity: 0.4 });
        break;
      default:
        surface = new THREE.MeshPhysicalMaterial({ ...common, roughness: 0.6, bumpScale: 0.5, envMapIntensity: 0.55 });
        side = new THREE.MeshPhysicalMaterial({ map: sideMap, roughness: 0.45, sheen: 0.3, envMap: this.envMap, envMapIntensity: 0.5 });
    }
    surface.side = THREE.DoubleSide;
    const mats = { surface, side };
    this.materials.set(kind, mats);
    return mats;
  }

  dispose() {
    this.textures.forEach((t) => t.dispose());
    this.materials.forEach((m) => {
      m.surface.dispose();
      m.side.dispose();
    });
    this.extra.forEach((m) => m.dispose());
    this.coreSurface.dispose();
    this.coreEnd.dispose();
    this.envMap.dispose();
    this.pmrem.dispose();
  }
}

/* ---------------------------------- Roll ---------------------------------- */

/**
 * A physical tape roll. Its axis is the local Y axis; the cross-section lies in the
 * local XZ plane. `spin` rotates the wound tape about the axis as tape unwinds.
 */
export class TapeRoll {
  readonly group = new THREE.Group();
  readonly spin = new THREE.Group();
  readonly spec: TapeSpec;
  readonly mats: TapeMaterials;
  radius: number;
  private outer: THREE.Mesh;
  private top: THREE.Mesh;
  private bottom: THREE.Mesh;
  private geoms: THREE.BufferGeometry[] = [];

  constructor(readonly factory: TapeFactory, readonly kind: TapeKind, radius?: number, specOverride?: Partial<TapeSpec>) {
    this.spec = { ...SPECS[kind], ...specOverride };
    this.mats = factory.get(kind);
    this.radius = radius ?? this.spec.outer;
    const { coreIn, coreOut, width } = this.spec;
    const h = width / 2;

    this.outer = new THREE.Mesh(undefined, this.mats.surface);
    this.top = new THREE.Mesh(undefined, this.mats.side);
    this.bottom = new THREE.Mesh(undefined, this.mats.side);
    this.top.rotation.x = -Math.PI / 2;
    this.top.position.y = h;
    this.bottom.rotation.x = Math.PI / 2;
    this.bottom.position.y = -h;

    const coreInner = new THREE.Mesh(this.keep(new THREE.CylinderGeometry(coreIn, coreIn, width * 1.002, 64, 1, true)), factory.coreSurface);
    const coreTop = new THREE.Mesh(this.keep(new THREE.RingGeometry(coreIn, coreOut, 64)), factory.coreEnd);
    coreTop.rotation.x = -Math.PI / 2;
    coreTop.position.y = h + 0.0006;
    const coreBottom = coreTop.clone();
    coreBottom.rotation.x = Math.PI / 2;
    coreBottom.position.y = -h - 0.0006;

    this.spin.add(this.outer, this.top, this.bottom, coreInner, coreTop, coreBottom);
    this.group.add(this.spin);
    // Rolls cast soft contact shadows onto the floor; self-shadowing is avoided to keep materials clean.
    this.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = true;
        o.receiveShadow = false;
      }
    });
    if (kind === "transparent") [this.outer, this.top, this.bottom].forEach((m) => (m.castShadow = false));
    this.setRadius(this.radius, true);
  }

  private keep<T extends THREE.BufferGeometry>(g: T) {
    this.geoms.push(g);
    return g;
  }

  setRadius(r: number, force = false) {
    if (!force && Math.abs(r - this.radius) < 1e-4) return;
    this.radius = r;
    const { coreOut, width } = this.spec;
    this.outer.geometry?.dispose();
    this.top.geometry?.dispose();
    this.outer.geometry = new THREE.CylinderGeometry(r, r, width, 128, 1, true);
    const uv = this.outer.geometry.attributes.uv as THREE.BufferAttribute;
    // Keep texel density constant as the circumference changes.
    const circ = (2 * Math.PI * r) / (2 * Math.PI * this.spec.outer);
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * circ * 3);
    const ring = new THREE.RingGeometry(coreOut, r, 128, 1);
    this.top.geometry = ring;
    this.bottom.geometry = ring;
  }

  /** Point on the outer surface at angle θ in the cross-section plane (local XZ). */
  surfacePoint(theta: number, r = this.radius) {
    return new THREE.Vector2(Math.cos(theta) * r, Math.sin(theta) * r);
  }

  dispose() {
    this.outer.geometry.dispose();
    this.top.geometry.dispose();
    this.geoms.forEach((g) => g.dispose());
  }
}

/* ------------------------------ Tape strip -------------------------------- */

/**
 * A continuous strip of tape following a 2D path in a roll's cross-section plane (local XZ),
 * extruded across the tape width along local Y, with real thickness and edge faces.
 */
export class TapeStrip {
  readonly mesh: THREE.Mesh;
  private geometry = new THREE.BufferGeometry();

  constructor(material: THREE.Material, readonly width: number, readonly thickness: number, readonly uScale: number) {
    this.mesh = new THREE.Mesh(this.geometry, material);
    this.mesh.castShadow = true;
  }

  /** path: points (x, z) with accumulated arc length starting at sOffset. */
  update(path: THREE.Vector2[], sOffset = 0) {
    const n = path.length;
    if (n < 2) {
      this.mesh.visible = false;
      return;
    }
    this.mesh.visible = true;
    const w = this.width / 2;
    const t = this.thickness / 2;
    const pos: number[] = [];
    const nor: number[] = [];
    const uvs: number[] = [];
    const idx: number[] = [];
    let s = sOffset;
    const normals: THREE.Vector2[] = [];
    for (let i = 0; i < n; i++) {
      const a = path[Math.max(0, i - 1)];
      const b = path[Math.min(n - 1, i + 1)];
      const d = new THREE.Vector2().subVectors(b, a).normalize();
      normals.push(new THREE.Vector2(d.y, -d.x));
    }
    // 4 faces: outer (+n), inner (-n), edge top (+y), edge bottom (-y)
    const faces: [number, number, number][] = [
      [1, 1, 0],
      [-1, -1, 0],
      [0, 0, 1],
      [0, 0, -1],
    ];
    faces.forEach(([sn, nn, ny], f) => {
      const base = pos.length / 3;
      s = sOffset;
      for (let i = 0; i < n; i++) {
        if (i > 0) s += path[i].distanceTo(path[i - 1]);
        const p = path[i];
        const nv = normals[i];
        const corners = ny === 0 ? [-w, w] : [ny * w, ny * w];
        const offs = ny === 0 ? [sn * t, sn * t] : [-t, t];
        for (let k = 0; k < 2; k++) {
          pos.push(p.x + nv.x * offs[k], corners[k], p.y + nv.y * offs[k]);
          nor.push(nv.x * nn, ny, nv.y * nn);
          uvs.push(s * this.uScale, ny === 0 ? (corners[k] + w) / (2 * w) : k);
        }
      }
      void f;
      for (let i = 0; i < n - 1; i++) {
        const a = base + i * 2;
        // Choose the winding whose geometric normal agrees with the shading normal.
        const v = (j: number) => new THREE.Vector3(pos[j * 3], pos[j * 3 + 1], pos[j * 3 + 2]);
        const geo = new THREE.Vector3().crossVectors(v(a + 1).sub(v(a)), v(a + 2).sub(v(a)));
        const shading = new THREE.Vector3(nor[a * 3], nor[a * 3 + 1], nor[a * 3 + 2]);
        if (geo.dot(shading) >= 0) idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        else idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    });
    this.geometry.dispose();
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    this.geometry.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    this.geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    this.geometry.setIndex(idx);
    this.mesh.geometry = this.geometry;
  }

  dispose() {
    this.geometry.dispose();
  }
}

/** Arc on the roll surface from θ0 to θ1 followed by a polyline; produces a connected strip path. */
export function arcPath(radius: number, theta0: number, theta1: number, steps = 18) {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = theta0 + ((theta1 - theta0) * i) / steps;
    pts.push(new THREE.Vector2(Math.cos(a) * radius, Math.sin(a) * radius));
  }
  return pts;
}

/* ------------------------------ Renderer setup ---------------------------- */

export function createRenderer(canvas: HTMLCanvasElement, shadows = true) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance", preserveDrawingBuffer: import.meta.env.DEV });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0x000000, 0);
  if (shadows) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }
  return renderer;
}

/** Studio lighting: soft key, lavender fill and a warm rim, plus image-based reflections. */
export function addStudioLights(scene: THREE.Scene, factory: TapeFactory, shadowSize = 8) {
  scene.environment = factory.envMap;
  scene.environmentIntensity = 0.55;
  const hemi = new THREE.HemisphereLight("#ffffff", "#d8c8f2", 0.55);
  const key = new THREE.DirectionalLight("#ffffff", 2.1);
  key.position.set(2.5, 12, 4.5);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -shadowSize;
  key.shadow.camera.right = shadowSize;
  key.shadow.camera.top = shadowSize;
  key.shadow.camera.bottom = -shadowSize;
  key.shadow.camera.near = 0.5;
  key.shadow.camera.far = 40;
  key.shadow.radius = 8;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  const fill = new THREE.DirectionalLight("#cdb8f5", 0.7);
  fill.position.set(-6, 3, 4);
  const rim = new THREE.DirectionalLight("#fff1dc", 0.9);
  rim.position.set(-2, 5, -7);
  scene.add(hemi, key, fill, rim);
  return key;
}

export function shadowGround(size = 40, opacity = 0.16) {
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.ShadowMaterial({ opacity, color: "#3b2a63" }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  return ground;
}
