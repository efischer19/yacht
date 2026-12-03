import type { TurnLogEntry } from '../types/seats';

interface TurnLogProps {
  readonly entries: readonly TurnLogEntry[];
}

export function TurnLog({ entries }: TurnLogProps) {
  if (entries.length === 0) return null;

  const latestCommentary = entries.find((e) => e.commentary && e.commentary.length > 0);

  return (
    <section className="turn-log-panel" aria-label="Turn log and commentary">
      {latestCommentary && (
        <div className="commentary-bubble" data-testid="commentary-bubble">
          <span className="commentary-speaker">{latestCommentary.seatName}:</span>{' '}
          <q>{latestCommentary.commentary}</q>
        </div>
      )}

      <details className="turn-log-details" open={entries.length <= 6}>
        <summary className="turn-log-summary">Recent Turns ({entries.length})</summary>
        <ol className="turn-log-list">
          {entries.slice(0, 20).map((entry) => (
            <li key={entry.id} className={`turn-log-item is-${entry.kind}`}>
              <strong>{entry.seatName}</strong> — {entry.message}
              {entry.commentary && <span className="turn-log-quote"> “{entry.commentary}”</span>}
            </li>
          ))}
        </ol>
      </details>
    </section>
  );
}
