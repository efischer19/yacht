// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('App keyboard controls & UI integration', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState(null, '', '/?seed=jsdom-kb-test&rules=classic13');
    container = document.createElement('div');
    document.body.appendChild(container);
    // jsdom does not implement HTMLDialogElement.showModal natively
    HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    });
    HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
      this.removeAttribute('open');
    });
  });

  afterEach(() => {
    container.remove();
    vi.restoreAllMocks();
  });

  it('rolls with Space, holds dice with 1-5, scores with ArrowDown + Enter, and toggles Shortcuts modal', () => {
    const root = createRoot(container);
    act(() => {
      root.render(<App />);
    });

    // Roll via Space
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true }));
    });
    expect(container.querySelector('[data-testid="roll-counter"]')?.textContent).toContain(
      'Roll 1 of 3',
    );

    // Hold die 1 via key '1'
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '1', bubbles: true }));
    });
    expect(container.querySelector('[data-testid="die-0"]')?.getAttribute('aria-pressed')).toBe(
      'true',
    );

    // Navigate scorecard with ArrowDown and commit with Enter
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    });
    const activeBtn = document.activeElement as HTMLButtonElement | null;
    expect(activeBtn?.dataset['cat']).toBe('ones');
    act(() => {
      activeBtn?.click();
    });
    expect(container.querySelector('[data-testid="active-turn-banner"]')?.textContent).toContain(
      'Round 2 of 13',
    );

    // Open Shortcuts modal with '?'
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '?', bubbles: true }));
    });
    expect(container.querySelector('[data-testid="shortcuts-modal"]')).not.toBeNull();

    // Shortcuts button visible text matches accessible name (no WCAG 2.5.3 mismatch)
    const shortcutsBtn = container.querySelector('[data-testid="shortcuts-btn"]');
    expect(shortcutsBtn?.textContent).toBe('Shortcuts (?)');
    expect(shortcutsBtn?.getAttribute('aria-label')).toBeNull();

    act(() => {
      root.unmount();
    });
  });

  it('completes automated Greedy CPU turns including rerolls without stalling', async () => {
    vi.useFakeTimers();
    const root = createRoot(container);
    act(() => {
      root.render(<App />);
    });

    // Open lobby, add Greedy CPU seat, start game
    act(() => {
      (container.querySelector('[data-testid="open-lobby-btn"]') as HTMLButtonElement).click();
    });
    act(() => {
      (container.querySelector('[data-testid="add-seat-btn"]') as HTMLButtonElement).click();
    });
    const controllerSelect = container.querySelector(
      '[data-testid="seat-controller-1"]',
    ) as HTMLSelectElement;
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(
        HTMLSelectElement.prototype,
        'value',
      )?.set;
      setter?.call(controllerSelect, 'cpu-greedy');
      controllerSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });
    act(() => {
      (
        container.querySelector('[data-testid="start-lobby-game-btn"]') as HTMLButtonElement
      ).click();
    });

    // Human plays Round 1
    act(() => {
      (container.querySelector('[data-testid="roll-button"]') as HTMLButtonElement).click();
    });
    act(() => {
      (container.querySelector('button[data-cat][data-col]') as HTMLButtonElement).click();
    });
    expect(container.querySelector('[data-testid="active-turn-banner"]')?.textContent).toContain(
      "Player 2's Turn",
    );

    // Advance timers through CPU roll, reroll hold beats, and final score
    for (let i = 0; i < 12; i++) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(500);
      });
    }

    // Turn returned to Player 1 in Round 2!
    expect(container.querySelector('[data-testid="active-turn-banner"]')?.textContent).toContain(
      "Player 1's Turn",
    );
    expect(container.querySelector('[data-testid="active-turn-banner"]')?.textContent).toContain(
      'Round 2 of 13',
    );

    vi.useRealTimers();
    act(() => {
      root.unmount();
    });
  });
});
