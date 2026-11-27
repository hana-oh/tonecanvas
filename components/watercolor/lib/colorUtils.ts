/**
 * Color utility functions for watercolor canvas rendering.
 */

// ── Parse HSLA string to components ──

export interface HSLA {
  h: number;
  s: number;
  l: number;
  a: number;
}

export function parseHSLA(color: string): HSLA {
  const m = color.match(/hsla?\(\s*([\d.]+)\s*,\s*([\d.]+)%?\s*,\s*([\d.]+)%?\s*(?:,\s*([\d.]+))?\s*\)/);
  if (m) {
    return {
      h: parseFloat(m[1]),
      s: parseFloat(m[2]),
      l: parseFloat(m[3]),
      a: m[4] !== undefined ? parseFloat(m[4]) : 1,
    };
  }
  return { h: 220, s: 40, l: 40, a: 0.3 };
}

export function formatHSLA(c: HSLA): string {
  return `hsla(${Math.round(c.h)}, ${Math.round(c.s)}%, ${Math.round(c.l)}%, ${c.a.toFixed(2)})`;
}

// ── HSLA to RGBA ──

export function hslaToRGBA(color: string): { r: number; g: number; b: number; a: number } {
  const c = parseHSLA(color);
  const [r, g, b] = hslToRgb(c.h / 360, c.s / 100, c.l / 100);
  return { r, g, b, a: c.a };
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) return [Math.round(l * 255), Math.round(l * 255), Math.round(l * 255)];
  const hue2rgb = (p: number, q: number, t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
    Math.round(hue2rgb(p, q, h) * 255),
    Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
  ];
}

// ── Parse RGBA string to components ──

export interface RGBA {
  r: number;
  g: number;
  b: number;
  a: number;
}

export function parseRGBA(color: string): RGBA {
  const m = color.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+))?\s*\)/);
  if (m) {
    return {
      r: parseFloat(m[1]),
      g: parseFloat(m[2]),
      b: parseFloat(m[3]),
      a: m[4] !== undefined ? parseFloat(m[4]) : 1,
    };
  }
  return { r: 120, g: 120, b: 180, a: 0.3 };
}

// ── Blend two HSLA colors ──

export function blendHSLA(a: HSLA, b: HSLA, t: number): HSLA {
  return {
    h: a.h + (b.h - a.h) * t,
    s: a.s + (b.s - a.s) * t,
    l: a.l + (b.l - a.l) * t,
    a: a.a + (b.a - a.a) * t,
  };
}

// ── Seeded pseudo-random (for deterministic watercolor effects) ──

export function seededRandom(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807 + 0) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

// ── Hash string to number ──

export function hashString(str: string): number {
  let hash = 5381;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) + hash + str.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}
