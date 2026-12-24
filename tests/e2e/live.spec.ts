import { expect, test } from '@playwright/test';
import { PlaygroundPage } from './fixtures.ts';

// Smoke test against real free OpenRouter models. Run with: LIVE=1 npm run test:e2e
// Free models are often rate-limited, so this picks whichever model is available.

test('live: runs a real model and grades the answer', async ({ page }) => {
  const pg = new PlaygroundPage(page);
  await pg.goto();

  await pg.prompt.fill(
    'Summarise this review in one sentence and give its sentiment: ' +
      '"Setup took two minutes and the reports are great, but the mobile app keeps logging me out."',
  );
  await pg.setCriteria(['Summarization', 'Sentiment analysis', 'Conciseness']);
  await pg.run();

  await expect(pg.output).toBeVisible({ timeout: 110_000 });
  await expect(pg.output).not.toBeEmpty();
  for (const id of ['summarization', 'sentiment', 'conciseness']) {
    await expect(pg.scoreCard(id).getByRole('meter')).toBeVisible();
  }
});
