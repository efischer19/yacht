import { useEffect, useRef, useState } from 'react';
import {
  getChromePromptAvailability,
  testOpenAiConnection,
  type ChromeLanguageModelAvailability,
} from '../ai/llmAdapter';
import {
  DEFAULT_LLM_TIMEOUT_MS,
  type LlmBackendType,
  type LlmProfile,
} from '../types/llm';

interface LlmSettingsModalProps {
  readonly open: boolean;
  readonly profiles: readonly LlmProfile[];
  readonly onClose: () => void;
  readonly onSaveProfiles: (profiles: LlmProfile[]) => void;
}

export function LlmSettingsModal({
  open,
  profiles,
  onClose,
  onSaveProfiles,
}: LlmSettingsModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [backend, setBackend] = useState<LlmBackendType>('openai-compat');
  const [baseUrl, setBaseUrl] = useState('http://localhost:11434/v1');
  const [model, setModel] = useState('llama3.2');
  const [apiKey, setApiKey] = useState('');
  const [timeoutMs, setTimeoutMs] = useState(DEFAULT_LLM_TIMEOUT_MS);
  const [chromeAvailability, setChromeAvailability] =
    useState<ChromeLanguageModelAvailability>('unavailable');
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    void getChromePromptAvailability().then((status) => {
      if (active) setChromeAvailability(status);
    });
    return () => {
      active = false;
    };
  }, [open]);

  if (!open) return null;

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setBackend('openai-compat');
    setBaseUrl('http://localhost:11434/v1');
    setModel('llama3.2');
    setApiKey('');
    setTimeoutMs(DEFAULT_LLM_TIMEOUT_MS);
    setTestResult(null);
  };

  const handleEdit = (profile: LlmProfile) => {
    setEditingId(profile.id);
    setName(profile.name);
    setBackend(profile.backend);
    setBaseUrl(profile.baseUrl ?? 'http://localhost:11434/v1');
    setModel(profile.model ?? '');
    setApiKey(profile.apiKey ?? '');
    setTimeoutMs(profile.timeoutMs);
    setTestResult(null);
  };

  const handleDelete = (id: string) => {
    onSaveProfiles(profiles.filter((p) => p.id !== id));
    if (editingId === id) {
      resetForm();
    }
  };

  const buildDraftProfile = (): LlmProfile => ({
    id: editingId ?? `llm-${Date.now()}`,
    name:
      name.trim() ||
      (backend === 'chrome-prompt' ? 'Chrome Built-in LLM' : `${model.trim() || 'Local LLM'}`),
    backend,
    ...(backend === 'openai-compat'
      ? {
          baseUrl: baseUrl.trim(),
          model: model.trim(),
          ...(apiKey.trim().length > 0 ? { apiKey: apiKey.trim() } : {}),
        }
      : {}),
    timeoutMs: Math.max(2000, Math.min(120_000, Math.trunc(timeoutMs) || DEFAULT_LLM_TIMEOUT_MS)),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const draft = buildDraftProfile();
    const exists = profiles.some((p) => p.id === draft.id);
    const next = exists
      ? profiles.map((p) => (p.id === draft.id ? draft : p))
      : [...profiles, draft];
    onSaveProfiles(next);
    resetForm();
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    const draft = buildDraftProfile();
    const res = await testOpenAiConnection(draft, new AbortController().signal);
    setTestResult(res);
    setTesting(false);
  };

  return (
    <dialog
      ref={dialogRef}
      className="modal-dialog modal-wide"
      aria-labelledby="llm-settings-title"
      data-testid="llm-settings-modal"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="modal-body">
        <div className="modal-header">
          <h2 id="llm-settings-title">BYO LLM Opponent Profiles</h2>
          <button type="button" className="btn-ghost btn-sm" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        <p className="modal-note">
          Profiles and optional API keys stay strictly in this browser&apos;s{' '}
          <code>localStorage</code> and are only sent to your configured endpoint. If an LLM fails
          or returns an illegal move twice, Yacht automatically falls back to Casual/Greedy CPU so
          the game never stalls.
        </p>

        <div className="llm-profile-list">
          {profiles.length === 0 ? (
            <p className="empty-hint">No saved LLM profiles yet. Add one below.</p>
          ) : (
            profiles.map((profile) => (
              <div key={profile.id} className="llm-profile-card">
                <div>
                  <strong>{profile.name}</strong>
                  <div className="llm-profile-meta">
                    {profile.backend === 'chrome-prompt'
                      ? 'Chrome Built-in Prompt API (window.LanguageModel)'
                      : `${profile.model} · ${profile.baseUrl}`}
                  </div>
                </div>
                <div className="llm-profile-actions">
                  <button
                    type="button"
                    className="btn-ghost btn-sm"
                    onClick={() => handleEdit(profile)}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="btn-ghost btn-sm"
                    onClick={() => handleDelete(profile.id)}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <form className="llm-form" onSubmit={handleSubmit}>
          <h3>{editingId ? 'Edit Profile' : 'Add Profile'}</h3>

          <div className="form-grid">
            <label className="field">
              <span>Profile Name</span>
              <input
                type="text"
                className="text-input"
                placeholder="e.g. Local Ollama"
                value={name}
                maxLength={40}
                data-testid="llm-profile-name"
                onChange={(e) => setName(e.target.value)}
              />
            </label>

            <label className="field">
              <span>Backend</span>
              <select
                className="select-input"
                value={backend}
                data-testid="llm-backend-select"
                onChange={(e) => {
                  setBackend(e.target.value as LlmBackendType);
                  setTestResult(null);
                }}
              >
                <option value="openai-compat">OpenAI-Compatible HTTP (/v1/chat/completions)</option>
                <option value="chrome-prompt">Chrome Built-in Prompt API</option>
              </select>
            </label>

            <label className="field">
              <span>Timeout (ms)</span>
              <input
                type="number"
                className="text-input"
                min={2000}
                max={120000}
                step={1000}
                value={timeoutMs}
                onChange={(e) => setTimeoutMs(Number(e.target.value))}
              />
            </label>
          </div>

          {backend === 'chrome-prompt' ? (
            <div className="inline-notice" role="status">
              <span>
                Browser <code>window.LanguageModel</code> status:{' '}
                <strong>{chromeAvailability}</strong>
                {chromeAvailability === 'unavailable' &&
                  ' (Requires Chrome with Built-in AI enabled; falls back to Greedy CPU otherwise.)'}
              </span>
            </div>
          ) : (
            <div className="form-grid">
              <label className="field">
                <span>Base URL</span>
                <input
                  type="url"
                  className="text-input"
                  placeholder="http://localhost:11434/v1"
                  value={baseUrl}
                  required
                  data-testid="llm-base-url"
                  onChange={(e) => setBaseUrl(e.target.value)}
                />
              </label>

              <label className="field">
                <span>Model</span>
                <input
                  type="text"
                  className="text-input"
                  placeholder="llama3.2"
                  value={model}
                  required
                  data-testid="llm-model"
                  onChange={(e) => setModel(e.target.value)}
                />
              </label>

              <label className="field">
                <span>API Key (optional)</span>
                <input
                  type="password"
                  className="text-input"
                  placeholder="Optional Bearer token"
                  value={apiKey}
                  autoComplete="off"
                  onChange={(e) => setApiKey(e.target.value)}
                />
              </label>
            </div>
          )}

          {testResult && (
            <div
              className={`inline-notice${testResult.ok ? ' is-success' : ' is-error'}`}
              role="status"
            >
              {testResult.message}
            </div>
          )}

          <div className="modal-footer">
            {backend === 'openai-compat' && (
              <button
                type="button"
                className="btn-secondary"
                disabled={testing}
                onClick={handleTestConnection}
              >
                {testing ? 'Testing…' : 'Test Connection'}
              </button>
            )}
            {editingId && (
              <button type="button" className="btn-ghost" onClick={resetForm}>
                Cancel Edit
              </button>
            )}
            <button type="submit" className="btn-primary" data-testid="save-llm-profile-btn">
              {editingId ? 'Update Profile' : 'Save Profile'}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
