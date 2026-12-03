import { useState } from 'react';
import {
  BUILTIN_PRESETS,
  getDailySeed,
  type FairnessMode,
  type RulesetConfig,
  type RulesetId,
} from '../engine';
import { buildShareUrl } from '../utils/urlSync';

interface SeedBarProps {
  readonly seed: string;
  readonly ruleset: RulesetConfig;
  readonly fairness: FairnessMode;
  readonly onSelectPreset: (presetId: RulesetId) => void;
  readonly onApplySeed: (seed: string) => void;
  readonly onRandomSeed: () => void;
  readonly onOpenCustomRuleset: () => void;
  readonly onAnnounce: (msg: string) => void;
}

export function SeedBar({
  seed,
  ruleset,
  fairness,
  onSelectPreset,
  onApplySeed,
  onRandomSeed,
  onOpenCustomRuleset,
  onAnnounce,
}: SeedBarProps) {
  const [copied, setCopied] = useState(false);
  const [editingSeed, setEditingSeed] = useState(false);
  const [draftSeed, setDraftSeed] = useState(seed);

  const handleCopyLink = async () => {
    const shareUrl = buildShareUrl(window.location.href, {
      seed,
      rules: ruleset.id,
      fairness,
    });
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      onAnnounce('Seed link copied to clipboard.');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onAnnounce(`Share link: ${shareUrl}`);
    }
  };

  const handleSeedSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draftSeed.trim();
    if (cleaned.length > 0 && cleaned !== seed) {
      onApplySeed(cleaned);
    }
    setEditingSeed(false);
  };

  return (
    <section className="seed-bar" aria-label="Ruleset and seed controls">
      <div className="seed-bar-group">
        <label htmlFor="preset-select" className="seed-label">
          Ruleset
        </label>
        <select
          id="preset-select"
          className="select-input"
          value={ruleset.id}
          data-testid="preset-select"
          onChange={(e) => {
            const val = e.target.value as RulesetId;
            if (val === 'custom') {
              onOpenCustomRuleset();
            } else {
              onSelectPreset(val);
            }
          }}
        >
          {BUILTIN_PRESETS.map((preset) => (
            <option key={preset.id} value={preset.id}>
              {preset.name} ({preset.diceCount}d{preset.dieSides}, {preset.categories.length} cats)
            </option>
          ))}
          <option value="custom">
            Custom{ruleset.id === 'custom' ? ` (${ruleset.name})` : '…'}
          </option>
        </select>
        <button
          type="button"
          className="btn-ghost btn-sm"
          data-testid="customize-rules-btn"
          onClick={onOpenCustomRuleset}
        >
          Customize
        </button>
      </div>

      <div className="seed-bar-group">
        <span className="seed-label">Seed</span>
        {editingSeed ? (
          <form className="seed-edit-form" onSubmit={handleSeedSubmit}>
            <input
              type="text"
              className="text-input seed-input"
              aria-label="Enter custom seed"
              value={draftSeed}
              maxLength={64}
              onChange={(e) => setDraftSeed(e.target.value)}
              autoFocus
            />
            <button type="submit" className="btn-secondary btn-sm">
              Set
            </button>
            <button
              type="button"
              className="btn-ghost btn-sm"
              onClick={() => {
                setDraftSeed(seed);
                setEditingSeed(false);
              }}
            >
              Cancel
            </button>
          </form>
        ) : (
          <button
            type="button"
            className="seed-chip"
            title="Click to enter a custom seed"
            data-testid="seed-display"
            onClick={() => {
              setDraftSeed(seed);
              setEditingSeed(true);
            }}
          >
            <code>{seed}</code>
          </button>
        )}

        <button
          type="button"
          className="btn-ghost btn-sm"
          data-testid="daily-seed-btn"
          onClick={() => onApplySeed(getDailySeed())}
        >
          Daily
        </button>
        <button
          type="button"
          className="btn-ghost btn-sm"
          data-testid="new-seed-btn"
          onClick={onRandomSeed}
        >
          New Seed
        </button>
        <button
          type="button"
          className="btn-secondary btn-sm"
          data-testid="copy-seed-link-btn"
          onClick={handleCopyLink}
        >
          {copied ? 'Copied!' : 'Copy Seed Link'}
        </button>
      </div>
    </section>
  );
}
