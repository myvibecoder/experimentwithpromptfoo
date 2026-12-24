import { expect, type Locator, type Page } from '@playwright/test';

/** Page object for the playground, so specs read as user steps. */
export class PlaygroundPage {
  readonly prompt: Locator;
  readonly model: Locator;
  readonly criteriaTrigger: Locator;
  readonly runButton: Locator;
  readonly cancelButton: Locator;
  readonly newPlaygroundButton: Locator;
  readonly output: Locator;
  readonly meta: Locator;
  readonly results: Locator;

  constructor(readonly page: Page) {
    this.prompt = page.getByRole('textbox', { name: 'Prompt' });
    this.model = page.getByRole('combobox', { name: 'Model' });
    this.criteriaTrigger = page.getByRole('button', { name: 'Scoring criteria' });
    this.runButton = page.getByRole('button', { name: /Run evaluation|Running/ });
    this.cancelButton = page.getByRole('button', { name: 'Cancel' });
    this.newPlaygroundButton = page.getByRole('button', { name: '+ New playground' });
    this.output = page.getByTestId('model-output');
    this.meta = page.getByTestId('run-meta');
    this.results = page.getByRole('region', { name: 'Results' });
  }

  async goto() {
    await this.page.goto('/');
    // Wait until models have loaded and one is selected.
    await expect(this.model).not.toHaveValue('');
  }

  criterion(label: string): Locator {
    return this.page.getByRole('group', { name: 'Scoring criteria' }).getByRole('checkbox', { name: new RegExp(`^${label}`) });
  }

  /** Make exactly these criteria selected. */
  async setCriteria(labels: string[]) {
    await this.criteriaTrigger.click();
    const boxes = this.page.getByRole('group', { name: 'Scoring criteria' }).getByRole('checkbox');
    for (const box of await boxes.all()) await box.uncheck();
    for (const label of labels) await this.criterion(label).check();
    await this.page.keyboard.press('Escape');
  }

  scoreCard(criterionId: string): Locator {
    return this.page.getByTestId(`score-${criterionId}`);
  }

  async run() {
    await this.runButton.click();
  }
}
