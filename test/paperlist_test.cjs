const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function paperList(order = 'desc', extraRows = []) {
  const control = (props = {}) => ({
    focus() { this.focused = true; },
    addEventListener(name, fn) { this[name] = fn; },
    setAttribute(name, value) { this[name] = String(value); },
    ...props
  });
  const groups = {
    grade: ['A', 'B'], role: ['first', 'corresponding'], Type: ['Type-Conference', 'Type-Journal'],
    Year: ['Year-2026', 'Year-2025', 'Year-2024', 'Year-2023', 'Year-2020'],
    CORE: ['CORE-A*', 'CORE-A', 'CORE-B'],
    CAS: ['CAS-1', 'CAS-2'], JCR: ['JCR-Q1', 'JCR-Q2'], WoS: ['WoS-SCIE', 'WoS-ESCI'],
    EI: ['EI-Proceedings', 'EI-Series-only']
  };
  const buttons = { all: control({ dataset: { filter: 'all' } }) };
  for (const [group, tags] of Object.entries(groups)) {
    for (const filter of tags) {
      const count = {};
      buttons[filter] = control({ dataset: { group, filter }, count, querySelector: () => count });
    }
  }
  const rows = [
    ['TOIT', 'A first corresponding Type-Journal CORE-B CAS-1 JCR-Q1 JCR-Q2 WoS-SCIE', 'A rule-based model (2020) 2026'],
    ['MIR', 'B first Type-Journal CAS-2 JCR-Q1 WoS-ESCI', 'New insights 2025'],
    ['ASE', 'A Type-Conference CORE-A* EI-Proceedings', 'Methods 2024'],
    ['RAID', 'B corresponding Type-Conference CORE-A EI-Series-only', 'Measurement 2023']
  ].map(([abbr, tags, title]) => {
    const year = title.slice(-4);
    return { dataset: { abbr, tags: tags + ' Year-' + year, year }, textContent: title + ' ' + abbr + ' CCF ' + tags.replaceAll('-', ' ') };
  });
  rows.push(...extraRows);
  const count = {}, criteria = { textContent: 'Hint', classList: { toggle() {} } };
  const reset = control(), input = control({ value: '' });
  const chips = {
    children: [],
    get childElementCount() { return this.children.length; },
    replaceChildren() { this.children = []; },
    append(item) { if (typeof item !== 'string') this.children.push(item); }
  };
  const summary = { textContent: 'More filters' }, empty = {}, select = control({ value: order });
  const ol = {
    children: rows,
    appendChild(row) { rows.splice(rows.indexOf(row), 1); rows.push(row); }
  };
  const elements = {
    input, select, ol, '.paper-empty': empty, '.venue-filters summary span': summary,
    '.paper-count strong': count, '.paper-criteria': criteria, '.paper-reset': reset, '.paper-filters-active': chips
  };
  const root = { querySelector: selector => elements[selector], querySelectorAll: () => Object.values(buttons) };
  vm.runInNewContext(fs.readFileSync('assets/js/paperlist.js', 'utf8'), {
    document: { querySelector: () => root, createElement: () => control() }
  });

  function expectRows(...names) {
    assert.equal(Number(count.textContent), names.length);
    assert.deepEqual(rows.filter(row => !row.hidden).map(row => row.dataset.abbr), names);
    assert.equal(empty.hidden, names.length !== 0);
  }
  return {
    buttons, summary, criteria, reset, chips, expectRows,
    click: (...tags) => tags.forEach(tag => buttons[tag].click()),
    search(value) { input.value = value; input.input(); },
    sort(value) { select.value = value; select.change(); }
  };
}

test('year filters combine publication years with grades and roles across sort and reset', () => {
  const { click, expectRows, sort, reset, criteria, summary } = paperList('desc', [
    { dataset: { abbr: 'IWQoS', year: '2020', tags: 'B first Type-Conference Year-2020' }, textContent: 'IWQoS 2020' }
  ]);
  click('Year-2020');
  expectRows('IWQoS'); // TOIT has an archived 2020 rating but was published in 2026.
  click('Year-2020', 'Year-2026', 'Year-2025');
  expectRows('TOIT', 'MIR');
  assert.equal(summary.textContent, '2 selected');
  sort('asc');
  expectRows('MIR', 'TOIT');
  click('A', 'first');
  expectRows('TOIT');
  assert.equal(criteria.textContent, 'CCF A + First / co-first + (2026 or 2025)');
  click('Year-2026');
  expectRows();
  reset.click();
  expectRows('IWQoS', 'RAID', 'ASE', 'MIR', 'TOIT');
});

