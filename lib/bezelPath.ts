/** Shared geometry for the site's notched bezel (SiteFrame) and the product display frame. */
export type BezelFrame = {
  w: number;
  h: number;
  inset: number;
  radius: number;
  top: number;
  bottom: number;
  depth: number;
  /** Notch center along the top edge; defaults to the middle. Ignored for a left tab. */
  cx?: number;
  /**
   * 'center' (default): trapezoid notch dipping from the top edge.
   * 'left': a tab flush with the left edge, `bottom * 2` long, slanting up on its right side only.
   */
  notch?: 'center' | 'left';
};

/**
 * Inner edge of the bezel: a rounded rectangle whose top edge dips into a trapezoid notch at the center
 * (the notch holds the TDLC#47 title). Notch corners are softened with short quadratic curves.
 */
export function bezelInnerPath({ w, h, inset: i, radius: r, top, bottom, depth, cx = w / 2, notch = 'center' }: BezelFrame) {
  const c = 9;
  const dx = top - bottom;
  const len = Math.hypot(dx, depth);
  const ux = (dx / len) * c;
  const uy = (depth / len) * c;
  const y0 = i;
  const y1 = i + depth;

  if (notch === 'left') {
    const xb = i + bottom * 2; // end of the tab's flat bottom
    const xt = xb + dx; // where the slant meets the top edge
    return [
      `M${i} ${y1 + r}`,
      `A${r} ${r} 0 0 1 ${i + r} ${y1}`,
      `L${xb - c} ${y1}`,
      `Q${xb} ${y1} ${xb + ux} ${y1 - uy}`,
      `L${xt - ux} ${y0 + uy}`,
      `Q${xt} ${y0} ${xt + c} ${y0}`,
      `L${w - i - r} ${y0}`,
      `A${r} ${r} 0 0 1 ${w - i} ${y0 + r}`,
      `L${w - i} ${h - i - r}`,
      `A${r} ${r} 0 0 1 ${w - i - r} ${h - i}`,
      `L${i + r} ${h - i}`,
      `A${r} ${r} 0 0 1 ${i} ${h - i - r}`,
      'Z',
    ].join(' ');
  }

  return [
    `M${i + r} ${y0}`,
    `L${cx - top - c} ${y0}`,
    `Q${cx - top} ${y0} ${cx - top + ux} ${y0 + uy}`,
    `L${cx - bottom - ux} ${y1 - uy}`,
    `Q${cx - bottom} ${y1} ${cx - bottom + c} ${y1}`,
    `L${cx + bottom - c} ${y1}`,
    `Q${cx + bottom} ${y1} ${cx + bottom + ux} ${y1 - uy}`,
    `L${cx + top - ux} ${y0 + uy}`,
    `Q${cx + top} ${y0} ${cx + top + c} ${y0}`,
    `L${w - i - r} ${y0}`,
    `A${r} ${r} 0 0 1 ${w - i} ${y0 + r}`,
    `L${w - i} ${h - i - r}`,
    `A${r} ${r} 0 0 1 ${w - i - r} ${h - i}`,
    `L${i + r} ${h - i}`,
    `A${r} ${r} 0 0 1 ${i} ${h - i - r}`,
    `L${i} ${y0 + r}`,
    `A${r} ${r} 0 0 1 ${i + r} ${y0}`,
    'Z',
  ].join(' ');
}
