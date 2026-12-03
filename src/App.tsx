import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  setHoldMask,
  toggleHold,
  type CategoryId,
  type FairnessMode,
  type GameState,
  type RulesetConfig,
  type RulesetId,
} from './engine';
import { createLlmOpponentAgent } from './ai/llmAdapter';
import { createWorkerCpuAgent, type CpuSpeed } from './ai/workerClient';
import { CustomRulesetModal } from './components/CustomRulesetModal';
import { DiceTray } from './components/DiceTray';
import { GameOverModal } from './components/GameOverModal';
import { LlmSettingsModal } from './components/LlmSettingsModal';
import { LobbyModal } from './components/LobbyModal';
import { PwaUpdateToast } from './components/PwaUpdateToast';
import { Scorecard, type FocusedCell } from './components/Scorecard';
import { SeedBar } from './components/SeedBar';
import { ShortcutsModal } from './components/ShortcutsModal';
import { TurnLog } from './components/TurnLog';
import { useKeyboardControls } from './hooks/useKeyboardControls';
import {
  clearSavedGame,
  loadSavedGame,
  loadThemePreference,
  saveGameSnapshot,
  saveThemePreference,
  type SavedGameSnapshot,
  type ThemePreference,
} from './hooks/usePersistence';
import { loadLlmProfiles, saveLlmProfiles, type LlmProfile } from './types/llm';
import {
  createDefaultSoloSeat,
  downgradeIncompatibleEvSeats,
  type SeatConfig,
  type TurnLogEntry,
} from './types/seats';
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

function controllerBadgeLabel(seat: SeatConfig): string {
  switch (seat.controller.type) {
    case 'human':
      return 'Human';
    case 'cpu-greedy':
      return 'Greedy CPU';
    case 'cpu-ev':
      return 'EV CPU';
    case 'cpu-llm':
      return 'LLM CPU';
  }
}

