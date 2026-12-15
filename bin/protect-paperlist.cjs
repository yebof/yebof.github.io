// Run after PurgeCSS so the encrypted list retains its filter and ranking styles.
const { createCipheriv, pbkdf2Sync, randomBytes } = require('node:crypto');
const { readFileSync, writeFileSync } = require('node:fs');

function protectPaperList(html, password) {
  if (!password) throw new Error('PAPERLIST_PASSWORD is required for deployment');
  const section = /<template id="paperlist-content">([\s\S]*?)<\/template>/;
  const match = html.match(section);
  if (!match || !match[1].includes('class="paper-list"') || !html.includes('class="paper-lock"')) {
    throw new Error('Missing paper list or password prompt');
  }
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const iterations = 600000;
  const key = pbkdf2Sync(password, salt, iterations, 32, 'sha256');
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(match[1]), cipher.final(), cipher.getAuthTag()]);
  const payload = JSON.stringify({
    iterations, salt: salt.toString('base64'), iv: iv.toString('base64'), data: encrypted.toString('base64')
  });
  const output = html.replace(section, '<script type="application/json" id="paperlist-content">' + payload + '</script>');
  if (/class="paper-list"|data-tags=|<template id="paperlist-content"/.test(output)) {
    throw new Error('Unencrypted paper list detected');
  }
  return output;
}

if (require.main === module) {
  const path = '_site/paperlist/index.html';
  const html = protectPaperList(readFileSync(path, 'utf8'), process.env.PAPERLIST_PASSWORD);
  writeFileSync(path, html);
}

module.exports = { protectPaperList };
