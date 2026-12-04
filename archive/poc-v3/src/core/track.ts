export interface Pt {
  x: number;
  y: number;
}

interface Seg {
  len: number;
  at: (u: number) => Pt;
}

/**
 * Rounded-rectangle ring. t in [0,1) runs clockwise (screen space, y down)
 * starting at bottom center, so t = 0.5 is top center.
 */
export class Track {
  readonly cx: number;
  readonly cy: number;
  readonly w: number;
  readonly h: number;
  readonly r: number;
  readonly length: number;
  private segs: Seg[];

  constructor(cx: number, cy: number, w: number, h: number, r: number) {
    this.cx = cx;
    this.cy = cy;
    this.w = w;
    this.h = h;
    this.r = r;
    const L = cx - w / 2;
    const R = cx + w / 2;
    const T = cy - h / 2;
    const B = cy + h / 2;
    const line = (x0: number, y0: number, x1: number, y1: number): Seg => ({
      len: Math.hypot(x1 - x0, y1 - y0),
      at: (u) => ({ x: x0 + (x1 - x0) * u, y: y0 + (y1 - y0) * u }),
    });
    const arc = (ax: number, ay: number, a0: number): Seg => ({
      len: (r * Math.PI) / 2,
      at: (u) => {
        const a = a0 + (u * Math.PI) / 2;
        return { x: ax + r * Math.cos(a), y: ay + r * Math.sin(a) };
      },
    });
    this.segs = [
      line(cx, B, L + r, B),
      arc(L + r, B - r, Math.PI / 2),
      line(L, B - r, L, T + r),
      arc(L + r, T + r, Math.PI),
      line(L + r, T, R - r, T),
      arc(R - r, T + r, (3 * Math.PI) / 2),
      line(R, T + r, R, B - r),
      arc(R - r, B - r, 0),
      line(R - r, B, cx, B),
    ];
    this.length = this.segs.reduce((s, g) => s + g.len, 0);
  }

  get top(): number {
    return this.cy - this.h / 2;
  }
  get bottom(): number {
    return this.cy + this.h / 2;
  }

  point(t: number): Pt {
    let d = (((t % 1) + 1) % 1) * this.length;
    for (const s of this.segs) {
      if (d <= s.len) return s.at(d / s.len);
      d -= s.len;
    }
    return this.segs[this.segs.length - 1].at(1);
  }
}
