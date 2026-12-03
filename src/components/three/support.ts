import type { ImageKey } from "@/lib/types";
import type { TapeKind } from "./tapeKit";

/** Lightweight capability checks that do not pull Three.js into the main bundle. */
export const prefersReducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function webglAvailable() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

/** Maps a catalogue product to the physical tape material used by the 3D scenes. */
export function kindFor(image: ImageKey, name = ""): TapeKind {
  if (image === "foam") return /white/i.test(name) ? "foam-white" : "foam-black";
  return image;
}
