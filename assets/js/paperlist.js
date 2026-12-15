// Development builds render the list directly. Published pages only contain ciphertext.
const preview = document.querySelector('.paper-list');
if (preview) initPaperList(preview);
else initPaperLock();

async function decryptPaperList(payload, password) {
  const decode = value => Uint8Array.from(atob(value), char => char.charCodeAt(0));
  const material = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']
  );
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: decode(payload.salt), iterations: payload.iterations, hash: 'SHA-256' },
    material, { name: 'AES-GCM', length: 256 }, false, ['decrypt']
  );
  const result = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: decode(payload.iv) }, key, decode(payload.data)
  );
  return new TextDecoder().decode(result);
}

function initPaperLock() {
  const gate = document.querySelector('.paper-lock');
  if (!gate) return;
  const form = gate.querySelector('form');
  const input = form.querySelector('input');
  const submit = form.querySelector('button');
  const status = form.querySelector('[role="status"]');
  if (!window.crypto || !crypto.subtle) {
    status.textContent = 'Open this page over HTTPS in a modern browser.';
    return;
  }
  const payload = JSON.parse(document.getElementById('paperlist-content').textContent);
  let list;
  let attempt = 0;
  function lock() {
    // Also discard the decrypted DOM before a browser history snapshot.
    attempt++;
    if (list) list.replaceWith(gate);
    list = null;
    input.value = '';
    input.removeAttribute('aria-invalid');
    status.textContent = '';
    input.disabled = submit.disabled = false;
  }
  window.addEventListener('pagehide', lock);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled || !input.value) return;
    const current = ++attempt;
    input.disabled = submit.disabled = true;
    status.textContent = 'Unlocking…';
    const pending = decryptPaperList(payload, input.value);
    input.value = '';
    const template = document.createElement('template');
    try {
      const html = await pending;
      if (current !== attempt) return;
      template.innerHTML = html;
    } catch (error) {
      if (current !== attempt) return;
      lock();
      input.setAttribute('aria-invalid', 'true');
      status.textContent = 'Incorrect password. Try again.';
      input.focus();
      return;
    }
    list = template.content.querySelector('.paper-list');
    gate.replaceWith(list);
    initPaperList(list);
    list.querySelector('.paper-relock').addEventListener('click', () => {
      lock();
      input.focus();
    });
    list.querySelector('h1').focus();
  });
  lock();
}

