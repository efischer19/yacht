import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  computePlayerTotals,
  createGame,
  generateRandomSeed,
  getLegalScoreCells,
  getPresetRuleset,
  getRollsRemaining,
  getTotalRollsAvailable,
  hydrateRuleset,
  rollDice,
  scoreCategory,
  toggleHold,
  type CategoryId,
  type FairnessMode,
  type GameState,
  type RulesetConfig,
  type RulesetId,
} from './engine';
import { CustomRulesetModal } from './components/CustomRulesetModal';
import { DiceTray } from './components/DiceTray';
import { Scorecard, type FocusedCell } from './components/Scorecard';
import { SeedBar } from './components/SeedBar';
import {
  clearSavedGame,
  loadSavedGame,
  loadThemePreference,
  saveGameSnapshot,
  saveThemePreference,
  type SavedGameSnapshot,
  type ThemePreference,
} from './hooks/usePersistence';
import { createDefaultSoloSeat, type SeatConfig, type TurnLogEntry } from './types/seats';
import { parseUrlParams, syncUrlParams } from './utils/urlSync';

function buildInitialGame(): {
  readonly game: GameState;
  readonly seats: SeatConfig[];
  readonly pendingResume: SavedGameSnapshot | null;
} {
  const urlParams = parseUrlParams(typeof window !== 'undefined' ? window.location.search : '');
  const saved = loadSavedGame();
  const hasInProgressSave = saved !== null && saved.game.status === 'playing';
  const ruleset = getPresetRuleset(urlParams.rules ?? 'classic13');
  const seed = urlParams.seed ?? generateRandomSeed();
  const fairness: FairnessMode = urlParams.fairness ?? 'shared';

  return {
    game: createGame({ seed, ruleset, playerCount: 1, fairness }),
    seats: createDefaultSoloSeat(),
    pendingResume: hasInProgressSave ? saved : null,
  };
}

