import { useEffect, useRef } from 'react';
import { computePlayerTotals, type GameState, type RulesetConfig } from '../engine';
import type { SeatConfig } from '../types/seats';

interface GameOverModalProps {
  readonly open: boolean;
  readonly game: GameState;
  readonly config: RulesetConfig;
  readonly seats: readonly SeatConfig[];
  readonly onClose: () => void;
  readonly onRematchSameSeed: () => void;
  readonly onNewGameRandomSeed: () => void;
  readonly onOpenLobby: () => void;
}

export function GameOverModal({
  open,
  game,
  config,
  seats,
  onClose,
  onRematchSameSeed,
  onNewGameRandomSeed,
  onOpenLobby,
}: GameOverModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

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

  const standings = seats
    .map((seat, index) => {
      const totals = computePlayerTotals(game.scorecards[index]!, config);
      const upperBonus = totals.columns.reduce((acc, c) => acc + c.upperBonus, 0);
      const multiYachtBonus = totals.columns.reduce((acc, c) => acc + c.multiYachtBonusTotal, 0);
      return {
        seat,
        index,
        grandTotal: totals.grandTotal,
        upperBonus,
        multiYachtBonus,
      };
    })
    .sort((a, b) => b.grandTotal - a.grandTotal);

  const topScore = standings[0]?.grandTotal ?? 0;
  const winners = standings.filter((s) => s.grandTotal === topScore);
  const headline =
    seats.length === 1
      ? `Final Score: ${topScore}`
      : winners.length === 1
        ? `${winners[0]?.seat.name} Wins!`
        : `Tie Game (${winners.map((w) => w.seat.name).join(' & ')})`;

  return (
    <dialog
      ref={dialogRef}
      className="modal-dialog"
      aria-labelledby="game-over-title"
      data-testid="game-over-modal"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="modal-body">
        <div className="modal-header">
          <h2 id="game-over-title">{headline}</h2>
          <button type="button" className="btn-ghost btn-sm" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        <p className="modal-note">
          {config.name} · Seed <code>{game.seed}</code> ·{' '}
          {game.fairness === 'shared' ? 'Shared Dice Stream' : 'Independent Streams'}
        </p>

        <table className="standings-table">
          <thead>
            <tr>
              <th scope="col">Rank</th>
              <th scope="col">Player</th>
              <th scope="col">Bonuses</th>
              <th scope="col">Total</th>
            </tr>
          </thead>
          <tbody>
            {standings.map((row, idx) => (
              <tr key={row.seat.id} className={row.grandTotal === topScore ? 'is-winner-row' : ''}>
                <td>#{idx + 1}</td>
                <td>{row.seat.name}</td>
                <td>+{row.upperBonus + row.multiYachtBonus}</td>
                <td className="standings-total">{row.grandTotal}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="modal-footer">
          <button type="button" className="btn-ghost" onClick={onOpenLobby}>
            Lobby
          </button>
          <button
            type="button"
            className="btn-secondary"
            data-testid="rematch-same-seed-btn"
            onClick={onRematchSameSeed}
          >
            Rematch (Same Seed)
          </button>
          <button
            type="button"
            className="btn-primary"
            data-testid="play-again-new-seed-btn"
            onClick={onNewGameRandomSeed}
          >
            New Game
          </button>
        </div>
      </div>
    </dialog>
  );
}
