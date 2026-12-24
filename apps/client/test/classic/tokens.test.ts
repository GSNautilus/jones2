import { describe, expect, it } from 'vitest';
import { assignTokens, seatOf, tokenColor, tokenNumber, tokenSpriteKey } from '../../src/classic/tokens';
import { CLOSED_LABEL, parseMarker, tokenLabel, tokenOffset } from '../../src/map/figures';

describe('token assignment', () => {
  it('numbers seats 1..5 in turn order', () => {
    const order = ['p0', 'p1', 'p2', 'p3', 'p4'];
    const t = assignTokens(order);
    expect(order.map((id) => t[id]!.token)).toEqual([1, 2, 3, 4, 5]);
    expect(order.map((id) => t[id]!.seat)).toEqual([0, 1, 2, 3, 4]);
  });

  it('gives every seat its own colour', () => {
    const colours = [0, 1, 2, 3, 4].map(tokenColor);
    expect(new Set(colours).size).toBe(5);
    for (const c of colours) expect(c).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('spreads five tokens at one door evenly round it', () => {
    expect([1, 2, 3, 4, 5].map(tokenOffset)).toEqual([-40, -20, 0, 20, 40]);
  });

  it('wraps a sixth seat rather than breaking', () => {
    expect(tokenNumber(5)).toBe(1);
    expect(tokenNumber(-1)).toBe(5);
    expect(tokenSpriteKey(2)).toBe('token_3');
  });

  it('finds a player s seat, and falls back to the first', () => {
    expect(seatOf(['a', 'b', 'c'], 'c')).toBe(2);
    expect(seatOf(['a', 'b'], 'zz')).toBe(0);
  });
});

describe('figure markers (the renderer contract stays as it is)', () => {
  it('round-trips a token label', () => {
    expect(parseMarker(tokenLabel(2, 'Bob'))).toEqual({ kind: 'token', n: 2, name: 'Bob' });
    expect(parseMarker(tokenLabel(1, ''))).toEqual({ kind: 'token', n: 1, name: '' });
  });

  it('recognises the CLOSED board', () => {
    expect(parseMarker(CLOSED_LABEL)).toEqual({ kind: 'closed', name: '' });
  });

  it('leaves an ordinary name alone', () => {
    expect(parseMarker('Ann')).toBeNull();
    expect(parseMarker('#hashtag')).toBeNull();
    expect(parseMarker('')).toBeNull();
  });
});