export function App() {
  const [initial] = useState(buildInitialGame);
  const [game, setGame] = useState<GameState>(initial.game);
  const [seats, setSeats] = useState<SeatConfig[]>(initial.seats);
  const [turnLog, setTurnLog] = useState<TurnLogEntry[]>([]);
  const [pendingResume, setPendingResume] = useState<SavedGameSnapshot | null>(
    initial.pendingResume,
  );
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [rollSequence, setRollSequence] = useState(0);
  const [focusedCell, setFocusedCell] = useState<FocusedCell | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [theme, setTheme] = useState<ThemePreference>(() => loadThemePreference());

  const ruleset: RulesetConfig = useMemo(
    () => hydrateRuleset(game.rulesetSpec),
    [game.rulesetSpec],
  );

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'system') {
      root.removeAttribute('data-theme');
    } else {
      root.setAttribute('data-theme', theme);
    }
    saveThemePreference(theme);
  }, [theme]);

  useEffect(() => {
    syncUrlParams({
      seed: game.seed,
      rules: ruleset.id,
      fairness: game.fairness,
    });
  }, [game.seed, game.fairness, ruleset.id]);

  useEffect(() => {
    if (pendingResume !== null) return;
    if (game.status === 'finished') {
      clearSavedGame();
      return;
    }
    if (game.rollsUsed > 0 || game.roundIndex > 0 || game.currentPlayerIndex > 0) {
      saveGameSnapshot({
        version: 1,
        game,
        seats,
        turnLog,
        savedAt: Date.now(),
      });
    }
  }, [game, seats, turnLog, pendingResume]);

  const activeSeat = seats[game.currentPlayerIndex] ?? seats[0]!;
  const isHumanTurn = activeSeat.controller.type === 'human';
  const rollsRemaining = getRollsRemaining(game, ruleset);
  const totalRollsAvailable = getTotalRollsAvailable(game, ruleset);
  const legalCells = useMemo(() => getLegalScoreCells(game, ruleset), [game, ruleset]);

  const startFreshGame = useCallback(
    (nextRuleset: RulesetConfig, nextSeed: string, nextFairness: FairnessMode = game.fairness) => {
      setPendingResume(null);
      clearSavedGame();
      setGame(
        createGame({
          seed: nextSeed,
          ruleset: nextRuleset,
          playerCount: seats.length,
          fairness: nextFairness,
        }),
      );
      setTurnLog([]);
      setFocusedCell(null);
      setRollSequence(0);
      setAnnouncement(`Started new ${nextRuleset.name} game with seed ${nextSeed}.`);
    },
    [game.fairness, seats.length],
  );

  const handleRoll = useCallback(() => {
    setPendingResume(null);
    setGame((prev) => {
      const next = rollDice(prev, ruleset);
      if (next !== prev) {
        setRollSequence((s) => s + 1);
        setAnnouncement(`${activeSeat.name} rolled ${next.dice.join(', ')}.`);
      }
      return next;
    });
  }, [ruleset, activeSeat.name]);

  const handleToggleHold = useCallback(
    (index: number) => {
      setGame((prev) => {
        const next = toggleHold(prev, index, ruleset);
        if (next !== prev) {
          const val = next.dice[index];
          const heldNow = next.held[index] === true;
          setAnnouncement(`Die ${index + 1} (${val}) ${heldNow ? 'held' : 'released'}.`);
        }
        return next;
      });
    },
    [ruleset],
  );

  const handleScore = useCallback(
    (categoryId: CategoryId, columnIndex: number) => {
      setPendingResume(null);
      setGame((prev) => {
        const result = scoreCategory(prev, ruleset, categoryId, columnIndex);
        const cat = ruleset.categories.find((c) => c.id === categoryId);
        const label = cat?.label ?? categoryId;
        const bonusNote =
          result.entry.multiYachtBonusAwarded > 0
            ? ` (+${result.entry.multiYachtBonusAwarded} bonus)`
            : '';
        setAnnouncement(`${activeSeat.name} scored ${result.entry.score} in ${label}${bonusNote}.`);
        setTurnLog((log) => [
          {
            id: `${Date.now()}-${log.length}`,
            seatIndex: prev.currentPlayerIndex,
            seatName: activeSeat.name,
            kind: 'score',
            message: `Scored ${result.entry.score} in ${label}${bonusNote}`,
            timestamp: Date.now(),
          },
          ...log.slice(0, 49),
        ]);
        setFocusedCell(null);
        return result.state;
      });
    },
    [ruleset, activeSeat.name],
  );

  const handleResumeSaved = () => {
    if (!pendingResume) return;
    setGame(pendingResume.game);
    setSeats([...pendingResume.seats]);
    setTurnLog([...pendingResume.turnLog]);
    setPendingResume(null);
    setAnnouncement('Resumed saved game.');
  };

  const handleDismissSaved = () => {
    clearSavedGame();
    setPendingResume(null);
  };

  const cycleTheme = () => {
    setTheme((prev) => (prev === 'system' ? 'light' : prev === 'light' ? 'dark' : 'system'));
  };

  const soloTotal = computePlayerTotals(game.scorecards[0]!, ruleset);

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="brand">
          <h1 className="brand-title">Yacht</h1>
          <span className="brand-tag">{ruleset.name}</span>
        </div>

        <div className="top-actions">
          <button
            type="button"
            className="btn-ghost btn-sm"
            data-testid="theme-toggle"
            onClick={cycleTheme}
            aria-label={`Color theme: ${theme}. Click to cycle.`}
          >
            Theme: {theme}
          </button>
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={() => startFreshGame(ruleset, generateRandomSeed())}
          >
            New Game
          </button>
        </div>
      </header>

      {pendingResume && (
        <aside className="resume-banner" role="region" aria-label="Resume saved game">
          <div>
            <strong>Saved game found:</strong> {pendingResume.game.rulesetSpec.name} · Seed{' '}
            <code>{pendingResume.game.seed}</code> · {pendingResume.seats.length}{' '}
            {pendingResume.seats.length === 1 ? 'player' : 'players'}
          </div>
          <div className="resume-actions">
            <button
              type="button"
              className="btn-primary btn-sm"
              data-testid="resume-game-btn"
              onClick={handleResumeSaved}
            >
              Resume Game
            </button>
            <button
              type="button"
              className="btn-ghost btn-sm"
              data-testid="discard-saved-btn"
              onClick={handleDismissSaved}
            >
              Start Fresh
            </button>
          </div>
        </aside>
      )}

      <SeedBar
        seed={game.seed}
        ruleset={ruleset}
        fairness={game.fairness}
        onSelectPreset={(id: RulesetId) => startFreshGame(getPresetRuleset(id), game.seed)}
        onApplySeed={(nextSeed) => startFreshGame(ruleset, nextSeed)}
        onRandomSeed={() => startFreshGame(ruleset, generateRandomSeed())}
        onOpenCustomRuleset={() => setCustomModalOpen(true)}
        onAnnounce={setAnnouncement}
      />

      <main className="table-layout">
        <div className="active-banner" data-testid="active-turn-banner">
          <span className="turn-title">
            {game.status === 'finished'
              ? `Game Complete — Final Score: ${soloTotal.grandTotal}`
              : `${activeSeat.name}'s Turn`}
          </span>
          <span className="turn-progress">
            Round {Math.min(game.roundIndex + 1, ruleset.categories.length * ruleset.columns.length)}{' '}
            of {ruleset.categories.length * ruleset.columns.length}
          </span>
        </div>

        <DiceTray
          dice={game.dice}
          held={game.held}
          diceCount={ruleset.diceCount}
          dieSides={ruleset.dieSides}
          rollsUsed={game.rollsUsed}
          rollsRemaining={rollsRemaining}
          totalRollsAvailable={totalRollsAvailable}
          bankedRolls={game.scorecards[game.currentPlayerIndex]?.bankedRolls ?? 0}
          bankUnusedRolls={ruleset.bankUnusedRolls}
          isHumanTurn={isHumanTurn}
          isGameFinished={game.status === 'finished'}
          isAiThinking={false}
          rollSequence={rollSequence}
          onToggleHold={handleToggleHold}
          onRoll={handleRoll}
        />

        <Scorecard
          game={game}
          config={ruleset}
          seats={seats}
          legalCells={legalCells}
          isHumanTurn={isHumanTurn}
          focusedCell={focusedCell}
          onFocusCell={setFocusedCell}
          onScore={handleScore}
        />
      </main>

      <CustomRulesetModal
        open={customModalOpen}
        currentRuleset={ruleset}
        onClose={() => setCustomModalOpen(false)}
        onApply={(customConfig) => {
          setCustomModalOpen(false);
          startFreshGame(customConfig, game.seed);
        }}
      />

      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>
    </div>
  );
}
