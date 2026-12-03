import type { FairnessMode } from '../engine/rng';

export type PresetId = 'classic13' | 'yacht' | 'nordic' | 'maxi' | 'custom';

export const PRESET_IDS: readonly PresetId[] = [
  'classic13',
  'yacht',
  'nordic',
  'maxi',
  'custom',
] as const;

export interface UrlGameParams {
  readonly seed?: string;
  readonly rules?: PresetId;
  readonly fairness?: FairnessMode;
}

const MAX_SEED_LENGTH = 64;

export function isPresetId(value: string | null | undefined): value is PresetId {
  if (!value) return false;
  return (PRESET_IDS as readonly string[]).includes(value);
}

export function sanitizeSeed(raw: string | null | undefined): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim().slice(0, MAX_SEED_LENGTH);
  return trimmed.length > 0 ? trimmed : undefined;
}

export function parseUrlParams(search: string): UrlGameParams {
  const params = new URLSearchParams(search);
  const seed = sanitizeSeed(params.get('seed'));
  const rawRules = params.get('rules');
  const rules = isPresetId(rawRules) ? rawRules : undefined;
  const rawFairness = params.get('fairness');
  const fairness: FairnessMode | undefined =
    rawFairness === 'shared' || rawFairness === 'independent' ? rawFairness : undefined;

  return {
    ...(seed !== undefined ? { seed } : {}),
    ...(rules !== undefined ? { rules } : {}),
    ...(fairness !== undefined ? { fairness } : {}),
  };
}

export function buildShareUrl(
  baseHref: string,
  params: { readonly seed: string; readonly rules: PresetId; readonly fairness?: FairnessMode },
): string {
  const url = new URL(baseHref);
  url.searchParams.set('seed', params.seed);
  url.searchParams.set('rules', params.rules);
  if (params.fairness && params.fairness !== 'shared') {
    url.searchParams.set('fairness', params.fairness);
  } else {
    url.searchParams.delete('fairness');
  }
  return url.toString();
}

export function syncUrlParams(params: {
  readonly seed: string;
  readonly rules: PresetId;
  readonly fairness?: FairnessMode;
}): void {
  if (typeof window === 'undefined' || typeof window.history?.replaceState !== 'function') {
    return;
  }
  const nextUrl = buildShareUrl(window.location.href, params);
  if (nextUrl !== window.location.href) {
    window.history.replaceState(null, '', nextUrl);
  }
}
