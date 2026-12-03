import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.describe('Yacht PWA E2E & Accessibility', () => {
  test('supports deterministic URL seed, keyboard controls, and Resume Game on reload', async ({
    page,
  }) => {
    await page.goto('/?seed=e2e-fixed-seed&rules=classic13');
    await expect(page.getByTestId('seed-display')).toContainText('e2e-fixed-seed');

    // Keyboard: Space rolls dice
    await page.keyboard.press('Space');
    await expect(page.getByTestId('roll-counter')).toContainText('Roll 1 of 3');

    const die0LabelFirst = await page.getByTestId('die-0').getAttribute('aria-label');

    // Keyboard: 1 holds die 1
    await page.keyboard.press('1');
    await expect(page.getByTestId('die-0')).toHaveAttribute('aria-pressed', 'true');

    // Keyboard: ArrowDown focuses first legal scorecard button, Enter commits it
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('active-turn-banner')).toContainText('Round 2 of 13');

    // Reload -> Resume Game prompt appears and restores Round 2
    await page.reload();
    await expect(page.getByTestId('resume-game-btn')).toBeVisible();
    await page.getByTestId('resume-game-btn').click();
    await expect(page.getByTestId('active-turn-banner')).toContainText('Round 2 of 13');

    // Open fresh with same seed -> Start Fresh -> first roll matches exact deterministic value
    await page.goto('/?seed=e2e-fixed-seed&rules=classic13');
    await page.getByTestId('discard-saved-btn').click();
    await page.getByTestId('roll-button').click();
    const die0LabelAgain = await page.getByTestId('die-0').getAttribute('aria-label');
    expect(die0LabelAgain).toBe(die0LabelFirst);

    // Shortcuts help modal via '?'
    await page.keyboard.press('Shift+?');
    await expect(page.getByTestId('shortcuts-modal')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('shortcuts-modal')).not.toBeVisible();
  });

  test('completes a 4-seat mixed Classic 13 game (2 Humans + Greedy CPU + EV CPU)', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await page.goto('/?seed=mixed-4-seat&rules=classic13');
    await page.getByTestId('open-lobby-btn').click();

    // Add 3 more seats (total 4)
    await page.getByTestId('add-seat-btn').click();
    await page.getByTestId('add-seat-btn').click();
    await page.getByTestId('add-seat-btn').click();

    await page.getByTestId('seat-name-0').fill('Alice');
    await page.getByTestId('seat-name-1').fill('Bob');
    await page.getByTestId('seat-name-2').fill('GreedyBot');
    await page.getByTestId('seat-controller-2').selectOption('cpu-greedy');
    await page.getByTestId('seat-name-3').fill('EvBot');
    await page.getByTestId('seat-controller-3').selectOption('cpu-ev');

    await page.getByTestId('start-lobby-game-btn').click();

    // Switch CPU speed to Fast so the full 13-round 4-seat game completes quickly
    await page.getByTestId('cpu-speed-toggle').click();
    await expect(page.getByTestId('cpu-speed-toggle')).toContainText('Fast');

    // Play all 13 rounds for Alice & Bob while GreedyBot & EvBot play automatically via Web Worker
    for (let round = 1; round <= 13; round++) {
      // Alice's turn
      await expect(page.getByTestId('active-turn-banner')).toContainText("Alice's Turn", {
        timeout: 15_000,
      });
      await page.getByTestId('roll-button').click();
      await page.locator('button[data-cat][data-col]').first().click();

      // Bob's turn
      await expect(page.getByTestId('active-turn-banner')).toContainText("Bob's Turn", {
        timeout: 15_000,
      });
      await page.getByTestId('roll-button').click();
      await page.locator('button[data-cat][data-col]').first().click();
    }

    // Wait for GreedyBot & EvBot to finish round 13 -> Game Over modal appears
    await expect(page.getByTestId('game-over-modal')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId('game-over-modal')).toContainText('Alice');
    await expect(page.getByTestId('game-over-modal')).toContainText('EvBot');
  });

  test('disables EV CPU and downgrades existing EV seats when switching to Maxi (3-seat game)', async ({
    page,
  }) => {
    await page.goto('/?seed=maxi-check&rules=classic13');
    await page.getByTestId('open-lobby-btn').click();
    await page.getByTestId('add-seat-btn').click();
    await page.getByTestId('add-seat-btn').click();

    // Seat 3 starts as EV on Classic 13
    await page.getByTestId('seat-controller-2').selectOption('cpu-ev');
    await expect(page.getByTestId('seat-controller-2')).toHaveValue('cpu-ev');

    // Switch to Maxi -> EV auto-downgrades to cpu-greedy with inline notice & disabled EV option
    await page.getByTestId('lobby-ruleset-select').selectOption('maxi');
    await expect(page.getByTestId('ev-downgrade-note')).toBeVisible();
    await expect(page.getByTestId('seat-controller-2')).toHaveValue('cpu-greedy');
    const evOption = page.getByTestId('seat-controller-2').locator('option[value="cpu-ev"]');
    await expect(evOption).toBeDisabled();

    // Start 3-seat Maxi game and verify 6 dice + banked rolls badge
    await page.getByTestId('start-lobby-game-btn').click();
    await expect(page.getByTestId('die-5')).toBeVisible();
    await expect(page.getByTestId('banked-rolls-badge')).toBeVisible();
  });

  test('builds and plays a custom 4d8 ruleset', async ({ page }) => {
    await page.goto('/?seed=custom-d8&rules=classic13');
    await page.getByTestId('customize-rules-btn').click();
    await page.getByTestId('custom-dice-count').fill('4');
    await page.getByTestId('custom-die-sides').selectOption('8');
    await page.getByTestId('apply-custom-ruleset-btn').click();

    await expect(page.getByTestId('die-3')).toBeVisible();
    await expect(page.getByTestId('die-4')).toHaveCount(0);
    await page.getByTestId('roll-button').click();
    await expect(page.getByTestId('roll-counter')).toContainText('Roll 1 of 3');
  });

  test('passes axe-core accessibility audit with zero violations', async ({ page }) => {
    await page.goto('/?seed=a11y-audit&rules=classic13');
    await page.getByTestId('roll-button').click();

    const mainScan = await new AxeBuilder({ page }).analyze();
    expect(mainScan.violations).toEqual([]);

    // Audit Lobby modal
    await page.getByTestId('open-lobby-btn').click();
    const lobbyScan = await new AxeBuilder({ page }).analyze();
    expect(lobbyScan.violations).toEqual([]);
    await page.keyboard.press('Escape');

    // Audit LLM Settings modal
    await page.getByTestId('open-llm-settings-btn').click();
    const llmScan = await new AxeBuilder({ page }).analyze();
    expect(llmScan.violations).toEqual([]);
  });
});
