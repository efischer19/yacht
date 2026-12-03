import { DieSvg } from './DieSvg';

interface DiceTrayProps {
  readonly dice: readonly number[];
  readonly held: readonly boolean[];
  readonly diceCount: number;
  readonly dieSides: number;
  readonly rollsUsed: number;
  readonly rollsRemaining: number;
  readonly totalRollsAvailable: number;
  readonly bankedRolls: number;
  readonly bankUnusedRolls: boolean;
  readonly isHumanTurn: boolean;
  readonly isGameFinished: boolean;
  readonly isAiThinking: boolean;
  readonly rollSequence: number;
  readonly onToggleHold: (index: number) => void;
  readonly onRoll: () => void;
}

export function DiceTray({
  dice,
  held,
  diceCount,
  dieSides,
  rollsUsed,
  rollsRemaining,
  totalRollsAvailable,
  bankedRolls,
  bankUnusedRolls,
  isHumanTurn,
  isGameFinished,
  isAiThinking,
  rollSequence,
  onToggleHold,
  onRoll,
}: DiceTrayProps) {
  const canHold = isHumanTurn && !isGameFinished && rollsUsed > 0 && rollsRemaining > 0;
  const canRoll = isHumanTurn && !isGameFinished && rollsRemaining > 0 && !isAiThinking;

  return (
    <section className="dice-tray" aria-label="Dice tray">
      <div className="dice-tray-meta">
        <span className="roll-counter" data-testid="roll-counter">
          {rollsUsed === 0
            ? `Ready to roll (${totalRollsAvailable} ${totalRollsAvailable === 1 ? 'roll' : 'rolls'})`
            : `Roll ${rollsUsed} of ${totalRollsAvailable} · ${rollsRemaining} left`}
        </span>
        {bankUnusedRolls && (
          <span className="banked-badge" data-testid="banked-rolls-badge">
            Banked rolls: {bankedRolls}
          </span>
        )}
      </div>

      <div className="dice-row" role="group" aria-label="Current dice">
        {Array.from({ length: diceCount }, (_, idx) => {
          const val = dice[idx] ?? null;
          const isHeld = held[idx] === true;
          const animateRoll = rollSequence > 0 && !isHeld && val !== null;
          return (
            <button
              key={`${idx}-${animateRoll ? rollSequence : 'held'}`}
              type="button"
              className={`die-btn${isHeld ? ' is-held' : ''}${animateRoll ? ' is-rolling' : ''}`}
              disabled={!canHold}
              aria-pressed={isHeld}
              aria-label={
                val === null
                  ? `Die ${idx + 1}, not rolled yet`
                  : `Die ${idx + 1} showing ${val}${isHeld ? ', held' : ', not held'}`
              }
              data-testid={`die-${idx}`}
              onClick={() => onToggleHold(idx)}
            >
              <span className="die-key-hint" aria-hidden="true">
                {idx + 1}
              </span>
              <DieSvg value={val} sides={dieSides} held={isHeld} />
              <span className="die-hold-tag" aria-hidden="true">
                {isHeld ? 'HELD' : '\u00A0'}
              </span>
            </button>
          );
        })}
      </div>

      <div className="dice-actions">
        <button
          type="button"
          className="btn-primary roll-btn"
          disabled={!canRoll}
          data-testid="roll-button"
          onClick={onRoll}
        >
          {isAiThinking
            ? 'CPU thinking…'
            : rollsUsed === 0
              ? 'Roll Dice'
              : rollsRemaining > 0
                ? 'Reroll Unheld'
                : 'Choose a Category'}
        </button>
        {isHumanTurn && !isGameFinished && (
          <span className="tray-hint">
            Keys <kbd>1</kbd>–<kbd>{diceCount}</kbd> hold · <kbd>Space</kbd> roll
          </span>
        )}
      </div>
    </section>
  );
}
