// A browser with the extension in it. Chrome itself refuses to load an extension from the command line, so this needs
// Chromium: set CHROMIUM, or have the one of Playwright.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer, { type Page } from 'puppeteer-core';
import { ROOT, until } from './example.ts';

const cache = path.join(os.homedir(), 'Library/Caches/ms-playwright'), ext = path.join(ROOT, 'apps/chrome/dist');
const CHROMIUM = process.env.CHROMIUM ?? fs.readdirSync(cache).filter(d => /^chromium-\d+$/.test(d)).sort().reverse().map(d => path.join(cache, d, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing')).find(f => fs.existsSync(f))!;
export async function launch(data: string, args: string[] = [], extension = ext) {
  const browser = await puppeteer.launch({ executablePath: CHROMIUM, headless: true, userDataDir: data, protocolTimeout: 20_000, args: ['--no-first-run', `--disable-extensions-except=${extension}`, `--load-extension=${extension}`, ...args] });
  const first = await browser.waitForTarget(t => t.url().endsWith('/options.html'), { timeout: 10_000 });   // it opens after an install and takes the front
  const options = (await first.page())!;
  await until('the options page', () => options.$eval('#files', e => e.textContent!.startsWith('Ready')));
  await options.close();
  return browser;
}
export const outer = (p: Page) => until('the page of the extension', async () => p.frames().find(f => /\/view\.html/.test(f.url())));
