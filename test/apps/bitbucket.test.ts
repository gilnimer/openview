import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { bitbucket } from './bitbucket.ts';
import { launch } from './chromium.ts';
import { ROOT } from './example.ts';

const built = path.join(ROOT, 'apps/chrome/dist');
bitbucket(false);
test('before a person allows Bitbucket, a view there stays code', async () => {
  const data = fs.mkdtempSync(path.join(path.dirname(built), 'dist-test-')), browser = await launch(data);
  try {
    const target = await browser.waitForTarget(t => t.type() === 'service_worker'), worker = (await target.worker())!;
    assert.deepEqual(await worker.evaluate(async () => [(await chrome.scripting.getRegisteredContentScripts()).map(s => s.id), await chrome.permissions.contains({ origins: ['https://bitbucket.org/*'] })]), [['bitbucket'], false]);
  } finally { await browser.close(); fs.rmSync(data, { recursive: true, force: true }); }
});
