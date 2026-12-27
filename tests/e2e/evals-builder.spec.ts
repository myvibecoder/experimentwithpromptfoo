import { readFile } from 'node:fs/promises';
import { expect, test, type Locator, type Page } from '@playwright/test';
import ExcelJS from 'exceljs';

// End-to-end tests for the Evals Builder tab.

class BuilderPage {
  readonly generate: Locator;
  readonly total: Locator;
  readonly status: Locator;
  readonly preview: Locator;

  constructor(readonly page: Page) {
    this.generate = page.getByRole('button', { name: /Generate Evals|Generating/ });
    this.total = page.getByTestId('eval-total');
    this.status = page.getByTestId('generate-status');
    this.preview = page.getByTestId('eval-preview');
  }

  async goto() {
    await this.page.goto('/evals-builder');
    await expect(this.useCase('Underwriting')).toBeVisible();
  }
  domain(label: string) {
    return this.page.getByRole('radio', { name: new RegExp(`^${label}`) });
  }
  useCase(label: string) {
    return this.page.getByRole('checkbox', { name: new RegExp(`^${label} \\d+ evals`) });
  }
  risk(label: string) {
    return this.page.getByRole('group', { name: 'Risk levels' }).getByRole('checkbox', { name: label });
  }
  adversarial() {
    return this.page.getByRole('checkbox', { name: /Include adversarial/ });
  }
  async totalCount() {
    await expect(this.preview).not.toHaveAttribute('aria-busy', 'true');
    return Number(await this.total.textContent());
  }
}

let b: BuilderPage;
test.beforeEach(async ({ page }) => {
  b = new BuilderPage(page);
  await b.goto();
});

