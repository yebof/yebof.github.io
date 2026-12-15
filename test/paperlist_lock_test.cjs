const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes, webcrypto } = require('node:crypto');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const { protectPaperList } = require('../bin/protect-paperlist.cjs');

const contents = '<main class="paper-list"><li data-tags="A">Test paper — 论文</li></main>';
const prompt = '<main class="paper-lock">Unlock</main>';
const page = prompt + '<template id="paperlist-content">' + contents + '</template>';

test('publication stops if the password, prompt or content is missing, or a copy remains', () => {
  assert.throws(() => protectPaperList(page, ''), /PAPERLIST_PASSWORD/);
  assert.throws(() => protectPaperList(prompt, 'test'), /Missing/);
  assert.throws(() => protectPaperList(page.slice(prompt.length), 'test'), /Missing/);
  assert.throws(() => protectPaperList(page + contents, 'test'), /Unencrypted/);
});

test('the browser can unlock only authenticated content with the correct password', async () => {
  const password = randomBytes(20).toString('hex');
  const html = protectPaperList(page, password);
  assert.ok(html.startsWith(prompt));
  assert.ok(!html.includes(password));
  assert.doesNotMatch(html, /Test paper|data-tags|<template/);
  const extract = output => JSON.parse(output.match(/id="paperlist-content">(.+?)<\/script>/)[1]);
  const payload = extract(html);
  const next = extract(protectPaperList(page, password));
  assert.notEqual(payload.salt, next.salt);
  assert.notEqual(payload.iv, next.iv);
  const browser = { crypto: webcrypto, atob, TextEncoder, TextDecoder, document: { querySelector: () => null } };
  const source = readFileSync('assets/js/paperlist.js', 'utf8');
  vm.runInNewContext(source, browser);
  assert.equal(await browser.decryptPaperList(payload, password), contents);
  await assert.rejects(browser.decryptPaperList(payload, 'wrong'), { name: 'OperationError' });
  const altered = Buffer.from(payload.data, 'base64');
  altered[0] ^= 1;
  await assert.rejects(browser.decryptPaperList({ ...payload, data: altered.toString('base64') }, password),
    { name: 'OperationError' });
});
