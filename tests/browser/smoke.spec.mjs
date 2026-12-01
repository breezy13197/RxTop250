// Browser smoke tests: open the app with fake Google Sheet responses and try the main features.
import { test, expect } from '@playwright/test';
import { loadBackup, toCSV } from '../helpers.mjs';

const { head, rows } = loadBackup();
const BACKUP_COUNT = rows.length;

// Replaces the Google Sheet (and web fonts) with test responses.
// drugs / lists: { status, body } for the "Drugs" and "Lists" tabs.
async function mockSheet(page, { drugs, lists = { status: 200, body: 'List Name,Drug\n' } }) {
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await page.route(/docs\.google\.com\/spreadsheets/, r => {
    const tab = new URL(r.request().url()).searchParams.get('sheet');
    const reply = tab === 'Lists' ? lists : drugs;
    return r.fulfill({ status: reply.status, contentType: 'text/csv', body: reply.body });
  });
}
const liveCSV = (edit = x => x) => ({ status: 200, body: toCSV(head, edit(rows.map(r => [...r]))) });
const cardCount = page => page.locator('#browse-grid > button').count();
const openTab = (page, name) => page.getByRole('button', { name, exact: true }).click();

test('valid live data replaces the saved copy', async ({ page }) => {
  const bi = head.indexOf('Brand');
  await mockSheet(page, { drugs: liveCSV(r => { r[0][bi] = 'LiveMarker®'; return r; }) });
  await page.goto('/index.html');
  await openTab(page, 'Browse');
  await page.locator('#search').fill('LiveMarker');
  await expect(page.locator('#browse-grid > button')).toHaveCount(1);
  await expect(page.getByText('Showing the saved copy')).toHaveCount(0);
});

test('when the Sheet cannot be reached, the saved copy is shown with a notice', async ({ page }) => {
  await mockSheet(page, { drugs: { status: 500, body: 'error' }, lists: { status: 500, body: 'error' } });
  await page.goto('/index.html');
  await expect(page.getByText(/Showing the saved copy of the drug data from/)).toBeVisible();
  await openTab(page, 'Browse');
  expect(await cardCount(page)).toBe(BACKUP_COUNT);
});

test('a damaged Sheet ("Generic" column only, one row) does not replace the saved copy', async ({ page }) => {
  await mockSheet(page, { drugs: { status: 200, body: 'Generic\nAspirin\n' } });
  await page.goto('/index.html');
  await expect(page.getByText(/Showing the saved copy of the drug data from/)).toBeVisible();
  await openTab(page, 'Browse');
  expect(await cardCount(page)).toBe(BACKUP_COUNT);
});

test('faculty course lists load from the Lists tab', async ({ page }) => {
  await mockSheet(page, { drugs: liveCSV(), lists: { status: 200, body: 'List Name,Drug\nCardio Week,lisinopril\nCardio Week,Lipitor\n' } });
  await page.goto('/index.html');
  const panel = page.getByRole('button', { name: /Study settings/ });
  if (await panel.getAttribute('aria-expanded') === 'false') await panel.click();
  await page.getByRole('button', { name: '★ Cardio Week (2)' }).click();
  await expect(page.getByText(/Card 1 of 2\b/)).toBeVisible();
});

test('flip & grade: a card flips, and grading moves to the next card', async ({ page }) => {
  await mockSheet(page, { drugs: liveCSV() });
  await page.goto('/index.html');
  await expect(page.getByText(new RegExp('Card 1 of ' + BACKUP_COUNT))).toBeVisible();
  await page.locator('#flipper').click();
  await expect(page.locator('#flipper')).toHaveAttribute('style', /rotateY\(180deg\)/);
  await expect(page.locator('#skillrow')).toBeVisible();
  await page.getByRole('button', { name: /Got it/ }).click();
  await expect(page.getByText(new RegExp('Card 2 of ' + BACKUP_COUNT))).toBeVisible();
  await expect(page.locator('#flipper')).toHaveAttribute('style', /rotateY\(0deg\)/);
});

test('quiz: answering a question shows feedback and a Next button', async ({ page }) => {
  await mockSheet(page, { drugs: liveCSV() });
  await page.goto('/index.html');
  await openTab(page, 'Quiz');
  await expect(page.getByText('Score 0 / 0')).toBeVisible();
  const options = page.locator('button').filter({ has: page.locator('span', { hasText: /^[A-D]$/ }) });
  await expect(options).toHaveCount(4);
  await options.first().click();
  await expect(page.getByText('Score', { exact: false }).filter({ hasText: '/ 1' })).toBeVisible();
  await page.getByRole('button', { name: 'Next question →' }).click();
  await expect(page.getByRole('button', { name: 'Next question →' })).toHaveCount(0);
});

test('browse search narrows the list and finds a drug by brand name', async ({ page }) => {
  await mockSheet(page, { drugs: liveCSV() });
  await page.goto('/index.html');
  await openTab(page, 'Browse');
  expect(await cardCount(page)).toBe(BACKUP_COUNT);
  await page.locator('#search').fill('Synthroid');
  await expect(page.locator('#browse-grid > button')).toHaveCount(1);
  await expect(page.locator('#browse-grid')).toContainText('Levothyroxine');
});

test('the page has no sideways scrolling and no script errors', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await mockSheet(page, { drugs: liveCSV() });
  await page.goto('/index.html');
  await expect(page.locator('#flipper')).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});