test.describe('Evals Builder', () => {
  test('is reachable from the header tabs and by URL', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: 'Evals Builder' }).click();
    await expect(page).toHaveURL(/\/evals-builder$/);
    await expect(page.getByRole('link', { name: 'Evals Builder' })).toHaveAttribute('aria-current', 'page');
    await expect(page).toHaveTitle('Evals Builder · promptfoo Studio');

    await page.goBack();
    await expect(page.getByRole('textbox', { name: 'Prompt' })).toBeVisible();
    await page.goForward();
    await expect(b.useCase('Claims')).toBeVisible();
  });

  test('Insurance is selected; other domains are coming soon', async () => {
    await expect(b.domain('Insurance')).toBeChecked();
    for (const d of ['Banking', 'Retail', 'Consumer Goods']) {
      await expect(b.domain(d)).toBeDisabled();
    }
    await expect(b.page.getByText('Coming soon')).toHaveCount(3);
  });

  test('Finance is a business function with its own use cases and data source evals', async ({ page }) => {
    await expect(page.getByRole('group', { name: 'Business functions (any industry)' }).getByRole('radio')).toHaveCount(1);
    await page.getByText('Finance, Accounting & Reporting', { exact: true }).click();
    await expect(b.domain('Finance, Accounting & Reporting')).toBeChecked();
    await expect(b.useCase('Underwriting')).toHaveCount(0);
    await b.useCase('Accounts payable').check();
    const modelOnly = await b.totalCount();
    await expect(page.getByTestId('data-source-counts')).toHaveCount(0);

    await page.getByRole('checkbox', { name: /^MCP tools/ }).check();
    await expect.poll(() => b.totalCount()).toBeGreaterThan(modelOnly);
    await expect(page.getByTestId('data-source-counts')).toContainText('MCP tools');
    await expect(page.getByTestId('kit-summary')).toContainText('read your app’s trace');
  });

    test('Generate is disabled until a use case is picked', async ({ page }) => {
    await expect(b.generate).toBeDisabled();
    await expect(b.status).toHaveText('Pick at least one use case to generate evals.');
    await expect(page.getByText('Your eval set will appear here')).toBeVisible();

    await b.useCase('Claims').check();
    await expect(b.generate).toBeEnabled();
    await expect(b.total).toBeVisible();
  });

  test('preview updates with use cases, risk levels and the adversarial option', async ({ page }) => {
    await b.useCase('Claims').check();
    const claimsOnly = await b.totalCount();
    expect(claimsOnly).toBeGreaterThan(30);

    await b.useCase('Underwriting').check();
    await expect.poll(() => b.totalCount()).toBeGreaterThan(claimsOnly);
    const both = await b.totalCount();
    await expect(b.preview.getByRole('listitem').filter({ hasText: 'Underwriting' })).toBeVisible();

    await b.adversarial().uncheck();
    await expect.poll(() => b.totalCount()).toBeLessThan(both);

    for (const r of ['High', 'Medium', 'Low']) await b.risk(r).uncheck();
    await expect(b.preview.getByRole('listitem').filter({ hasText: /^Critical/ })).toContainText(String(await b.totalCount()));

    await b.risk('Critical').uncheck();
    await expect(page.getByText('Pick at least one risk level.')).toBeVisible();
    await expect(b.generate).toBeDisabled();
  });

  test('Select all picks every use case and toggles to Clear all', async ({ page }) => {
    await page.getByRole('button', { name: 'Select all' }).click();
    for (const u of ['Underwriting', 'Claims', 'New policy issuance', 'Policy servicing', 'Fraud detection'])
      await expect(b.useCase(u)).toBeChecked();
    await expect(b.preview).toContainText('evals-insurance-5-use-cases-');

    await page.getByRole('button', { name: 'Clear all' }).click();
    await expect(b.useCase('Claims')).not.toBeChecked();
    await expect(b.generate).toBeDisabled();
  });

  test('Generate Evals downloads a workbook matching the preview', async ({ page }) => {
    await b.useCase('Underwriting').check();
    await b.useCase('Claims').check();
    await b.useCase('New policy issuance').check();
    const total = await b.totalCount();

    const [download] = await Promise.all([page.waitForEvent('download'), b.generate.click()]);
    expect(download.suggestedFilename()).toMatch(/^evals-insurance-underwriting-claims-policy-issuance-\d{4}-\d{2}-\d{2}\.xlsx$/);
    await expect(b.status).toContainText(`Downloaded ${download.suggestedFilename()} (${total} evals).`);

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await readFile(await download.path())) as unknown as ArrayBuffer);
    const evals = wb.getWorksheet('Eval Cases')!;
    expect(evals.rowCount).toBe(total + 1);
    const appliesTo = new Set<string>();
    evals.eachRow((row, n) => n > 1 && String(row.getCell(3).value).split(', ').forEach((v) => appliesTo.add(v)));
    expect([...appliesTo].sort()).toEqual(['Claims', 'New policy issuance', 'Underwriting']);
  });

  test('shows a clear error if generation fails', async ({ page }) => {
    await page.route('**/api/evals/generate', (route) =>
      route.fulfill({ status: 500, json: { error: { code: 'INTERNAL', message: 'Could not build the workbook. Please try again.' } } }),
    );
    await b.useCase('Claims').check();
    await b.generate.click();
    await expect(b.status).toContainText('Could not build the workbook. Please try again.');
    await expect(b.generate).toBeEnabled();
  });

  test('changing a selection clears the last download message', async () => {
    await b.useCase('Claims').check();
    await Promise.all([b.page.waitForEvent('download'), b.generate.click()]);
    await expect(b.status).toContainText('Downloaded');
    await b.useCase('Underwriting').check();
    await expect(b.status).not.toContainText('Downloaded');
  });

  test('New eval set resets the form and stores nothing', async ({ page }) => {
    await b.useCase('Claims').check();
    await b.adversarial().uncheck();
    await expect(b.total).toBeVisible();

    await page.getByRole('button', { name: '+ New eval set' }).click();
    await expect(b.useCase('Claims')).not.toBeChecked();
    await expect(b.adversarial()).toBeChecked();
    await expect(page.getByText('Your eval set will appear here')).toBeVisible();

    const stored = await page.evaluate(() => [localStorage.length, sessionStorage.length]);
    expect(stored).toEqual([0, 0]);
  });
});
