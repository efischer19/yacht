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
