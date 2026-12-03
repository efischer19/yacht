import { useEffect, useRef, useState } from 'react';
import {
  ALLOWED_DIE_SIDES,
  buildCustomRuleset,
  getAvailableLowerCategories,
  getUpperCategoriesForSides,
  suggestUpperBonusThreshold,
  type AllowedDieSides,
  type CategoryId,
  type ColumnMode,
  type RulesetConfig,
} from '../engine';

interface CustomRulesetModalProps {
  readonly open: boolean;
  readonly currentRuleset: RulesetConfig;
  readonly onClose: () => void;
  readonly onApply: (ruleset: RulesetConfig) => void;
}

type ColumnPreset = 'single' | 'double' | 'triple';

function columnsFromPreset(preset: ColumnPreset): ColumnMode[] {
  if (preset === 'triple') return ['free', 'down', 'up'];
  if (preset === 'double') return ['free', 'down'];
  return ['free'];
}

function presetFromColumns(cols: readonly ColumnMode[]): ColumnPreset {
  if (cols.length >= 3) return 'triple';
  if (cols.length === 2) return 'double';
  return 'single';
}

export function CustomRulesetModal({
  open,
  currentRuleset,
  onClose,
  onApply,
}: CustomRulesetModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  const [name, setName] = useState(
    currentRuleset.id === 'custom' ? currentRuleset.name : 'Custom Table',
  );
  const [diceCount, setDiceCount] = useState(currentRuleset.diceCount);
  const [dieSides, setDieSides] = useState<AllowedDieSides>(
    (ALLOWED_DIE_SIDES.includes(currentRuleset.dieSides as AllowedDieSides)
      ? currentRuleset.dieSides
      : 6) as AllowedDieSides,
  );
  const [rollsPerTurn, setRollsPerTurn] = useState(currentRuleset.rollsPerTurn);
  const [bankUnusedRolls, setBankUnusedRolls] = useState(currentRuleset.bankUnusedRolls);
  const [columnPreset, setColumnPreset] = useState<ColumnPreset>(
    presetFromColumns(currentRuleset.columns),
  );
  const [enableUpperBonus, setEnableUpperBonus] = useState(
    currentRuleset.upperBonusThreshold !== null,
  );
  const [upperThreshold, setUpperThreshold] = useState(
    currentRuleset.upperBonusThreshold ?? suggestUpperBonusThreshold(currentRuleset.diceCount, currentRuleset.dieSides),
  );
  const [upperPoints, setUpperPoints] = useState(currentRuleset.upperBonusPoints || 35);
  const [allowMultiYachtBonus, setAllowMultiYachtBonus] = useState(
    currentRuleset.allowMultiYachtBonus,
  );
  const [jokerRules, setJokerRules] = useState(currentRuleset.jokerRules);
  const [selectedCategories, setSelectedCategories] = useState<Set<CategoryId>>(
    () => new Set(currentRuleset.categories.map((c) => c.id)),
  );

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

  const upperOptions = getUpperCategoriesForSides(dieSides);
  const lowerOptions = getAvailableLowerCategories(diceCount, dieSides);

  const toggleCategory = (id: CategoryId) => {
    setSelectedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const orderedIds = [
      ...upperOptions.map((c) => c.id).filter((id) => selectedCategories.has(id)),
      ...lowerOptions.map((c) => c.id).filter((id) => selectedCategories.has(id)),
    ];
    const customConfig = buildCustomRuleset({
      name,
      diceCount,
      dieSides,
      rollsPerTurn,
      bankUnusedRolls,
      columns: columnsFromPreset(columnPreset),
      upperBonusThreshold: enableUpperBonus ? upperThreshold : null,
      upperBonusPoints: enableUpperBonus ? upperPoints : 0,
      allowMultiYachtBonus,
      multiYachtBonusPoints: 100,
      jokerRules,
      categoryIds: orderedIds,
    });
    onApply(customConfig);
  };

  return (
    <dialog
      ref={dialogRef}
      className="modal-dialog modal-wide"
      aria-labelledby="custom-ruleset-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <form className="modal-body" onSubmit={handleSubmit}>
        <div className="modal-header">
          <h2 id="custom-ruleset-title">Custom Ruleset Builder</h2>
          <button type="button" className="btn-ghost btn-sm" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        <p className="modal-note">
          Custom and multi-column rulesets run with Greedy CPU or BYO LLM opponents (EV-Heuristic
          CPU is reserved for standard 5d6 single-column presets).
        </p>

        <div className="form-grid">
          <label className="field">
            <span>Ruleset Name</span>
            <input
              type="text"
              className="text-input"
              value={name}
              maxLength={32}
              onChange={(e) => setName(e.target.value)}
            />
          </label>

          <label className="field">
            <span>Dice Count (3–8)</span>
            <input
              type="number"
              className="text-input"
              min={3}
              max={8}
              value={diceCount}
              data-testid="custom-dice-count"
              onChange={(e) => setDiceCount(Number(e.target.value))}
            />
          </label>

          <label className="field">
            <span>Die Sides</span>
            <select
              className="select-input"
              value={dieSides}
              data-testid="custom-die-sides"
              onChange={(e) => {
                const nextSides = Number(e.target.value) as AllowedDieSides;
                setDieSides(nextSides);
                setSelectedCategories((prev) => {
                  const next = new Set(prev);
                  for (const upper of getUpperCategoriesForSides(nextSides)) {
                    next.add(upper.id);
                  }
                  return next;
                });
                setUpperThreshold(suggestUpperBonusThreshold(diceCount, nextSides));
              }}
            >
              {ALLOWED_DIE_SIDES.map((sides) => (
                <option key={sides} value={sides}>
                  d{sides} (1–{sides})
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>Rolls per Turn (1–5)</span>
            <input
              type="number"
              className="text-input"
              min={1}
              max={5}
              value={rollsPerTurn}
              onChange={(e) => setRollsPerTurn(Number(e.target.value))}
            />
          </label>

          <label className="field">
            <span>Scorecard Columns</span>
            <select
              className="select-input"
              value={columnPreset}
              data-testid="custom-columns"
              onChange={(e) => setColumnPreset(e.target.value as ColumnPreset)}
            >
              <option value="single">Single (Free)</option>
              <option value="double">Double (Free + Down)</option>
              <option value="triple">Triple (Free + Down + Up)</option>
            </select>
          </label>
        </div>

        <fieldset className="toggle-group">
          <legend>Special Rules</legend>
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={bankUnusedRolls}
              onChange={(e) => setBankUnusedRolls(e.target.checked)}
            />
            Bank unused rolls across turns
          </label>
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={enableUpperBonus}
              onChange={(e) => setEnableUpperBonus(e.target.checked)}
            />
            Upper section bonus
          </label>
          {enableUpperBonus && (
            <div className="inline-inputs">
              <label className="field-inline">
                <span>Threshold</span>
                <input
                  type="number"
                  className="text-input input-narrow"
                  min={1}
                  value={upperThreshold}
                  onChange={(e) => setUpperThreshold(Number(e.target.value))}
                />
              </label>
              <label className="field-inline">
                <span>Bonus Pts</span>
                <input
                  type="number"
                  className="text-input input-narrow"
                  min={0}
                  value={upperPoints}
                  onChange={(e) => setUpperPoints(Number(e.target.value))}
                />
              </label>
            </div>
          )}
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={allowMultiYachtBonus}
              onChange={(e) => setAllowMultiYachtBonus(e.target.checked)}
            />
            Extra 5-of-a-Kind bonus (+100)
          </label>
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={jokerRules}
              onChange={(e) => setJokerRules(e.target.checked)}
            />
            Joker placement rules
          </label>
        </fieldset>

        <fieldset className="category-picker">
          <legend>Upper Categories ({upperOptions.length})</legend>
          <div className="checkbox-grid">
            {upperOptions.map((cat) => (
              <label key={cat.id} className="checkbox-label">
                <input
                  type="checkbox"
                  checked={selectedCategories.has(cat.id)}
                  onChange={() => toggleCategory(cat.id)}
                />
                {cat.label}
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="category-picker">
          <legend>Lower Categories ({lowerOptions.length} compatible)</legend>
          <div className="checkbox-grid">
            {lowerOptions.map((cat) => (
              <label key={cat.id} className="checkbox-label" title={cat.description}>
                <input
                  type="checkbox"
                  checked={selectedCategories.has(cat.id)}
                  onChange={() => toggleCategory(cat.id)}
                />
                {cat.label}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="modal-footer">
          <button type="button" className="btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" data-testid="apply-custom-ruleset-btn">
            Start Custom Game
          </button>
        </div>
      </form>
    </dialog>
  );
}
