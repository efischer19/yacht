import { expect, test } from '@playwright/test';

test.describe('Offline PWA support', () => {
  test('installs service worker, reloads ?seed=&rules= offline, and plays a turn', async ({
    page,
    context,
  }) => {
    await page.goto('/?seed=offline-nordic&rules=nordic');
    await expect(page.getByTestId('seed-display')).toContainText('offline-nordic');

    // Wait for Workbox service worker to activate and control the page
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });

    // Reload once online so SW is actively controlling this client, then go offline
    await page.reload();
    const isControlled = await page.evaluate(() => Boolean(navigator.serviceWorker.controller));
    expect(isControlled).toBe(true);

    await context.setOffline(true);
    await page.reload();

    // App shell, query-param seed, and Nordic ruleset render cleanly offline
    await expect(page.getByTestId('seed-display')).toContainText('offline-nordic');
    await expect(page.getByTestId('preset-select')).toHaveValue('nordic');

    // Play a turn completely offline
    await page.getByTestId('roll-button').click();
    await expect(page.getByTestId('roll-counter')).toContainText('Roll 1 of 3');
    await page.locator('button[data-cat][data-col]').first().click();
    await expect(page.getByTestId('active-turn-banner')).toContainText('Round 2 of 15');

    await context.setOffline(false);
  });
});
