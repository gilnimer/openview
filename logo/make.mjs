// Draws the logo, and its icons for the extensions.   node logo/make.mjs   (needs Chromium from Playwright)
// One line draws the O, and folds in as the V.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const at = (...p) => path.join(import.meta.dirname, ...p), half = 36 * Math.PI / 180;
const mark = (size, r, width, colour, dy = 0) => {
  const c = size / 2, x = r * Math.sin(half), y = r * Math.cos(half), n = v => +v.toFixed(2);
  return `<path d="M${n(c + x)} ${n(c + dy - y)}A${r} ${r} 0 1 1 ${n(c - x)} ${n(c + dy - y)}L${c} ${n(c + dy + r * .1)}Z" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linejoin="round"/>`;
};
const logo = (r = 40, width = 13) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><rect width="128" height="128" rx="28" fill="#ffb020"/>${mark(128, r, width, '#16181d')}</svg>\n`;
fs.writeFileSync(at('openview.svg'), logo());
fs.writeFileSync(at('../apps/vscode/src/openview.svg'), `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">${mark(24, 8.5, 1.8, 'currentColor')}</svg>\n`);

const chromium = fs.globSync(path.join(os.homedir(), 'Library/Caches/ms-playwright/chromium-*/chrome-mac*/*.app/Contents/MacOS/*'))[0];
const browser = await puppeteer.launch({ executablePath: process.env.CHROMIUM ?? chromium }), page = await browser.newPage();
const png = async (svg, size, edge, to) => {   // edge: empty pixels around it
  await page.setViewport({ width: size, height: size });
  await page.setContent(`<style>body{margin:${edge}px}svg{display:block;width:${size - 2 * edge}px}</style>${svg}`);
  await page.screenshot({ path: at(to), omitBackground: true });
};
for (const s of [16, 32, 48]) await png(logo(42, 15), s, 0, `icon-${s}.png`);
await png(logo(), 128, 16, 'icon-128.png');   // the Chrome store wants 96 pixels of drawing in 128
await png(logo(), 256, 0, 'icon-256.png');
await browser.close();