test('joint conference aliases and member ratings select the same paper once', () => {
  const { search, click, expectRows, buttons } = paperList('desc', [
    { dataset: { abbr: 'NSS-SocialSec', joint: 'NSS|SocialSec', tags: 'first Type-Conference CORE-B' }, textContent: 'RuleSteward CORE B (NSS)' },
    { dataset: { abbr: 'NSS', tags: 'Type-Conference CORE-B' }, textContent: 'Standalone conference' }
  ]);
  search('NSS');
  expectRows('NSS-SocialSec', 'NSS');
  for (const query of ['NSS-SocialSec', 'socialsec', 'NSS SocialSec', 'NSS RuleSteward']) {
    search(query);
    expectRows('NSS-SocialSec');
  }
  click('first');
  expectRows('NSS-SocialSec');
  click('CORE-B');
  expectRows('NSS-SocialSec');
  search('SocialSec CORE B');
  expectRows('NSS-SocialSec');
  click('Type-Conference', 'CORE-A');
  assert.equal(buttons['CORE-B'].count.textContent, 1);
  assert.equal(buttons['CORE-A'].disabled, true);
  assert.equal(buttons['CORE-A']['aria-pressed'], 'false');
  expectRows('NSS-SocialSec');
  click('CORE-B');
  expectRows('NSS-SocialSec');
});

test('CORE covers both venue types and stays active with journal and conference criteria', () => {
  const { click, expectRows, search, buttons } = paperList();
  assert.equal(buttons['CORE-A'].count.textContent, 1);
  click('CORE-B', 'CORE-A');
  expectRows('TOIT', 'RAID');
  click('Type-Journal', 'JCR-Q1', 'CAS-1', 'WoS-SCIE');
  expectRows('TOIT');
  assert.equal(buttons['CORE-A'].count.textContent, 0);
  assert.equal(buttons['CORE-A'].disabled, false); // Selected, so still removable.
  assert.equal(buttons['CORE-B'].count.textContent, 1);
  assert.equal(buttons['Type-Conference'].disabled, true);
  click('Type-Conference');
  expectRows('TOIT');
  click('JCR-Q1', 'CAS-1', 'WoS-SCIE');
  assert.equal(buttons['Type-Conference'].disabled, false);
  click('Type-Conference');
  expectRows('RAID');
  assert.equal(buttons['CORE-A'].count.textContent, 1);
  assert.equal(buttons['CORE-B'].count.textContent, 0);
  assert.equal(buttons['Type-Journal']['aria-pressed'], 'false');
  click('Type-Conference', 'WoS-SCIE');
  expectRows('TOIT');
  assert.equal(buttons['EI-Series-only'].disabled, true);
  click('EI-Series-only');
  expectRows('TOIT');
  click('WoS-SCIE', 'EI-Series-only');
  expectRows('RAID');
  click('all');
  search('CORE 2020');
  expectRows('TOIT');
  search('2020');
  expectRows();
  search('CORE 2026');
  expectRows('ASE', 'RAID');
  search('journal CORE B');
  expectRows('TOIT');
});

test('same-group selections form a union, intersections and overlaps count a paper once', () => {
  const { click, expectRows, criteria, buttons, reset, search } = paperList();
  expectRows('TOIT', 'MIR', 'ASE', 'RAID');
  click('A', 'first');
  expectRows('TOIT');
  assert.equal(criteria.textContent, 'CCF A + First / co-first');
  click('B', 'corresponding', 'JCR-Q2', 'JCR-Q1');
  expectRows('TOIT', 'MIR');
  assert.equal(buttons['JCR-Q2'].count.textContent, 1);
  assert.equal(buttons['JCR-Q1'].count.textContent, 2);
  click('CAS-1', 'WoS-ESCI');
  expectRows('TOIT');
  assert.equal(buttons['WoS-ESCI'].disabled, true);
  click('CAS-1', 'WoS-ESCI');
  expectRows('MIR');
  search('missing');
  expectRows();
  reset.click();
  expectRows('TOIT', 'MIR', 'ASE', 'RAID');
  assert.equal(reset.hidden, true);
  assert.equal(buttons.all.focused, true);
  assert.equal(buttons.all['aria-pressed'], 'true');
});

