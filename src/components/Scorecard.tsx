import {
  computePlayerTotals,
  type CategoryId,
  type ColumnMode,
  type GameState,
  type LegalScoreCell,
  type RulesetConfig,
} from '../engine';
import type { SeatConfig } from '../types/seats';

export interface FocusedCell {
  readonly categoryId: CategoryId;
  readonly columnIndex: number;
}

interface ScorecardProps {
  readonly game: GameState;
  readonly config: RulesetConfig;
  readonly seats: readonly SeatConfig[];
  readonly legalCells: readonly LegalScoreCell[];
  readonly isHumanTurn: boolean;
  readonly focusedCell: FocusedCell | null;
  readonly onFocusCell: (cell: FocusedCell | null) => void;
  readonly onScore: (categoryId: CategoryId, columnIndex: number) => void;
}

const COLUMN_LABELS: Readonly<Record<ColumnMode, string>> = {
  free: 'Free',
  down: 'Down ↓',
  up: 'Up ↑',
};

function controllerShortLabel(seat: SeatConfig): string {
  switch (seat.controller.type) {
    case 'human':
      return 'Human';
    case 'cpu-greedy':
      return 'Greedy';
    case 'cpu-ev':
      return 'EV';
    case 'cpu-llm':
      return 'LLM';
  }
}

