import { expect, test } from '@playwright/test';
import { PlaygroundPage } from './fixtures.ts';

// Mock models and scores come from app/server/models.ts and runEval.ts (MOCK_LLM=1).

test.describe('Playground UI', () => {
  let pg: PlaygroundPage;

  test.beforeEach(async ({ page }) => {
    pg = new PlaygroundPage(page);
    await pg.goto();
  });

  test('loads with models, criteria and an empty prompt', async () => {
    await expect(pg.prompt).toHaveValue('');
    await expect(pg.model).toHaveValue('mock/echo');
    await expect(pg.results).toContainText('Nothing you type here is saved.');
    // Busy models are flagged but can still be picked.
    await expect(pg.model.locator('option', { hasText: 'Mock Busy — busy, may fail' })).toBeEnabled();
    // "Overall quality" is pre-selected.
    await expect(pg.criteriaTrigger).toContainText('Overall quality');
  });

  test('Run is disabled until a prompt is entered', async () => {
    await expect(pg.runButton).toBeDisabled();
    await pg.prompt.fill('   ');
    await expect(pg.runButton).toBeDisabled();
    await pg.prompt.fill('Hello');
    await expect(pg.runButton).toBeEnabled();
  });

  test('runs a prompt and shows the output and a score per criterion', async () => {
    await pg.prompt.fill('Summarise: the app is fast but exports are slow.');
    await pg.setCriteria(['Summarization', 'Sentiment analysis', 'Overall quality']);
    await expect(pg.criteriaTrigger).toContainText('Summarization, Sentiment analysis, Overall quality');

    await pg.run();

    await expect(pg.output).toHaveText('Mock response to: Summarise: the app is fast but exports are slow.');
    await expect(pg.page.getByRole('listitem')).toHaveCount(3);

    const summ = pg.scoreCard('summarization');
    await expect(summ.getByRole('meter')).toHaveAttribute('aria-valuenow', '86');
    await expect(summ).toContainText('Pass');

    const quality = pg.scoreCard('quality');
    await expect(quality.getByRole('meter')).toHaveAttribute('aria-valuenow', '55');
    await expect(quality).toContainText('Fail');

    // The grader's reason is collapsed until opened.
    await expect(summ.getByText('Mock grader reason for summarization.')).toBeHidden();
    await summ.getByText('Why').click();
    await expect(summ.getByText('Mock grader reason for summarization.')).toBeVisible();

    await expect(pg.meta).toContainText('46 tokens');
    await expect(pg.meta).toContainText('Mock Echo');
  });

  test('Ctrl/Cmd+Enter runs the prompt', async ({ page }) => {
    await pg.prompt.fill('Keyboard shortcut');
    await pg.prompt.press('ControlOrMeta+Enter');
    await expect(pg.output).toContainText('Keyboard shortcut');
    await expect(page.getByTestId('score-quality')).toBeVisible();
  });

  test('criteria dropdown: multi-select, Escape closes, none selected blocks Run', async ({ page }) => {
    await pg.prompt.fill('Hello');
    await pg.criteriaTrigger.click();
    await expect(pg.criteriaTrigger).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByRole('group', { name: 'Scoring criteria' }).getByRole('checkbox')).toHaveCount(6);

    await pg.criterion('Overall quality').uncheck();
    await expect(page.getByText('Pick at least one criterion.')).toBeVisible();
    await expect(pg.runButton).toBeDisabled();

    await pg.criterion('Conciseness').check();
    await pg.criterion('Latency').check();
    await page.keyboard.press('Escape');
    await expect(pg.criteriaTrigger).toHaveAttribute('aria-expanded', 'false');
    await expect(pg.criteriaTrigger).toContainText('Conciseness, Latency');
    await expect(pg.runButton).toBeEnabled();
  });

  test('prompt over the length limit blocks Run', async ({ page }) => {
    await pg.prompt.fill('x'.repeat(8001));
    await expect(pg.runButton).toBeDisabled();
    await expect(page.getByText('8,001 / 8,000 characters')).toBeVisible();
  });

  test('shows a running state and Cancel returns to idle', async ({ page }) => {
    await pg.model.selectOption('mock/slow');
    await pg.prompt.fill('Take your time');
    await pg.run();

    await expect(page.getByRole('status')).toContainText('Running the model');
    await expect(pg.runButton).toHaveText('Running…');
    await expect(pg.runButton).toBeDisabled();

    await pg.cancelButton.click();
    await expect(pg.results).toContainText('Write a prompt, pick a model');
    await expect(pg.cancelButton).toBeHidden();
    // The cancelled run never lands later.
    await page.waitForTimeout(3500);
    await expect(pg.output).toBeHidden();
  });

  test('New playground clears everything', async ({ page }) => {
    await pg.prompt.fill('First session prompt');
    await pg.setCriteria(['Comprehension']);
    await pg.run();
    await expect(pg.output).toBeVisible();

    await pg.newPlaygroundButton.click();

    await expect(pg.prompt).toHaveValue('');
    await expect(pg.output).toBeHidden();
    await expect(pg.results).toContainText('Write a prompt, pick a model');
    await expect(pg.criteriaTrigger).toContainText('Overall quality');
    await expect(page.getByText('First session prompt')).toHaveCount(0);
  });

  test('New playground during a run discards that run', async ({ page }) => {
    await pg.model.selectOption('mock/slow');
    await pg.prompt.fill('Abandoned prompt');
    await pg.run();
    await expect(page.getByRole('status')).toBeVisible();

    await pg.newPlaygroundButton.click();
    await expect(pg.prompt).toHaveValue('');
    await page.waitForTimeout(3500);
    await expect(pg.output).toBeHidden();
    await expect(page.getByText('Abandoned prompt')).toHaveCount(0);
  });

  test('a busy model can be picked, warns, and shows a clear error when it fails', async ({ page }) => {
    await pg.model.selectOption('mock/busy');
    await expect(page.getByText('Rate-limited at the last check')).toBeVisible();

    await pg.prompt.fill('Hello');
    await pg.run();

    const alert = pg.results.getByRole('alert');
    await expect(alert).toContainText('Model busy');
    await expect(alert).toContainText('Try another model');
    await expect(pg.model).toHaveClass(/select-highlight/);

    // Switching to a working model recovers.
    await pg.model.selectOption('mock/echo');
    await pg.run();
    await expect(pg.output).toContainText('Hello');
  });

  test('a model that goes busy mid-session is flagged in the list', async ({ page }) => {
    // Simulate the model going busy between loading the page and running.
    await page.route('**/api/run', (route) =>
      route.fulfill({
        status: 503,
        json: { error: { code: 'MODEL_BUSY', message: 'This model is rate-limited right now. Try another model.' } },
      }),
    );
    await pg.prompt.fill('Hello');
    await pg.run();
    await expect(pg.results.getByRole('alert')).toContainText('Model busy');
    await expect(pg.model.locator('option', { hasText: 'Mock Echo — busy, may fail' })).toBeEnabled();
  });

  test('nothing is stored in the browser', async ({ page, context }) => {
    await pg.prompt.fill('Private prompt');
    await pg.run();
    await expect(pg.output).toBeVisible();

    const storage = await page.evaluate(() => ({
      local: localStorage.length,
      session: sessionStorage.length,
    }));
    expect(storage).toEqual({ local: 0, session: 0 });
    expect(await context.cookies()).toEqual([]);
    expect(page.url()).not.toContain('Private');

    await page.reload();
    await expect(pg.prompt).toHaveValue('');
    await expect(pg.output).toBeHidden();
  });
});