test('conflicting journal options are disabled without discarding selected conference filters', () => {
  const { click, expectRows, criteria, buttons, summary, search } = paperList();
  click('EI-Proceedings', 'EI-Series-only');
  expectRows('ASE', 'RAID');
  click('CORE-A');
  expectRows('RAID');
  assert.equal(criteria.textContent, 'CORE A + (EI Proceedings or EI Series only)');
  for (const option of ['WoS-ESCI', 'CAS-2', 'JCR-Q1', 'Type-Journal']) {
    assert.equal(buttons[option].disabled, true);
    assert.equal(buttons[option].count.textContent, 0);
    click(option);
    assert.equal(buttons[option]['aria-pressed'], 'false');
  }
  expectRows('RAID');
  assert.equal(summary.textContent, '3 selected');
  assert.equal(buttons['CORE-A']['aria-pressed'], 'true');
  assert.equal(buttons['EI-Series-only']['aria-pressed'], 'true');
  click('corresponding', 'B', 'EI-Proceedings');
  expectRows('RAID');
  assert.equal(criteria.textContent, 'CCF B + Corresponding + CORE A + EI Series only');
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
  search('CCF A + First / co-first');
  expectRows('TOIT');
  search('Year 2025');
  expectRows('MIR');
  search('Web of Science');
  expectRows('TOIT', 'MIR');
  search('corresponding');
  expectRows('TOIT', 'RAID');
  search('SCIE JCR Q2 rule');
  expectRows('TOIT');
  search('2025 INSIGHT');
  expectRows('MIR');
  click('A');
  expectRows('MIR');
});

test('counts ignore the option’s own group but reflect other groups and the search', () => {
  const { click, search, buttons, expectRows } = paperList();
  click('Year-2026');
  assert.equal(buttons['Year-2025'].count.textContent, 1);
  assert.equal(buttons.B.disabled, true);
  assert.equal(buttons.first.count.textContent, 1);
  assert.equal(buttons.corresponding.count.textContent, 1);
  click('Year-2025', 'A');
  expectRows('TOIT');
  assert.equal(buttons.B.disabled, false);
  assert.equal(buttons.B.count.textContent, 1);
  assert.equal(buttons['Year-2024'].disabled, false);
  assert.equal(buttons['Year-2023'].disabled, true);
  search('MIR');
  expectRows();
  assert.equal(buttons.A.count.textContent, 0);
  assert.equal(buttons.A.disabled, false);
  click('A');
  expectRows('MIR');
  assert.equal(buttons.corresponding.disabled, true);
});

test('removing chips preserves other selections and keyboard focus, even with no matches', () => {
  const { click, search, chips, buttons, expectRows, reset } = paperList();
  click('first', 'Year-2026', 'Year-2025');
  search('missing');
  expectRows();
  assert.deepEqual(chips.children.map(c => c['aria-label']),
    ['Remove First / co-first', 'Remove 2026', 'Remove 2025', 'Remove “missing”']);
  chips.children[1].click();
  assert.equal(chips.children[1].focused, true);
  assert.equal(buttons['Year-2026']['aria-pressed'], 'false');
  chips.children[2].click();
  expectRows('MIR');
  assert.equal(chips.children[1].focused, true);
  chips.children[1].click();
  expectRows('TOIT', 'MIR');
  chips.children[0].click();
  expectRows('TOIT', 'MIR', 'ASE', 'RAID');
  assert.equal(chips.hidden, true);
  assert.equal(reset.hidden, true);
  assert.equal(buttons.all.focused, true);
});

test('number searches match the complete paper number', () => {
  const { search, expectRows } = paperList('desc', [
    { dataset: { abbr: 'CCS', tags: 'A Type-Conference' }, textContent: '  #5 CCS' },
    { dataset: { abbr: 'NDSS', tags: 'A Type-Conference' }, textContent: '#50 NDSS' }
  ]);
  search('#5');
  expectRows('CCS');
  search('#50 + CCF A');
  expectRows('NDSS');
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
