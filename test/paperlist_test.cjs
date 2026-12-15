const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function paperList(order = 'desc') {
  const control = (props = {}) => ({
    addEventListener(name, fn) { this[name] = fn; },
    setAttribute(name, value) { this[name] = String(value); },
    ...props
  });
  const groups = {
    grade: ['A', 'B'], role: ['first', 'corresponding'], CORE: ['CORE-A*', 'CORE-A'],
    CAS: ['CAS-1', 'CAS-2'], JCR: ['JCR-Q1', 'JCR-Q2'], WoS: ['WoS-SCIE', 'WoS-ESCI'],
    EI: ['EI-Proceedings', 'EI-Series-only']
  };
  const buttons = { all: control({ dataset: { filter: 'all' } }) };
  for (const [group, tags] of Object.entries(groups)) {
    for (const filter of tags) buttons[filter] = control({ dataset: { group, filter } });
  }
  const rows = [
    ['TOIT', 'A first corresponding CAS-1 JCR-Q1 JCR-Q2 WoS-SCIE', 'A rule-based model 2026'],
    ['MIR', 'B first CAS-2 JCR-Q1 WoS-ESCI', 'New insights 2025'],
    ['ASE', 'A CORE-A* EI-Proceedings', 'Methods 2024'],
    ['RAID', 'B corresponding CORE-A EI-Series-only', 'Measurement 2023']
  ].map(([abbr, tags, title]) => ({ dataset: { abbr, tags }, textContent: title + ' ' + abbr + ' CCF ' + tags.replaceAll('-', ' ') }));
  const count = {}, criteria = { textContent: 'Hint' }, reset = control(), input = control({ value: '' });
  const summary = { textContent: 'More filters' }, empty = {}, select = control({ value: order });
  const ol = {
    children: rows,
    appendChild(row) { rows.splice(rows.indexOf(row), 1); rows.push(row); }
  };
  const elements = {
    input, select, ol, '.paper-empty': empty, '.venue-filters summary span': summary,
    '.paper-count strong': count, '.paper-criteria': criteria, '.paper-reset': reset
  };
  const root = { querySelector: selector => elements[selector], querySelectorAll: () => Object.values(buttons) };
  vm.runInNewContext(fs.readFileSync('assets/js/paperlist.js', 'utf8'), { document: { querySelector: () => root } });

  function expectRows(...names) {
    assert.equal(Number(count.textContent), names.length);
    assert.deepEqual(rows.filter(row => !row.hidden).map(row => row.dataset.abbr), names);
    assert.equal(empty.hidden, names.length !== 0);
  }
  return {
    buttons, summary, criteria, reset, expectRows,
    click: (...tags) => tags.forEach(tag => buttons[tag].click()),
    search(value) { input.value = value; input.input(); },
    sort(value) { select.value = value; select.change(); }
  };
}

test('same-group selections form a union, intersections and overlaps count a paper once', () => {
  const { click, expectRows, criteria, buttons, reset, search } = paperList();
  expectRows('TOIT', 'MIR', 'ASE', 'RAID');
  click('A', 'first');
  expectRows('TOIT');
  assert.equal(criteria.textContent, 'CCF A + First / co-first');
  click('B', 'corresponding', 'JCR-Q2', 'JCR-Q1');
  expectRows('TOIT', 'MIR');
  click('CAS-1', 'WoS-ESCI');
  expectRows();
  click('CAS-1');
  expectRows('MIR');
  search('missing');
  expectRows();
  reset.click();
  expectRows('TOIT', 'MIR', 'ASE', 'RAID');
  assert.equal(reset.hidden, true);
  assert.equal(buttons.all['aria-pressed'], 'true');
});

test('switching types clears only incompatible filters and updates the summary', () => {
  const { click, expectRows, criteria, buttons, summary, search } = paperList();
  click('EI-Proceedings', 'EI-Series-only');
  expectRows('ASE', 'RAID');
  click('CORE-A');
  expectRows('RAID');
  assert.equal(criteria.textContent, 'CORE A + (EI Proceedings or EI Series only)');
  click('corresponding', 'B', 'WoS-ESCI', 'CAS-2', 'JCR-Q1');
  expectRows();
  assert.equal(summary.textContent, 'CAS 2 · JCR Q1 · WoS ESCI');
  assert.equal(buttons['CORE-A']['aria-pressed'], 'false');
  assert.equal(buttons['EI-Series-only']['aria-pressed'], 'false');
  click('EI-Series-only');
  expectRows('RAID');
  assert.equal(criteria.textContent, 'CCF B + Corresponding + EI Series only');
  search('no match');
  click('all');
  expectRows('TOIT', 'MIR', 'ASE', 'RAID');
  assert.equal(summary.textContent, 'More filters');
});

test('search distinguishes grade labels, series, abbreviations and free text', () => {
  const { search, click, expectRows } = paperList();
  search(' ccf   A ');
  expectRows('TOIT', 'ASE');
  search('core a');
  expectRows('RAID');
  search('CORE-A*');
  expectRows('ASE');
  search('ase');
  expectRows('ASE');
  search('cas 1');
  expectRows('TOIT');
  search('ei series only');
  expectRows('RAID');
  search('First / co-first');
  expectRows('TOIT', 'MIR');
  search('first/co-first CCF A');
  expectRows('TOIT');
  search('Web of Science');
  expectRows('TOIT', 'MIR');
  search('corresponding');
  expectRows('TOIT', 'RAID');
  search('SCIE JCR Q2 rule');
  expectRows('TOIT');
  search('2025 INSIGHT');
  expectRows('MIR');
  click('A');
  expectRows();
});

test('restored sort and subsequent sort changes preserve filters and row identity', () => {
  const { click, sort, expectRows } = paperList('asc');
  expectRows('RAID', 'ASE', 'MIR', 'TOIT');
  click('A');
  expectRows('ASE', 'TOIT');
  sort('desc');
  expectRows('TOIT', 'ASE');
  click('all');
  expectRows('TOIT', 'MIR', 'ASE', 'RAID');
});
