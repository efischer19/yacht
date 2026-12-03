import { describe, expect, it } from 'vitest';
import { buildShareUrl, isPresetId, parseUrlParams, sanitizeSeed } from './urlSync';

describe('urlSync', () => {
  it('parses valid seed, rules, and fairness query params', () => {
    expect(parseUrlParams('?seed=2026-12-02&rules=nordic&fairness=independent')).toEqual({
      seed: '2026-12-02',
      rules: 'nordic',
      fairness: 'independent',
    });
  });

  it('ignores invalid ruleset or fairness params and trims long seeds', () => {
    const longSeed = 'a'.repeat(100);
    expect(parseUrlParams(`?seed=${longSeed}&rules=invalid&fairness=bogus`)).toEqual({
      seed: 'a'.repeat(64),
    });
    expect(parseUrlParams('?seed=%20%20&rules=')).toEqual({});
  });

  it('builds clean shareable URLs and omits default shared fairness', () => {
    expect(
      buildShareUrl('https://yacht.eric-fischer.codes/?old=1', {
        seed: 'amber-harbor',
        rules: 'classic13',
        fairness: 'shared',
      }),
    ).toBe('https://yacht.eric-fischer.codes/?old=1&seed=amber-harbor&rules=classic13');

    expect(
      buildShareUrl('https://yacht.eric-fischer.codes/', {
        seed: '2026-12-02',
        rules: 'maxi',
        fairness: 'independent',
      }),
    ).toBe('https://yacht.eric-fischer.codes/?seed=2026-12-02&rules=maxi&fairness=independent');
  });

  it('validates preset IDs and seed sanitization helpers', () => {
    expect(isPresetId('classic13')).toBe(true);
    expect(isPresetId('yacht')).toBe(true);
    expect(isPresetId('nordic')).toBe(true);
    expect(isPresetId('maxi')).toBe(true);
    expect(isPresetId('custom')).toBe(true);
    expect(isPresetId('nope')).toBe(false);
    expect(isPresetId(null)).toBe(false);

    expect(sanitizeSeed('  hello  ')).toBe('hello');
    expect(sanitizeSeed('   ')).toBeUndefined();
    expect(sanitizeSeed(undefined)).toBeUndefined();
  });
});
