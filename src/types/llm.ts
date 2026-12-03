export type LlmBackendType = 'chrome-prompt' | 'openai-compat';

export interface LlmProfile {
  readonly id: string;
  readonly name: string;
  readonly backend: LlmBackendType;
  readonly baseUrl?: string;
  readonly model?: string;
  readonly apiKey?: string;
  readonly timeoutMs: number;
}

export const LLM_PROFILES_STORAGE_KEY = 'yacht:llm-profiles:v1';
export const DEFAULT_LLM_TIMEOUT_MS = 20_000;

export function isValidLlmProfile(value: unknown): value is LlmProfile {
  if (typeof value !== 'object' || value === null) return false;
  const c = value as Record<string, unknown>;
  if (typeof c['id'] !== 'string' || c['id'].length === 0) return false;
  if (typeof c['name'] !== 'string' || c['name'].trim().length === 0) return false;
  if (c['backend'] !== 'chrome-prompt' && c['backend'] !== 'openai-compat') return false;
  if (c['baseUrl'] !== undefined && typeof c['baseUrl'] !== 'string') return false;
  if (c['model'] !== undefined && typeof c['model'] !== 'string') return false;
  if (c['apiKey'] !== undefined && typeof c['apiKey'] !== 'string') return false;
  if (
    typeof c['timeoutMs'] !== 'number' ||
    !Number.isFinite(c['timeoutMs']) ||
    c['timeoutMs'] < 1000
  ) {
    return false;
  }
  return true;
}

export function loadLlmProfiles(storage?: Pick<Storage, 'getItem'>): LlmProfile[] {
  const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (!target) return [];
  try {
    const raw = target.getItem(LLM_PROFILES_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidLlmProfile);
  } catch {
    return [];
  }
}

export function saveLlmProfiles(
  profiles: readonly LlmProfile[],
  storage?: Pick<Storage, 'setItem'>,
): void {
  const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (!target) return;
  try {
    target.setItem(LLM_PROFILES_STORAGE_KEY, JSON.stringify(profiles));
  } catch {
    // Ignore quota/private-mode storage errors
  }
}

export function normalizeOpenAiCompletionsUrl(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, '');
  if (trimmed.endsWith('/chat/completions')) {
    return trimmed;
  }
  if (trimmed.endsWith('/v1')) {
    return `${trimmed}/chat/completions`;
  }
  return `${trimmed}/v1/chat/completions`;
}
