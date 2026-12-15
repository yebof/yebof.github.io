const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

test('the summary counts visible papers once across combined filters, search and reset', () => {
  const control = (props = {}) => ({
    addEventListener(name, fn) { this[name] = fn; },
    setAttribute(name, value) { this[name] = value; },
    ...props
  });
  const buttons = [['grade', 'A'], ['role', 'first'], ['JCR', 'JCR-Q1'], ['JCR', 'JCR-Q2'],
    ['EI', 'EI-Proceedings'], ['EI', 'EI-Series-only'], ['CORE', 'CORE-A'], ['WoS', 'WoS-SCIE']]
    .map(([group, filter]) => control({ dataset: { group, filter } }));
  const rows = ['A first JCR-Q1 JCR-Q2 WoS-SCIE', 'A first JCR-Q1', 'A CORE-A EI-Proceedings', 'B first EI-Series-only']
    .map((tags, i) => ({ dataset: { tags }, textContent: 'paper ' + i }));
  const count = {}, criteria = { textContent: 'Hint' }, reset = control(), input = control({ value: '' });
  const elements = {
    input, select: control(), ol: { children: rows }, '.paper-empty': {},
    '.venue-filters summary span': { textContent: 'More filters' },
    '.paper-count strong': count, '.paper-criteria': criteria, '.paper-reset': reset
  };
  const root = { querySelector: selector => elements[selector], querySelectorAll: () => buttons };
  vm.runInNewContext(fs.readFileSync('assets/js/paperlist.js', 'utf8'), { document: { querySelector: () => root } });

  function expectCount(n) {
    assert.equal(Number(count.textContent), n);
    assert.equal(rows.filter(row => !row.hidden).length, n);
  }
  expectCount(4);
  buttons[0].click();
  buttons[1].click();
  expectCount(2);
  assert.equal(criteria.textContent, 'CCF A + First / co-first');
  buttons[3].click();
  expectCount(1);
  buttons[2].click();
  expectCount(2);
  input.value = 'missing';
  input.input();
  expectCount(0);
  reset.click();
  expectCount(4);
  assert.equal(reset.hidden, true);

  const [, , , , proceedings, series, core, scie] = buttons;
  proceedings.click();
  expectCount(1);
  series.click();
  expectCount(2);
  core.click();
  expectCount(1);
  assert.equal(criteria.textContent, 'CORE A + (EI Proceedings or EI Series only)');
  scie.click();
  expectCount(1);
  assert.equal(criteria.textContent, 'WoS SCIE');
  series.click();
  expectCount(1);
  assert.equal(criteria.textContent, 'EI Series only');
  assert.equal(rows[3].hidden, false);
});
