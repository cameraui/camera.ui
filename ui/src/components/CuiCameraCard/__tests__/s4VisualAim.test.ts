import { describe, expect, it } from 'vitest';
import { aim } from '../s4VisualAim.js';

async function scenario(options: { noMatch?: boolean; wrongDirection?: boolean; cancel?: boolean; lost?: boolean } = {}) {
  const point = { x: 0.75, y: 0.35 };
  let clock = 0;
  let active = true;
  let widened = 0;
  const moves: [string, number][] = [];
  const result = await aim({
    target: { x: 0.35, y: 0.65 },
    active: () => active,
    now: () => clock,
    wait: async (ms) => { clock += ms; },
    reacquire: async () => { widened++; },
    locate: async () => {
      clock += 150;
      return options.noMatch || (options.lost && !widened) ? null : { ...point };
    },
    move: async (direction, step) => {
      moves.push([direction, step]);
      if (options.cancel) {
        active = false;
        return;
      }
      const sign = options.wrongDirection ? -1 : 1;
      if (direction === 'left') point.x -= 0.1 * step * sign;
      if (direction === 'right') point.x += 0.1 * step * sign;
      if (direction === 'down') point.y += 0.15 * step * sign;
      if (direction === 'up') point.y -= 0.15 * step * sign;
      clock += 100;
    },
  });
  return { result, moves, widened };
}

describe('S4 visual focus', () => {
  it('converges on both axes with bounded, confirmed steps', async () => {
    const { result, moves } = await scenario();
    expect(result.outcome).toBe('focused');
    expect(moves.some(([d]) => d === 'left')).toBe(true);
    expect(moves.some(([d]) => d === 'down')).toBe(true);
    expect(moves.length).toBeLessThanOrEqual(7);
    expect(moves.every(([, step]) => step >= 0.35 && step <= 1.25)).toBe(true);
  });
  it('never moves when visual alignment cannot be found', async () => {
    const value = await scenario({ noMatch: true });
    expect(value.result.outcome).toBe('no-match');
    expect(value.moves).toHaveLength(0);
    expect(value.widened).toBe(1);
  });
  it('reacquires once after loss', async () => {
    const value = await scenario({ lost: true });
    expect(value.result.outcome).toBe('focused');
    expect(value.widened).toBe(1);
  });
  it('stops immediately on opposite movement', async () => {
    const value = await scenario({ wrongDirection: true });
    expect(value.result.outcome).toBe('unexpected');
    expect(value.moves).toHaveLength(1);
  });
  it('cancellation prevents further commands', async () => {
    const value = await scenario({ cancel: true });
    expect(value.result.outcome).toBe('cancelled');
    expect(value.moves).toHaveLength(1);
  });
});