export function Scorecard({
  game,
  config,
  seats,
  legalCells,
  isHumanTurn,
  focusedCell,
  onFocusCell,
  onScore,
}: ScorecardProps) {
  const upperCategories = config.categories.filter((c) => c.section === 'upper');
  const lowerCategories = config.categories.filter((c) => c.section === 'lower');
  const multiColumn = config.columns.length > 1;

  const legalMap = new Map<string, LegalScoreCell>();
  for (const cell of legalCells) {
    legalMap.set(`${cell.categoryId}:${cell.columnIndex}`, cell);
  }

  const totalsBySeat = game.scorecards.map((sc) => computePlayerTotals(sc, config));

  const renderCategoryRow = (catId: CategoryId) => {
    const cat = config.categories.find((c) => c.id === catId);
    if (!cat) return null;

    return (
      <tr key={cat.id}>
        <th scope="row" className="sticky-col category-cell" title={cat.description}>
          <span className="category-label">{cat.label}</span>
          <span className="category-desc">{cat.description}</span>
        </th>
        {seats.map((seat, seatIdx) => {
          const scorecard = game.scorecards[seatIdx];
          if (!scorecard) return null;
          const isActiveSeat = game.status === 'playing' && seatIdx === game.currentPlayerIndex;

          return config.columns.map((_colMode, colIdx) => {
            const recorded = scorecard.columns[colIdx]?.[cat.id] ?? null;
            const legal = isActiveSeat ? legalMap.get(`${cat.id}:${colIdx}`) : undefined;
            const isFocused =
              isActiveSeat &&
              focusedCell?.categoryId === cat.id &&
              focusedCell?.columnIndex === colIdx;

            if (recorded !== null) {
              return (
                <td
                  key={`${seat.id}-${colIdx}`}
                  className={`score-cell is-recorded${isActiveSeat ? ' is-active-seat' : ''}`}
                  data-testid={`cell-${seatIdx}-${colIdx}-${cat.id}`}
                >
                  <span className={recorded === 0 ? 'score-zero' : 'score-value'}>{recorded}</span>
                </td>
              );
            }

            if (isActiveSeat && legal && isHumanTurn) {
              return (
                <td
                  key={`${seat.id}-${colIdx}`}
                  className={`score-cell is-active-seat is-selectable${isFocused ? ' is-focused' : ''}`}
                >
                  <button
                    type="button"
                    className={`score-btn${legal.score === 0 ? ' is-zero-preview' : ''}${legal.isJoker ? ' is-joker' : ''}${isFocused ? ' is-kb-focused' : ''}`}
                    data-testid={`score-btn-${colIdx}-${cat.id}`}
                    data-cat={cat.id}
                    data-col={colIdx}
                    aria-label={`Score ${legal.score} points in ${cat.label}${multiColumn ? ` (${COLUMN_LABELS[config.columns[colIdx] ?? 'free']})` : ''}${legal.isJoker ? ', Joker active' : ''}${legal.triggersMultiYachtBonus ? `, plus ${config.multiYachtBonusPoints} bonus` : ''}`}
                    onFocus={() => onFocusCell({ categoryId: cat.id, columnIndex: colIdx })}
                    onClick={() => onScore(cat.id, colIdx)}
                  >
                    <span className="preview-pts">{legal.score}</span>
                    {legal.isJoker && (
                      <span className="joker-pill" aria-hidden="true">
                        ★
                      </span>
                    )}
                    {legal.triggersMultiYachtBonus && (
                      <span className="bonus-pill" aria-hidden="true">
                        +{config.multiYachtBonusPoints}
                      </span>
                    )}
                  </button>
                </td>
              );
            }

            return (
              <td
                key={`${seat.id}-${colIdx}`}
                className={`score-cell is-empty${isActiveSeat ? ' is-active-seat' : ''}`}
                data-testid={`cell-${seatIdx}-${colIdx}-${cat.id}`}
              >
                <span className="score-dash" aria-label="Unscored">
                  —
                </span>
              </td>
            );
          });
        })}
      </tr>
    );
  };

  return (
    <section className="scorecard-panel" aria-label="Scorecard">
      <div className="scorecard-scroll" tabIndex={0} aria-label="Scrollable scorecard table">
        <table className="scorecard-table">
          <thead>
            <tr>
              <th scope="col" className="sticky-col corner-cell" rowSpan={multiColumn ? 2 : 1}>
                Category
              </th>
              {seats.map((seat, seatIdx) => {
                const isActive = game.status === 'playing' && seatIdx === game.currentPlayerIndex;
                return (
                  <th
                    key={seat.id}
                    scope="colgroup"
                    colSpan={config.columns.length}
                    className={`seat-col-header${isActive ? ' is-active-seat' : ''}`}
                  >
                    <div className="seat-header-name">{seat.name}</div>
                    <div className="seat-header-meta">
                      <span className="controller-tag">{controllerShortLabel(seat)}</span>
                      {config.bankUnusedRolls && (
                        <span className="mini-bank">
                          +{game.scorecards[seatIdx]?.bankedRolls ?? 0}r
                        </span>
                      )}
                    </div>
                  </th>
                );
              })}
            </tr>
            {multiColumn && (
              <tr>
                {seats.map((seat, seatIdx) =>
                  config.columns.map((colMode, colIdx) => (
                    <th
                      key={`${seat.id}-col-${colIdx}`}
                      scope="col"
                      className={`subcol-header${game.status === 'playing' && seatIdx === game.currentPlayerIndex ? ' is-active-seat' : ''}`}
                    >
                      {COLUMN_LABELS[colMode]}
                    </th>
                  )),
                )}
              </tr>
            )}
          </thead>

          <tbody>
            {upperCategories.length > 0 && (
              <>
                <tr className="section-divider-row">
                  <th
                    scope="colgroup"
                    colSpan={1 + seats.length * config.columns.length}
                    className="sticky-col section-heading"
                  >
                    Upper Section
                  </th>
                </tr>
                {upperCategories.map((cat) => renderCategoryRow(cat.id))}
                <tr className="summary-row">
                  <th scope="row" className="sticky-col">
                    Upper Subtotal
                  </th>
                  {seats.map((seat, seatIdx) =>
                    config.columns.map((_colMode, colIdx) => {
                      const colTotals = totalsBySeat[seatIdx]?.columns[colIdx];
                      const upperSum = colTotals?.upperSum ?? 0;
                      const threshold = config.upperBonusThreshold;
                      const pct =
                        threshold !== null ? Math.min(100, Math.round((upperSum / threshold) * 100)) : 0;
                      return (
                        <td
                          key={`${seat.id}-usub-${colIdx}`}
                          className={`score-cell summary-cell${game.status === 'playing' && seatIdx === game.currentPlayerIndex ? ' is-active-seat' : ''}`}
                        >
                          <div className="upper-sub-wrap">
                            <span>
                              {upperSum}
                              {threshold !== null ? `/${threshold}` : ''}
                            </span>
                            {threshold !== null && (
                              <div className="bonus-bar" aria-hidden="true">
                                <div className="bonus-bar-fill" style={{ width: `${pct}%` }} />
                              </div>
                            )}
                          </div>
                        </td>
                      );
                    }),
                  )}
                </tr>
                {config.upperBonusThreshold !== null && (
                  <tr className="summary-row">
                    <th scope="row" className="sticky-col">
                      Upper Bonus (+{config.upperBonusPoints} at {config.upperBonusThreshold}+)
                    </th>
                    {seats.map((seat, seatIdx) =>
                      config.columns.map((_colMode, colIdx) => {
                        const bonus = totalsBySeat[seatIdx]?.columns[colIdx]?.upperBonus ?? 0;
                        return (
                          <td
                            key={`${seat.id}-ubonus-${colIdx}`}
                            className={`score-cell summary-cell${bonus > 0 ? ' is-bonus-earned' : ''}${game.status === 'playing' && seatIdx === game.currentPlayerIndex ? ' is-active-seat' : ''}`}
                          >
                            {bonus > 0 ? `+${bonus}` : '0'}
                          </td>
                        );
                      }),
                    )}
                  </tr>
                )}
              </>
            )}

            {lowerCategories.length > 0 && (
              <>
                <tr className="section-divider-row">
                  <th
                    scope="colgroup"
                    colSpan={1 + seats.length * config.columns.length}
                    className="sticky-col section-heading"
                  >
                    Lower Section
                  </th>
                </tr>
                {lowerCategories.map((cat) => renderCategoryRow(cat.id))}
              </>
            )}

            {config.allowMultiYachtBonus && (
              <tr className="summary-row">
                <th scope="row" className="sticky-col">
                  Extra 5-of-a-Kind Bonus (+{config.multiYachtBonusPoints})
                </th>
                {seats.map((seat, seatIdx) =>
                  config.columns.map((_colMode, colIdx) => {
                    const totalBonus =
                      totalsBySeat[seatIdx]?.columns[colIdx]?.multiYachtBonusTotal ?? 0;
                    return (
                      <td
                        key={`${seat.id}-myb-${colIdx}`}
                        className={`score-cell summary-cell${totalBonus > 0 ? ' is-bonus-earned' : ''}${game.status === 'playing' && seatIdx === game.currentPlayerIndex ? ' is-active-seat' : ''}`}
                      >
                        {totalBonus > 0 ? `+${totalBonus}` : '0'}
                      </td>
                    );
                  }),
                )}
              </tr>
            )}
          </tbody>

          <tfoot>
            {multiColumn && (
              <tr className="summary-row">
                <th scope="row" className="sticky-col">
                  Column Total
                </th>
                {seats.map((seat, seatIdx) =>
                  config.columns.map((_colMode, colIdx) => (
                    <td
                      key={`${seat.id}-coltot-${colIdx}`}
                      className="score-cell summary-cell"
                    >
                      {totalsBySeat[seatIdx]?.columns[colIdx]?.total ?? 0}
                    </td>
                  )),
                )}
              </tr>
            )}
            <tr className="grand-total-row">
              <th scope="row" className="sticky-col">
                Grand Total
              </th>
              {seats.map((seat, seatIdx) => (
                <td
                  key={`${seat.id}-grand`}
                  colSpan={config.columns.length}
                  className={`score-cell grand-total-cell${game.status === 'playing' && seatIdx === game.currentPlayerIndex ? ' is-active-seat' : ''}`}
                  data-testid={`grand-total-${seatIdx}`}
                >
                  {totalsBySeat[seatIdx]?.grandTotal ?? 0}
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}
