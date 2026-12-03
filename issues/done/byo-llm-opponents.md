# BYO LLM opponents, settings drawer, and commentary feed

Opened 2026-12-02. Needs: agent
Priority: next
Blocked by: [worker-cpu-opponents](worker-cpu-opponents.md)

## Why

Players should be able to seat local or cloud LLM opponents (Chrome Built-in Prompt API or any OpenAI-compatible HTTP endpoint like Ollama, `llama.cpp`, or a local relay) without ever risking stalled turns or hallucinated illegal moves.

## Done when

- `LlmSettingsModal`: create/edit/delete reusable LLM profiles stored strictly in `localStorage` (`yacht:llm-profiles:v1`), supporting:
  - Chrome Built-in Prompt API (`window.LanguageModel` with availability badge).
  - OpenAI-compatible HTTP endpoint (`baseUrl`, `model`, optional `apiKey`, timeout, plus a Test Connection action with CORS/mixed-content hints).
- `src/ai/llmAdapter.ts` runs strictly on the main thread (required for `window.LanguageModel`) and implements `OpponentAgent`:
  - Serializes active `RulesetConfig` (open categories + `description`), current dice, rolls left, scorecard, and optional seat persona into a compact prompt.
  - Uses `responseConstraint` JSON Schema for `window.LanguageModel` and `response_format: { type: 'json_object' }` for OpenAI-compatible `POST /v1/chat/completions`.
  - Validates JSON against legal moves; retries **once** with the validation error appended on invalid JSON or illegal move.
  - Falls back to `cpu-greedy` on second failure, timeout, or network error, emitting a non-blocking toast (`"[Seat Name] LLM fallback used"`).
  - Respects `AbortSignal` cleanly without triggering fallback toast on user-initiated abort.
- `TurnLog` & compact seat speech bubble render optional `commentary` and recent moves.
- Mocked unit tests cover valid JSON, malformed JSON single retry, illegal category retry + fallback, timeout/network fallback, Chrome Prompt API adapter, and `AbortSignal` cancellation.

## Notes

- Never send stored API keys anywhere except the user's explicitly configured endpoint.
- `window.LanguageModel` runs strictly on the main thread with a dynamic `responseConstraint` JSON schema matching the currently legal moves and remaining rolls.

Resolved: 2026-12-02, local `main`: BYO LLM profiles (`localStorage`), Chrome Prompt API & OpenAI-compat adapters, retry + greedy fallback pipeline, TurnLog & commentary bubble, and mocked Vitest suite.

## For the reviewer

- **What:** `src/types/llm.ts`, `src/ai/llmAdapter.ts`, `src/ai/llmAdapter.test.ts`, `src/components/LlmSettingsModal.tsx`, `src/components/TurnLog.tsx`, and fallback toast + LLM wiring in `src/App.tsx`.
- **Check:** `src/ai/llmAdapter.ts:265-350` (single error-feedback retry + `cpu-greedy` fallback + clean `AbortSignal` propagation), `src/ai/llmAdapter.ts:55-99` (`responseConstraint` JSON Schema builder), `src/components/LlmSettingsModal.tsx:97-130` (Test Connection & CORS hints).
- **Tested:** `npm run typecheck`, `npm run lint`, `npm run test:coverage` (45 passing; 10 mocked LLM tests covering valid JSON, malformed JSON retry, illegal category fallback, network fallback, Chrome Prompt API, and `AbortSignal`), `npm run build`.
- **On merge:** Local-only; M3 is complete.
- **Left:** Keyboard controls, accessibility audit & Playwright E2E (`keyboard-a11y-and-polish`).
- Manual: none

