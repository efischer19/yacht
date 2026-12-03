import { useEffect } from 'react';
import type { CategoryId, LegalScoreCell, RulesetConfig } from '../engine';
import type { FocusedCell } from '../components/Scorecard';

interface UseKeyboardControlsOptions {
  readonly enabled: boolean;
  readonly isHumanTurn: boolean;
  readonly isGameFinished: boolean;
  readonly diceCount: number;
  readonly rollsUsed: number;
  readonly rollsRemaining: number;
  readonly config: RulesetConfig;
  readonly legalCells: readonly LegalScoreCell[];
  readonly focusedCell: FocusedCell | null;
  readonly onToggleHold: (dieIndex: number) => void;
  readonly onRoll: () => void;
  readonly onFocusCell: (cell: FocusedCell | null) => void;
  readonly onScore: (categoryId: CategoryId, columnIndex: number) => void;
  readonly onToggleHelp: () => void;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  if (target.closest('dialog[open]')) return true;
  return false;
}

function focusScoreButton(cell: FocusedCell): void {
  const selector = `button[data-cat="${cell.categoryId}"][data-col="${cell.columnIndex}"]`;
  const btn = document.querySelector<HTMLButtonElement>(selector);
  btn?.focus();
}

export function useKeyboardControls({
  enabled,
  isHumanTurn,
  isGameFinished,
  diceCount,
  rollsUsed,
  rollsRemaining,
  config,
  legalCells,
  focusedCell,
  onToggleHold,
  onRoll,
  onFocusCell,
  onScore,
  onToggleHelp,
}: UseKeyboardControlsOptions): void {
  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isEditableElement(event.target)) return;

      if (event.key === '?') {
        event.preventDefault();
        onToggleHelp();
        return;
      }

      if (!isHumanTurn || isGameFinished) return;

      // Keys 1..8 toggle hold on corresponding die
      if (event.key >= '1' && event.key <= '8') {
        const idx = Number(event.key) - 1;
        if (idx < diceCount && rollsUsed > 0 && rollsRemaining > 0) {
          event.preventDefault();
          onToggleHold(idx);
        }
        return;
      }

      // Space rolls dice (unless user focused a non-dice/non-roll interactive button in header/scorecard)
      if (event.key === ' ' || event.code === 'Space') {
        const activeEl = document.activeElement;
        const isSafeForSpaceRoll =
          !activeEl ||
          activeEl === document.body ||
          activeEl.classList.contains('die-btn') ||
          activeEl.classList.contains('roll-btn') ||
          activeEl.classList.contains('scorecard-scroll');
        if (isSafeForSpaceRoll && rollsRemaining > 0) {
          event.preventDefault();
          onRoll();
        }
        return;
      }

      // Arrow keys navigate legal scorecard cells; Enter commits focused legal cell
      if (
        event.key === 'ArrowDown' ||
        event.key === 'ArrowUp' ||
        event.key === 'ArrowLeft' ||
        event.key === 'ArrowRight'
      ) {
        if (legalCells.length === 0) return;
        event.preventDefault();

        const catOrder = new Map<CategoryId, number>();
        config.categories.forEach((cat, idx) => catOrder.set(cat.id, idx));

        const sortedLegal = [...legalCells].sort((a, b) => {
          if (a.columnIndex !== b.columnIndex) return a.columnIndex - b.columnIndex;
          return (catOrder.get(a.categoryId) ?? 0) - (catOrder.get(b.categoryId) ?? 0);
        });

        const currentIdx = focusedCell
          ? sortedLegal.findIndex(
              (c) =>
                c.categoryId === focusedCell.categoryId &&
                c.columnIndex === focusedCell.columnIndex,
            )
          : -1;

        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          const currentCol =
            currentIdx >= 0
              ? (sortedLegal[currentIdx]?.columnIndex ?? 0)
              : (sortedLegal[0]?.columnIndex ?? 0);
          const colCells = sortedLegal.filter((c) => c.columnIndex === currentCol);
          if (colCells.length === 0) return;
          const posInCol = focusedCell
            ? colCells.findIndex((c) => c.categoryId === focusedCell.categoryId)
            : -1;
          const nextPos =
            posInCol === -1
              ? event.key === 'ArrowDown'
                ? 0
                : colCells.length - 1
              : (posInCol + (event.key === 'ArrowDown' ? 1 : -1) + colCells.length) %
                colCells.length;
          const target = colCells[nextPos]!;
          const nextCell: FocusedCell = {
            categoryId: target.categoryId,
            columnIndex: target.columnIndex,
          };
          onFocusCell(nextCell);
          focusScoreButton(nextCell);
          return;
        }

        // ArrowLeft / ArrowRight across columns
        const distinctCols = Array.from(new Set(sortedLegal.map((c) => c.columnIndex))).sort(
          (a, b) => a - b,
        );
        if (distinctCols.length <= 1) return;
        const currCol = focusedCell?.columnIndex ?? distinctCols[0]!;
        const colPos = Math.max(0, distinctCols.indexOf(currCol));
        const nextCol =
          distinctCols[
            (colPos + (event.key === 'ArrowRight' ? 1 : -1) + distinctCols.length) %
              distinctCols.length
          ]!;
        const targetColCells = sortedLegal.filter((c) => c.columnIndex === nextCol);
        const currentCatRank = focusedCell ? (catOrder.get(focusedCell.categoryId) ?? 0) : 0;
        let nearest = targetColCells[0]!;
        let bestDist = Infinity;
        for (const c of targetColCells) {
          const dist = Math.abs((catOrder.get(c.categoryId) ?? 0) - currentCatRank);
          if (dist < bestDist) {
            bestDist = dist;
            nearest = c;
          }
        }
        const nextCell: FocusedCell = {
          categoryId: nearest.categoryId,
          columnIndex: nearest.columnIndex,
        };
        onFocusCell(nextCell);
        focusScoreButton(nextCell);
        return;
      }

      if (event.key === 'Enter' && focusedCell) {
        const activeEl = document.activeElement;
        const focusedIsScoreBtn =
          activeEl instanceof HTMLButtonElement &&
          activeEl.dataset['cat'] === focusedCell.categoryId &&
          Number(activeEl.dataset['col']) === focusedCell.columnIndex;
        // Let native button Enter fire when focus is already on that score button; otherwise trigger directly
        if (!focusedIsScoreBtn && (!activeEl || activeEl === document.body)) {
          const isLegal = legalCells.some(
            (c) =>
              c.categoryId === focusedCell.categoryId &&
              c.columnIndex === focusedCell.columnIndex,
          );
          if (isLegal) {
            event.preventDefault();
            onScore(focusedCell.categoryId, focusedCell.columnIndex);
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    enabled,
    isHumanTurn,
    isGameFinished,
    diceCount,
    rollsUsed,
    rollsRemaining,
    config,
    legalCells,
    focusedCell,
    onToggleHold,
    onRoll,
    onFocusCell,
    onScore,
    onToggleHelp,
  ]);
}