export function App() {
  const [initial] = useState(buildInitialGame);
  const [game, setGame] = useState<GameState>(initial.game);
  const [seats, setSeats] = useState<SeatConfig[]>(initial.seats);
  const [turnLog, setTurnLog] = useState<TurnLogEntry[]>([]);
  const [pendingResume, setPendingResume] = useState<SavedGameSnapshot | null>(
    initial.pendingResume,
  );
  const [lobbyOpen, setLobbyOpen] = useState(false);
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [llmModalOpen, setLlmModalOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [llmProfiles, setLlmProfiles] = useState<LlmProfile[]>(() => loadLlmProfiles());
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [gameOverDismissed, setGameOverDismissed] = useState(false);
  const [downgradeBanner, setDowngradeBanner] = useState<string | null>(null);
  const [rollSequence, setRollSequence] = useState(0);
  const [focusedCell, setFocusedCell] = useState<FocusedCell | null>(null);
  const [pendingCpuHold, setPendingCpuHold] = useState<readonly boolean[] | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [theme, setTheme] = useState<ThemePreference>(() => loadThemePreference());
  const [cpuSpeed, setCpuSpeed] = useState<CpuSpeed>('normal');
  const cpuSpeedRef = useRef<CpuSpeed>(cpuSpeed);
  useEffect(() => {
    cpuSpeedRef.current = cpuSpeed;
  }, [cpuSpeed]);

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
  const hasAnyCpu = seats.some((s) => s.controller.type !== 'human');
  const rollsRemaining = getRollsRemaining(game, ruleset);
  const totalRollsAvailable = getTotalRollsAvailable(game, ruleset);
  const legalCells = useMemo(() => getLegalScoreCells(game, ruleset), [game, ruleset]);

  const startFreshGame = useCallback(
    (
      nextRuleset: RulesetConfig,
      nextSeed: string,
      nextSeats: readonly SeatConfig[] = seats,
      nextFairness: FairnessMode = game.fairness,
    ) => {
      const { seats: compatibleSeats, downgradedNames } = downgradeIncompatibleEvSeats(
        nextSeats,
        nextRuleset.isStandard,
      );
      setPendingResume(null);
      setGameOverDismissed(false);
      clearSavedGame();
      setSeats(compatibleSeats);
      setGame(
        createGame({
          seed: nextSeed,
          ruleset: nextRuleset,
          playerCount: compatibleSeats.length,
          fairness: nextFairness,
        }),
      );
      setTurnLog([]);
      setFocusedCell(null);
      setRollSequence(0);
      if (downgradedNames.length > 0) {
        setDowngradeBanner(
          `EV-Heuristic CPU disabled for ${nextRuleset.name}: switched ${downgradedNames.join(', ')} to Greedy CPU.`,
        );
      } else {
        setDowngradeBanner(null);
      }
      setAnnouncement(
        `Started new ${nextRuleset.name} game (${compatibleSeats.length} ${compatibleSeats.length === 1 ? 'player' : 'players'}) with seed ${nextSeed}.`,
      );
    },
    [game.fairness, seats],
  );

  const handleRollWithMask = useCallback(
    (holdMask: readonly boolean[]) => {
      setPendingResume(null);
      setPendingCpuHold(null);
      setGame((prev) => {
        const masked = setHoldMask(prev, holdMask, ruleset);
        const next = rollDice(masked, ruleset);
        if (next !== prev) {
          setRollSequence((s) => s + 1);
          setAnnouncement(`${activeSeat.name} rolled ${next.dice.join(', ')}.`);
        }
        return next;
      });
    },
    [ruleset, activeSeat.name],
  );

  const handleRoll = useCallback(() => {
    setPendingResume(null);
    setPendingCpuHold(null);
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
    (categoryId: CategoryId, columnIndex: number, commentary?: string) => {
      setPendingResume(null);
      setGame((prev) => {
        const result = scoreCategory(prev, ruleset, categoryId, columnIndex);
        const cat = ruleset.categories.find((c) => c.id === categoryId);
        const label = cat?.label ?? categoryId;
        const bonusNote =
          result.entry.multiYachtBonusAwarded > 0
            ? ` (+${result.entry.multiYachtBonusAwarded} bonus)`
            : '';
        const nextSeat = seats[result.state.currentPlayerIndex];
        const handoff =
          result.state.status === 'finished'
            ? ' Game complete!'
            : seats.length > 1 && nextSeat
              ? ` Next up: ${nextSeat.name}.`
              : '';
        setAnnouncement(
          `${activeSeat.name} scored ${result.entry.score} in ${label}${bonusNote}.${commentary ? ` "${commentary}"` : ''}${handoff}`,
        );
        setTurnLog((log) => [
          {
            id: `${Date.now()}-${log.length}`,
            seatIndex: prev.currentPlayerIndex,
            seatName: activeSeat.name,
            kind: 'score',
            message: `Scored ${result.entry.score} in ${label}${bonusNote}`,
            ...(commentary ? { commentary } : {}),
            timestamp: Date.now(),
          },
          ...log.slice(0, 49),
        ]);
        setFocusedCell(null);
        return result.state;
      });
    },
    [ruleset, activeSeat.name, seats],
  );

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    setAnnouncement(message);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 4500);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const handleSaveLlmProfiles = useCallback((nextProfiles: LlmProfile[]) => {
    setLlmProfiles(nextProfiles);
    saveLlmProfiles(nextProfiles);
  }, []);

  const isAiActive =
    game.status === 'playing' &&
    !isHumanTurn &&
    !lobbyOpen &&
    !customModalOpen &&
    !llmModalOpen &&
    !shortcutsOpen &&
    pendingResume === null;

  useKeyboardControls({
    enabled: !lobbyOpen && !customModalOpen && !llmModalOpen && !shortcutsOpen,
    isHumanTurn,
    isGameFinished: game.status === 'finished',
    diceCount: ruleset.diceCount,
    rollsUsed: game.rollsUsed,
    rollsRemaining,
    config: ruleset,
    legalCells,
    focusedCell,
    onToggleHold: handleToggleHold,
    onRoll: handleRoll,
    onFocusCell: setFocusedCell,
    onScore: (catId, colIdx) => handleScore(catId, colIdx),
    onToggleHelp: () => setShortcutsOpen((open) => !open),
  });

  // Automated CPU & BYO LLM turn execution loop
  useEffect(() => {
    if (!isAiActive) {
      return;
    }

    const controller = new AbortController();
    const { signal } = controller;
    let cancelled = false;

    const runStep = async () => {
      try {
        if (game.rollsUsed === 0) {
          const initialDelay = cpuSpeedRef.current === 'fast' ? 50 : 280;
          await new Promise<void>((resolve, reject) => {
            const timer = window.setTimeout(resolve, initialDelay);
            signal.addEventListener(
              'abort',
              () => {
                window.clearTimeout(timer);
                reject(new DOMException('Aborted', 'AbortError'));
              },
              { once: true },
            );
          });
          if (!cancelled && !signal.aborted) {
            handleRoll();
          }
          return;
        }

        const seatController = activeSeat.controller;
        const agent =
          seatController.type === 'cpu-llm'
            ? createLlmOpponentAgent({
                profile: llmProfiles.find((p) => p.id === seatController.profileId),
                seatName: activeSeat.name,
                persona: seatController.persona,
                onFallback: (reason) => {
                  const toastText = `[${activeSeat.name}] LLM fallback used`;
                  showToast(toastText);
                  setTurnLog((log) => [
                    {
                      id: `fb-${Date.now()}-${log.length}`,
                      seatIndex: game.currentPlayerIndex,
                      seatName: activeSeat.name,
                      kind: 'fallback',
                      message: `LLM fallback used (${reason})`,
                      timestamp: Date.now(),
                    },
                    ...log.slice(0, 49),
                  ]);
                },
              })
            : createWorkerCpuAgent(
                seatController.type === 'cpu-ev' && ruleset.isStandard ? 'ev' : 'greedy',
                () => cpuSpeedRef.current,
              );

        const decision = await agent.chooseAction(game, game.currentPlayerIndex, signal);
        if (cancelled || signal.aborted) return;

        if (decision.action === 'reroll') {
          if (decision.commentary) {
            const commentary = decision.commentary;
            setAnnouncement(`${activeSeat.name}: "${commentary}"`);
            setTurnLog((log) => [
              {
                id: `roll-${Date.now()}-${log.length}`,
                seatIndex: game.currentPlayerIndex,
                seatName: activeSeat.name,
                kind: 'roll',
                message: 'Rerolling unheld dice',
                commentary,
                timestamp: Date.now(),
              },
              ...log.slice(0, 49),
            ]);
          }
          setPendingCpuHold(decision.holdMask);
          const holdBeat = cpuSpeedRef.current === 'fast' ? 40 : 220;
          await new Promise<void>((resolve, reject) => {
            const timer = window.setTimeout(resolve, holdBeat);
            signal.addEventListener(
              'abort',
              () => {
                window.clearTimeout(timer);
                reject(new DOMException('Aborted', 'AbortError'));
              },
              { once: true },
            );
          });
          if (!cancelled && !signal.aborted) {
            handleRollWithMask(decision.holdMask);
          }
        } else {
          setPendingCpuHold(null);
          handleScore(decision.categoryId, decision.columnIndex, decision.commentary);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      }
    };

    void runStep();

    return () => {
      cancelled = true;
      setPendingCpuHold(null);
      controller.abort();
    };
  }, [
    game,
    ruleset,
    activeSeat,
    llmProfiles,
    isAiActive,
    handleRoll,
    handleRollWithMask,
    handleScore,
    showToast,
  ]);

  const handleResumeSaved = () => {
    if (!pendingResume) return;
    setGame(pendingResume.game);
    setSeats([...pendingResume.seats]);
    setTurnLog([...pendingResume.turnLog]);
    setPendingResume(null);
    setGameOverDismissed(false);
    setAnnouncement('Resumed saved game.');
  };

  const handleDismissSaved = () => {
    clearSavedGame();
    setPendingResume(null);
  };

  const cycleTheme = () => {
    setTheme((prev) => (prev === 'system' ? 'light' : prev === 'light' ? 'dark' : 'system'));
  };

  const activeTotals = computePlayerTotals(
    game.scorecards[game.currentPlayerIndex] ?? game.scorecards[0]!,
    ruleset,
  );
  const totalRounds = ruleset.categories.length * ruleset.columns.length;

  return (
    <div className="app-shell">
      <a href="#main-table" className="skip-link">
        Skip to dice and scorecard
      </a>
      <header className="top-bar">
        <div className="brand">
          <h1 className="brand-title">Yacht</h1>
          <span className="brand-tag">{ruleset.name}</span>
          {seats.length > 1 && (
            <span className="brand-tag">
              {seats.length} seats · {game.fairness === 'shared' ? 'Shared Stream' : 'Independent'}
            </span>
          )}
        </div>

        <div className="top-actions">
          <button
            type="button"
            className="btn-primary btn-sm"
            data-testid="open-lobby-btn"
            onClick={() => setLobbyOpen(true)}
          >
            Players &amp; Setup ({seats.length})
          </button>
          <button
            type="button"
            className="btn-ghost btn-sm"
            data-testid="open-llm-settings-btn"
            onClick={() => setLlmModalOpen(true)}
          >
            LLM Settings{llmProfiles.length > 0 ? ` (${llmProfiles.length})` : ''}
          </button>
          <button
            type="button"
            className="btn-ghost btn-sm"
            data-testid="shortcuts-btn"
            onClick={() => setShortcutsOpen(true)}
          >
            Shortcuts (?)
          </button>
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

      {downgradeBanner && (
        <div className="inline-notice" role="status" data-testid="app-ev-downgrade-banner">
          <span>{downgradeBanner}</span>
          <button
            type="button"
            className="btn-ghost btn-sm"
            onClick={() => setDowngradeBanner(null)}
            aria-label="Dismiss notice"
          >
            ✕
          </button>
        </div>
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

      <main id="main-table" className="table-layout">
        <div className="active-banner" data-testid="active-turn-banner">
          <div className="turn-title-group">
            <span className="turn-title">
              {game.status === 'finished'
                ? seats.length === 1
                  ? `Game Complete — Final Score: ${activeTotals.grandTotal}`
                  : 'Game Complete'
                : `${activeSeat.name}'s Turn`}
            </span>
            {game.status === 'playing' && (
              <span className="turn-controller-pill">{controllerBadgeLabel(activeSeat)}</span>
            )}
          </div>
          <div className="turn-right-group">
            {hasAnyCpu && game.status === 'playing' && (
              <button
                type="button"
                className="btn-ghost btn-sm"
                data-testid="cpu-speed-toggle"
                onClick={() => setCpuSpeed((prev) => (prev === 'normal' ? 'fast' : 'normal'))}
              >
                CPU: {cpuSpeed === 'fast' ? 'Fast' : 'Normal'}
              </button>
            )}
            <span className="turn-progress">
              Round {Math.min(game.roundIndex + 1, totalRounds)} of {totalRounds}
            </span>
            {game.status === 'finished' && (
              <button
                type="button"
                className="btn-primary btn-sm"
                onClick={() => setGameOverDismissed(false)}
              >
                View Results
              </button>
            )}
          </div>
        </div>

        <DiceTray
          dice={game.dice}
          held={pendingCpuHold ?? game.held}
          diceCount={ruleset.diceCount}
          dieSides={ruleset.dieSides}
          rollsUsed={game.rollsUsed}
          rollsRemaining={rollsRemaining}
          totalRollsAvailable={totalRollsAvailable}
          bankedRolls={game.scorecards[game.currentPlayerIndex]?.bankedRolls ?? 0}
          bankUnusedRolls={ruleset.bankUnusedRolls}
          isHumanTurn={isHumanTurn}
          isGameFinished={game.status === 'finished'}
          isAiThinking={isAiActive}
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

        <TurnLog entries={turnLog} />
      </main>

      {toastMessage && (
        <div className="toast-banner" role="status" data-testid="fallback-toast">
          <span>{toastMessage}</span>
          <button
            type="button"
            className="btn-ghost btn-sm"
            onClick={() => setToastMessage(null)}
            aria-label="Dismiss notification"
          >
            ✕
          </button>
        </div>
      )}

      {lobbyOpen && (
        <LobbyModal
          open
          currentRuleset={ruleset}
          currentSeats={seats}
          currentSeed={game.seed}
          currentFairness={game.fairness}
          llmProfiles={llmProfiles.map((p) => ({ id: p.id, name: p.name }))}
          onClose={() => setLobbyOpen(false)}
          onOpenCustomRuleset={() => setCustomModalOpen(true)}
          onOpenLlmSettings={() => setLlmModalOpen(true)}
          onStartGame={({ ruleset: nextR, seats: nextS, seed: nextSeed, fairness: nextF }) => {
            setLobbyOpen(false);
            startFreshGame(nextR, nextSeed, nextS, nextF);
          }}
        />
      )}

      {llmModalOpen && (
        <LlmSettingsModal
          open
          profiles={llmProfiles}
          onClose={() => setLlmModalOpen(false)}
          onSaveProfiles={handleSaveLlmProfiles}
        />
      )}

      {shortcutsOpen && <ShortcutsModal open onClose={() => setShortcutsOpen(false)} />}

      {customModalOpen && (
        <CustomRulesetModal
          open
          currentRuleset={ruleset}
          onClose={() => setCustomModalOpen(false)}
          onApply={(customConfig) => {
            setCustomModalOpen(false);
            startFreshGame(customConfig, game.seed);
          }}
        />
      )}

      {game.status === 'finished' && !gameOverDismissed && (
        <GameOverModal
          open
          game={game}
          config={ruleset}
          seats={seats}
          onClose={() => setGameOverDismissed(true)}
          onRematchSameSeed={() => startFreshGame(ruleset, game.seed, seats, game.fairness)}
          onNewGameRandomSeed={() =>
            startFreshGame(ruleset, generateRandomSeed(), seats, game.fairness)
          }
          onOpenLobby={() => {
            setGameOverDismissed(true);
            setLobbyOpen(true);
          }}
        />
      )}

      <PwaUpdateToast />

      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>
    </div>
  );
}