function initPaperList(root) {
  const buttons = Array.from(root.querySelectorAll('[data-filter]'));
  const search = root.querySelector('input');
  const sort = root.querySelector('select');
  const list = root.querySelector('ol');
  const rows = Array.from(list.children, row => ({
    row,
    tags: row.dataset.tags.trim().split(/\s+/),
    venues: [row.dataset.abbr, ...(row.dataset.joint || '').split('|')].filter(Boolean).map(code => code.toLowerCase()),
    text: row.textContent.toLowerCase()
  }));
  const groupNames = [...new Set(buttons.map(button => button.dataset.group).filter(Boolean))];
  const venueGroups = groupNames.filter(name => name !== 'grade' && name !== 'role');
  const selected = Object.fromEntries(groupNames.map(name => [name, new Set()]));
  const all = buttons.find(button => button.dataset.filter === 'all');
  const options = new Map();
  for (const button of buttons) {
    const { group, filter } = button.dataset;
    if (group) options.set(filter, { group, button, label: button.querySelector('strong, span'), count: 0 });
  }
  const extraLabel = root.querySelector('.venue-filters summary span');
  const defaultLabel = extraLabel.textContent;
  const resultCount = root.querySelector('.paper-count strong');
  const criteria = root.querySelector('.paper-criteria');
  const activeList = root.querySelector('.paper-filters-active');
  const hint = criteria.textContent;
  const reset = root.querySelector('.paper-reset');

  function filterLabel(tag) {
    if (tag === 'first') return 'First / co-first';
    if (tag === 'corresponding') return 'Corresponding';
    if (tag.startsWith('Type-') || tag.startsWith('Year-')) return tag.slice(5);
    if (/^[ABC]$/.test(tag)) return 'CCF ' + tag;
    return tag.replace(/-/g, ' ');
  }

  // Match whole labels and venue codes before falling back to free text.
  // Otherwise "CORE A" also finds A*, and "ASE" finds "based".
  const keywords = new Map();
  for (const { venues } of rows) {
    for (const code of venues) keywords.set(code, paper => paper.venues.includes(code));
  }
  for (const { dataset: { group, filter } } of buttons) {
    if (!group) continue;
    const label = filterLabel(filter).toLowerCase();
    const hasTag = paper => paper.tags.includes(filter);
    keywords.set(label, hasTag);
    if (group === 'Year') {
      keywords.set('year ' + label, hasTag);
      continue;
    }
    if (group === 'role') {
      keywords.set(label.replace(/ /g, ''), hasTag);
      continue;
    }
    keywords.set(label.replace(/ /g, '-'), hasTag);
    if (group === 'WoS' || group === 'JCR') keywords.set(label.split(' ')[1], hasTag);
    if (group === 'CORE') {
      keywords.set(label + ' (2020)', paper => hasTag(paper) && paper.tags.includes('Type-Journal'));
    }
  }
  for (const group of ['grade', ...venueGroups.filter(name => name !== 'Type' && name !== 'Year')]) {
    const tags = new Set(buttons.filter(b => b.dataset.group === group).map(b => b.dataset.filter));
    keywords.set(group === 'grade' ? 'ccf' : group.toLowerCase(), paper => paper.tags.some(tag => tags.has(tag)));
  }
  if (keywords.has('wos')) keywords.set('web of science', keywords.get('wos'));
  if (keywords.has('core')) {
    keywords.set('core 2020', paper => keywords.get('core')(paper) && paper.tags.includes('Type-Journal'));
    keywords.set('core 2026', paper => keywords.get('core')(paper) && paper.tags.includes('Type-Conference'));
  }
  const maxWords = Math.max(...Array.from(keywords.keys(), key => key.split(' ').length));

  function searchTests(query) {
    const words = query.toLowerCase().match(/\S+/g) || [];
    const tests = [];
    for (let i = 0; i < words.length;) {
      let end = Math.min(i + maxWords, words.length);
      while (end > i + 1 && !keywords.has(words.slice(i, end).join(' '))) end--;
      const term = words.slice(i, end).join(' ');
      i = end;
      if (term === '+') continue;
      // The archived journal ranking year is not the publication year.
      if (/^(19|20)\d{2}$/.test(term)) tests.push(paper => paper.row.dataset.year === term);
      else if (/^#\d+$/.test(term)) {
        const number = new RegExp('^\\s*' + term + '\\b');
        tests.push(paper => number.test(paper.text));
      } else tests.push(keywords.get(term) || (paper => paper.text.includes(term)));
    }
    return tests;
  }

  function updateMatches(groups, tests) {
    for (const option of options.values()) option.count = 0;
    let count = 0;
    for (const paper of rows) {
      if (!tests.every(test => test(paper))) {
        paper.row.hidden = true;
        continue;
      }
      // A facet counts matches against every other group, so users can
      // still broaden an OR selection or switch between the two types.
      const missed = groups.filter(name => !paper.tags.some(tag => selected[name].has(tag)));
      paper.row.hidden = missed.length !== 0;
      if (!missed.length) count++;
      if (missed.length > 1) continue;
      for (const tag of paper.tags) {
        const option = options.get(tag);
        if (option && (!missed.length || option.group === missed[0])) option.count++;
      }
    }
    for (const [filter, { group, button, label, count: matches }] of options) {
      const active = selected[group].has(filter);
      label.textContent = matches;
      button.disabled = !active && !matches;
      button.setAttribute('aria-pressed', active);
    }
    resultCount.textContent = count;
    root.querySelector('.paper-empty').hidden = count !== 0;
  }

  function renderActive(groups, query) {
    if (!activeList) return;
    activeList.replaceChildren();
    activeList.hidden = !groups.length && !query;
    criteria.classList.toggle('sr-only', !activeList.hidden);
    function addChip(text, remove, separator) {
      const index = activeList.childElementCount;
      if (index) activeList.append(separator);
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.textContent = text;
      chip.setAttribute('aria-label', 'Remove ' + text);
      chip.addEventListener('click', () => {
        remove();
        update();
        (activeList.children[index] || activeList.children[index - 1] || all).focus();
      });
      activeList.append(chip);
    }
    for (const name of groups) {
      let separator = '+';
      for (const tag of selected[name]) {
        addChip(filterLabel(tag), () => selected[name].delete(tag), separator);
        separator = 'or';
      }
    }
    if (query) addChip('“' + query + '”', () => { search.value = ''; }, '+');
  }

  function update() {
    const query = search.value.trim();
    const groups = groupNames.filter(name => selected[name].size);
    updateMatches(groups, searchTests(query));
    const extra = venueGroups.reduce((n, name) => n + selected[name].size, 0);
    extraLabel.textContent = extra ? extra + ' selected' : defaultLabel;
    const labels = groups.map(name => {
      const names = Array.from(selected[name], filterLabel).join(' or ');
      return selected[name].size > 1 ? '(' + names + ')' : names;
    });
    if (query) labels.push('“' + query + '”');
    criteria.textContent = labels.join(' + ') || hint;
    reset.hidden = !labels.length;
    all.setAttribute('aria-pressed', !labels.length);
    renderActive(groups, query);
  }

  function clearFilters() {
    Object.values(selected).forEach(values => values.clear());
    search.value = '';
    update();
  }

  reset.addEventListener('click', () => {
    clearFilters();
    all.focus();
  });
  buttons.forEach(button => button.addEventListener('click', () => {
    if (button.disabled) return;
    const { group, filter } = button.dataset;
    if (filter === 'all') return clearFilters();
    const values = selected[group];
    if (values.has(filter)) values.delete(filter);
    else {
      if (group === 'Type') values.clear();
      values.add(filter);
    }
    update();
  }));
  search.addEventListener('input', update);
  function sortRows() {
    const ordered = sort.value === 'desc' ? rows : rows.slice().reverse();
    ordered.forEach(({ row }) => list.appendChild(row));
  }
  sort.addEventListener('change', sortRows);
  if (sort.value === 'asc') sortRows();
  update();
}
