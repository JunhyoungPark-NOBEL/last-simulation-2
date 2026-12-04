import { describe, expect, it } from 'vitest';
import { checkpointHitDistance } from './checkpointFx';

describe('touching the barrier on a road', () => {
  it('follows the raised boom instead of leaving a touch target where it parked after closing', () => {
    const tipX = 27 * Math.cos(.30);
    const tipY = -14 + 27 * Math.sin(.30);
    expect(checkpointHitDistance(tipX, tipY, 0, 1, 0, 'gate', false)).toBeCloseTo(0);
    expect(checkpointHitDistance(tipX, tipY, 0, 1, 0, 'gate', true)).toBeGreaterThan(24);
  });

  it('accepts either jamb of a concrete gate, whether raised by cards or by building levels', () => {
    const angle = Math.PI / 4;
    for (const [level, cards] of [[1, 2], [2, 1], [3, 0]]) {
      for (const offset of [-17, 17]) {
        const x = -Math.sin(angle) * offset, y = Math.cos(angle) * offset;
        expect(checkpointHitDistance(x, y, angle, level, cards, 'gate', true)).toBeCloseTo(0);
      }
    }
  });
});
