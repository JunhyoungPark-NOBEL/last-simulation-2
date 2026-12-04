import type { CombatUpgradeId, FacilityId } from '@lr/defense';
import { colorIndex, glow } from './battleFx';
import type { FxColor, FxStyle } from './battleFx';

export const FACILITY_UPGRADE: Record<FacilityId, CombatUpgradeId> = {
  respond: 'firepower', block: 'checkpoint', detect: 'radar', recover: 'relief',
};

const marks: Record<CombatUpgradeId, { tint: FxColor; path: string }> = {
  firepower: { tint: 'orange', path: 'M-7 4L-2-1v4l7-7 M0-4h5v5' },
  checkpoint: { tint: 'water', path: 'M-6 6V-6M6 6V-6M-6-3H6M-6 2H6M-3 2l3-5M2 2l3-5' },
  radar: { tint: 'teal', path: 'M-7 5a8 8 0 0 1 14 0M-4 5a5 5 0 0 1 8 0M0 5l5-10' },
  relief: { tint: 'gold', path: 'M-6-3h12v9H-6ZM-3-3v-3h6v3M0-1v5M-2.5 1.5h5' },
  supplies: { tint: 'gold', path: 'M-6-4 0-7l6 3v8L0 7l-6-3ZM-6-4l6 3 6-3M0-1v8' },
  procurement: { tint: 'gold', path: 'M-6-6h8l5 5-8 8-5-5ZM-3.5-3.5h.5' },
  recharge: { tint: 'water', path: 'M0-7l6 2v4Q6 4 0 7Q-6 4-6-1v-4ZM1-5l-3 5h4l-3 5' },
  coordination: { tint: 'purple', path: 'M-7-3H5L2-6M7 3H-5l3 3' },
  repair: { tint: 'green', path: 'M-7 2l7-8 7 8M-5 1v5H5V1M0 0v4M-2 2h4' },
  insulation: { tint: 'purple', path: 'M-6-5v5h4m4 0h4v5M0-4l-2 4h4l-2 4' },
  interceptor: { tint: 'amber', path: 'M-6 5l5-5V-5M-1 0l5 5M-4-3l3-3 3 3M2 5h3V2' },
  heavy: { tint: 'warm', path: 'M-7-2v-4h4M3-6h4v4M7 2v4H3M-3 6h-4V2M-2 0h4' },
};
const glyphs = new Map<CombatUpgradeId, Path2D>();
export const FIELD_INSTALL_MS = 1250;
export const fieldTint = (id: CombatUpgradeId, fx: FxStyle): string => fx.solid[colorIndex(marks[id].tint)];

/** A fitted badge stays with an upgraded facility even when it moves on a zoomed map. */
export function drawFieldRank(c: CanvasRenderingContext2D, x: number, y: number, tint: string, rank = 1) {
  c.save();
  c.translate(x + 10.5, y - 11);
  c.fillStyle = '#152534';
  c.strokeStyle = tint;
  c.lineWidth = 1.35;
  c.beginPath();
  c.moveTo(-5, -5);
  c.lineTo(5, -5);
  c.lineTo(5, 1);
  c.lineTo(0, 5);
  c.lineTo(-5, 1);
  c.closePath();
  c.fill();
  c.stroke();
  c.strokeStyle = '#f7fafc';
  if (rank > 3) {
    c.fillStyle = '#f7fafc';
    c.font = 'bold 9px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(String(rank), 0, -.5);
    c.restore();
    return;
  }
  c.beginPath();
  for (let i = 0; i < rank; i++) {
    const y = 1 + i * 2.6 - (rank - 1) * 1.3;
    c.moveTo(-2.7, y); c.lineTo(0, y - 2); c.lineTo(2.7, y);
  }
  c.stroke();
  c.restore();
}

/** Four locator ticks converge on the object, then leave the installed emblem above it. */
export function drawFieldInstall(c: CanvasRenderingContext2D, x: number, y: number, id: CombatUpgradeId, elapsed: number, still: boolean, fx: FxStyle, primary: boolean, below: boolean) {
  if (elapsed < 0 || elapsed >= FIELD_INSTALL_MS) return;
  let glyph = glyphs.get(id);
  if (!glyph) {
    glyph = new Path2D(marks[id].path);
    glyphs.set(id, glyph);
  }
  const tint = fieldTint(id, fx);
  const sideY = below ? 1 : -1;
  const lock = still ? 1 : 1 - (1 - Math.min(1, elapsed / 290)) ** 3;
  const radius = 21 + (1 - lock) * 13;
  c.save();
  c.translate(x, y);
  c.globalAlpha = still ? 1 : Math.min(1, (FIELD_INSTALL_MS - elapsed) / 240);
  c.lineJoin = 'round';
  c.lineCap = 'round';
  if (primary && !still && elapsed < 680) {
    const fade = 1 - elapsed / 680;
    c.save();
    c.globalAlpha *= fade * 0.54;
    c.globalCompositeOperation = fx.add;
    const diameter = 55 - 15 * lock;
    c.drawImage(glow(fx.theme, marks[id].tint), -diameter / 2, -diameter / 2, diameter, diameter);
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = tint;
    c.globalAlpha *= 0.74;
    c.beginPath();
    c.moveTo(-13, sideY * 36); c.lineTo(13, sideY * 36); c.lineTo(4, sideY * 8); c.lineTo(-4, sideY * 8);
    c.closePath(); c.fill();
    c.restore();
  }
  c.strokeStyle = tint;
  c.lineWidth = 3.0;
  for (let i = 0; i < 4; i++) {
    const a = (i + 0.5) * Math.PI / 2;
    c.beginPath();
    c.arc(0, 0, radius, a - 0.21, a + 0.21);
    c.stroke();
  }
  if (!primary) { c.restore(); return; }
  // The corners lock together around the world object; the route through its centre stays visible.
  c.fillStyle = tint;
  c.save();
  c.globalAlpha *= 0.64;
  for (let side = -1; side <= 1; side += 2) {
    c.beginPath();
    c.moveTo(side * (radius + 6), -6); c.lineTo(side * (radius - 1), 0);
    c.lineTo(side * (radius + 6), 6); c.lineTo(side * (radius + 4), 0);
    c.closePath(); c.fill();
  }
  c.restore();
  c.lineWidth = 1.5;
  const emblemY = sideY * (42 - (1 - lock) * 9);
  c.beginPath(); c.moveTo(0, sideY * 19); c.lineTo(0, emblemY - sideY * 9); c.stroke();
  c.translate(0, emblemY);
  c.fillStyle = '#152534';
  c.lineWidth = 1.8;
  c.beginPath();
  c.moveTo(-8, -11); c.lineTo(8, -11); c.lineTo(13, -6);
  c.lineTo(13, 5); c.lineTo(7, 10); c.lineTo(-7, 10);
  c.lineTo(-13, 5); c.lineTo(-13, -6); c.closePath();
  c.fill(); c.stroke();
  c.strokeStyle = '#f7fafc';
  c.lineWidth = 1.9;
  c.stroke(glyph);
  c.restore();
}
