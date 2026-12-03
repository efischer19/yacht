import { useEffect, useRef, useState } from 'react';
import {
  BUILTIN_PRESETS,
  generateRandomSeed,
  getDailySeed,
  getPresetRuleset,
  withColumns,
  type ColumnMode,
  type FairnessMode,
  type RulesetConfig,
  type RulesetId,
} from '../engine';
import {
  downgradeIncompatibleEvSeats,
  type SeatConfig,
  type SeatController,
} from '../types/seats';

export interface LlmProfileSummary {
  readonly id: string;
  readonly name: string;
}

interface LobbyModalProps {
  readonly open: boolean;
  readonly currentRuleset: RulesetConfig;
  readonly currentSeats: readonly SeatConfig[];
  readonly currentSeed: string;
  readonly currentFairness: FairnessMode;
  readonly llmProfiles: readonly LlmProfileSummary[];
  readonly onClose: () => void;
  readonly onOpenCustomRuleset: () => void;
  readonly onOpenLlmSettings?: () => void;
  readonly onStartGame: (config: {
    readonly ruleset: RulesetConfig;
    readonly seats: SeatConfig[];
    readonly seed: string;
    readonly fairness: FairnessMode;
  }) => void;
}

export function LobbyModal({
  open,
  currentRuleset,
  currentSeats,
  currentSeed,
  currentFairness,
  llmProfiles,
  onClose,
  onOpenCustomRuleset,
  onOpenLlmSettings,
  onStartGame,
}: LobbyModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  const [ruleset, setRuleset] = useState<RulesetConfig>(currentRuleset);
  const [seats, setSeats] = useState<SeatConfig[]>([...currentSeats]);
  const [seed, setSeed] = useState<string>(currentSeed);
  const [fairness, setFairness] = useState<FairnessMode>(currentFairness);
  const [downgradeNote, setDowngradeNote] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  if (!open) return null;

  const applyRulesetChange = (nextRuleset: RulesetConfig) => {
    setRuleset(nextRuleset);
    const { seats: nextSeats, downgradedNames } = downgradeIncompatibleEvSeats(
      seats,
      nextRuleset.isStandard,
    );
    if (downgradedNames.length > 0) {
      setSeats(nextSeats);
      setDowngradeNote(
        `EV-Heuristic CPU requires a standard 5d6 single-column preset. Downgraded ${downgradedNames.join(', ')} to Casual / Greedy CPU.`,
      );
    } else if (nextRuleset.isStandard) {
      setDowngradeNote(null);
    }
  };

  const handlePresetChange = (presetId: RulesetId) => {
    if (presetId === 'custom') {
      onClose();
      onOpenCustomRuleset();
      return;
    }
    const base = getPresetRuleset(presetId);
    applyRulesetChange(base);
  };

  const handleColumnToggle = (triple: boolean) => {
    const cols: ColumnMode[] = triple ? ['free', 'down', 'up'] : ['free'];
    applyRulesetChange(withColumns(ruleset, cols));
  };

  const handleAddSeat = () => {
    if (seats.length >= 8) return;
    const nextNum = seats.length + 1;
    setSeats((prev) => [
      ...prev,
      {
        id: `seat-${Date.now()}-${nextNum}`,
        name: `Player ${nextNum}`,
        controller: { type: 'human' },
      },
    ]);
  };

  const handleRemoveSeat = (index: number) => {
    if (seats.length <= 1) return;
    setSeats((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSeatNameChange = (index: number, name: string) => {
    setSeats((prev) => prev.map((s, idx) => (idx === index ? { ...s, name } : s)));
  };

  const handleControllerTypeChange = (index: number, type: SeatController['type']) => {
    setSeats((prev) =>
      prev.map((seat, idx) => {
        if (idx !== index) return seat;
        if (type === 'cpu-llm') {
          const defaultProfileId = llmProfiles[0]?.id ?? '';
          return {
            ...seat,
            controller: {
              type: 'cpu-llm',
              profileId:
                seat.controller.type === 'cpu-llm' ? seat.controller.profileId : defaultProfileId,
              persona: seat.controller.type === 'cpu-llm' ? seat.controller.persona : '',
            },
          };
        }
        return { ...seat, controller: { type } };
      }),
    );
  };

  const handleLlmProfileChange = (index: number, profileId: string) => {
    setSeats((prev) =>
      prev.map((seat, idx) =>
        idx === index && seat.controller.type === 'cpu-llm'
          ? { ...seat, controller: { ...seat.controller, profileId } }
          : seat,
      ),
    );
  };

  const handleLlmPersonaChange = (index: number, persona: string) => {
    setSeats((prev) =>
      prev.map((seat, idx) =>
        idx === index && seat.controller.type === 'cpu-llm'
          ? { ...seat, controller: { ...seat.controller, persona } }
          : seat,
      ),
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedSeats = seats.map((s, idx) => ({
      ...s,
      name: s.name.trim() || `Player ${idx + 1}`,
    }));
    const finalSeed = seed.trim() || generateRandomSeed();
    onStartGame({
      ruleset,
      seats: cleanedSeats,
      seed: finalSeed,
      fairness,
    });
  };

  const isTriple = ruleset.columns.length === 3;

  return (
    <dialog
      ref={dialogRef}
      className="modal-dialog modal-wide"
      aria-labelledby="lobby-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <form className="modal-body" onSubmit={handleSubmit}>
        <div className="modal-header">
          <h2 id="lobby-title">Table Setup &amp; Players</h2>
          <button type="button" className="btn-ghost btn-sm" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        <div className="form-grid">
          <label className="field">
            <span>Ruleset</span>
            <select
              className="select-input"
              value={ruleset.id}
              data-testid="lobby-ruleset-select"
              onChange={(e) => handlePresetChange(e.target.value as RulesetId)}
            >
              {BUILTIN_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.name} ({preset.diceCount}d{preset.dieSides}, {preset.categories.length}{' '}
                  cats)
                </option>
              ))}
              <option value="custom">
                Custom{ruleset.id === 'custom' ? ` (${ruleset.name})` : '…'}
              </option>
            </select>
          </label>

          <label className="field">
            <span>Dice Fairness (Multi-seat)</span>
            <select
              className="select-input"
              value={fairness}
              data-testid="lobby-fairness-select"
              onChange={(e) => setFairness(e.target.value as FairnessMode)}
            >
              <option value="shared">Shared Dice Stream (same rolls per turn)</option>
              <option value="independent">Independent Streams (per-seat seed)</option>
            </select>
          </label>
        </div>

        <div className="lobby-row-inline">
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={isTriple}
              data-testid="lobby-triple-column-toggle"
              onChange={(e) => handleColumnToggle(e.target.checked)}
            />
            Triple Column (Free / Down / Up)
          </label>

          <div className="lobby-seed-inline">
            <label htmlFor="lobby-seed-input" className="seed-label">
              Seed
            </label>
            <input
              id="lobby-seed-input"
              type="text"
              className="text-input seed-input"
              value={seed}
              maxLength={64}
              data-testid="lobby-seed-input"
              onChange={(e) => setSeed(e.target.value)}
            />
            <button
              type="button"
              className="btn-ghost btn-sm"
              onClick={() => setSeed(getDailySeed())}
            >
              Daily
            </button>
            <button
              type="button"
              className="btn-ghost btn-sm"
              onClick={() => setSeed(generateRandomSeed())}
            >
              Random
            </button>
          </div>
        </div>

        {downgradeNote && (
          <div className="inline-notice" role="status" data-testid="ev-downgrade-note">
            {downgradeNote}
          </div>
        )}

        <fieldset className="seat-list-fieldset">
          <legend>Seats ({seats.length} / 8)</legend>

          <div className="seat-rows">
            {seats.map((seat, idx) => (
              <div key={seat.id} className="seat-row" data-testid={`lobby-seat-${idx}`}>
                <span className="seat-index">#{idx + 1}</span>
                <input
                  type="text"
                  className="text-input seat-name-input"
                  aria-label={`Seat ${idx + 1} name`}
                  value={seat.name}
                  maxLength={24}
                  data-testid={`seat-name-${idx}`}
                  onChange={(e) => handleSeatNameChange(idx, e.target.value)}
                />

                <select
                  className="select-input seat-controller-select"
                  aria-label={`Seat ${idx + 1} controller`}
                  value={seat.controller.type}
                  data-testid={`seat-controller-${idx}`}
                  onChange={(e) =>
                    handleControllerTypeChange(idx, e.target.value as SeatController['type'])
                  }
                >
                  <option value="human">Human</option>
                  <option value="cpu-greedy">Casual / Greedy CPU</option>
                  <option value="cpu-ev" disabled={!ruleset.isStandard}>
                    EV-Heuristic CPU{!ruleset.isStandard ? ' (Standard 5d6 only)' : ''}
                  </option>
                  <option value="cpu-llm">BYO LLM CPU</option>
                </select>

                <button
                  type="button"
                  className="btn-ghost btn-sm"
                  disabled={seats.length <= 1}
                  aria-label={`Remove ${seat.name}`}
                  data-testid={`remove-seat-${idx}`}
                  onClick={() => handleRemoveSeat(idx)}
                >
                  Remove
                </button>

                {seat.controller.type === 'cpu-llm' && (
                  <div className="seat-llm-extras">
                    {llmProfiles.length > 0 ? (
                      <select
                        className="select-input"
                        aria-label={`Seat ${idx + 1} LLM profile`}
                        value={seat.controller.profileId}
                        onChange={(e) => handleLlmProfileChange(idx, e.target.value)}
                      >
                        {llmProfiles.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="llm-missing-hint">
                        No LLM profile yet — falls back to Greedy CPU until configured.
                        {onOpenLlmSettings && (
                          <>
                            {' '}
                            <button
                              type="button"
                              className="btn-link"
                              onClick={() => {
                                onClose();
                                onOpenLlmSettings();
                              }}
                            >
                              Open LLM Settings
                            </button>
                          </>
                        )}
                      </span>
                    )}
                    <input
                      type="text"
                      className="text-input persona-input"
                      aria-label={`Seat ${idx + 1} persona`}
                      placeholder="Optional persona (e.g. Aggressive risk-taker)"
                      value={seat.controller.persona ?? ''}
                      maxLength={80}
                      onChange={(e) => handleLlmPersonaChange(idx, e.target.value)}
                    />
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="seat-list-actions">
            <button
              type="button"
              className="btn-secondary btn-sm"
              disabled={seats.length >= 8}
              data-testid="add-seat-btn"
              onClick={handleAddSeat}
            >
              + Add Seat
            </button>
          </div>
        </fieldset>

        <div className="modal-footer">
          <button type="button" className="btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" data-testid="start-lobby-game-btn">
            Start Game
          </button>
        </div>
      </form>
    </dialog>
  );
}
