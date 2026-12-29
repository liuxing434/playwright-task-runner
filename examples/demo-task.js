const pageUrl = new URL('./mock-page.html', import.meta.url);

export default {
  name: 'local-page-demo',
  async run({ page, log, signal }) {
    if (signal?.aborted) {
      throw signal.reason ?? new Error('Task was aborted');
    }
    await page.goto(pageUrl.href);
    await page.getByRole('button', { name: 'Update text' }).click();
    const result = await page.locator('#result').textContent();
    log('info', 'Updated the local demo page', { result });
  },
};
