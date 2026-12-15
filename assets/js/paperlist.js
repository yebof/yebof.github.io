(() => {
  const root = document.querySelector('.paper-list');
  const buttons = Array.from(root.querySelectorAll('[data-filter]'));
  const search = root.querySelector('input');
  const sort = root.querySelector('select');
  const list = root.querySelector('ol');
  const rows = Array.from(list.children, row => ({
    row,
    tags: row.dataset.tags.split(/\s+/),
    abbr: (row.dataset.abbr || '').toLowerCase(),
    text: row.textContent.toLowerCase()
  }));
  const groupNames = [...new Set(buttons.map(button => button.dataset.group).filter(Boolean))];
  const venueGroups = groupNames.filter(name => name !== 'grade' && name !== 'role');
  const conferenceGroups = venueGroups.filter(name => ['CORE', 'EI'].includes(name));
  const journalGroups = venueGroups.filter(name => ['CAS', 'JCR', 'WoS'].includes(name));
  const selected = Object.fromEntries(groupNames.map(name => [name, new Set()]));
  const extraLabel = root.querySelector('.venue-filters summary span');
  const defaultLabel = extraLabel.textContent;
  const resultCount = root.querySelector('.paper-count strong');
  const criteria = root.querySelector('.paper-criteria');
  const hint = criteria.textContent;
  const reset = root.querySelector('.paper-reset');

  function filterLabel(tag) {
    if (tag === 'first') return 'First / co-first';
    if (tag === 'corresponding') return 'Corresponding';
    if (/^[ABC]$/.test(tag)) return 'CCF ' + tag;
    return tag.replace(/-/g, ' ');
  }

  // Match whole labels and venue codes before falling back to free text.
  // Otherwise "CORE A" also finds A*, and "ASE" finds "based".
  const keywords = new Map();
  for (const { abbr } of rows) {
    if (abbr) keywords.set(abbr, paper => paper.abbr === abbr);
  }
  for (const { dataset: { group, filter } } of buttons) {
    if (!group) continue;
    const label = filterLabel(filter).toLowerCase();
    const hasTag = paper => paper.tags.includes(filter);
    keywords.set(label, hasTag);
    if (group === 'role') {
      keywords.set(label.replace(/ /g, ''), hasTag);
      continue;
    }
    keywords.set(label.replace(/ /g, '-'), hasTag);
    if (group === 'WoS' || group === 'JCR') keywords.set(label.split(' ')[1], hasTag);
  }
  for (const group of ['grade', ...venueGroups]) {
    const tags = new Set(buttons.filter(b => b.dataset.group === group).map(b => b.dataset.filter));
    keywords.set(group === 'grade' ? 'ccf' : group.toLowerCase(), paper => paper.tags.some(tag => tags.has(tag)));
  }
  if (keywords.has('wos')) keywords.set('web of science', keywords.get('wos'));
  const maxWords = Math.max(...Array.from(keywords.keys(), key => key.split(' ').length));

  function searchTests(query) {
    const words = query.toLowerCase().match(/\S+/g) || [];
    const tests = [];
    for (let i = 0; i < words.length;) {
      let end = Math.min(i + maxWords, words.length);
      while (end > i + 1 && !keywords.has(words.slice(i, end).join(' '))) end--;
      const term = words.slice(i, end).join(' ');
      tests.push(keywords.get(term) || (paper => paper.text.includes(term)));
      i = end;
    }
    return tests;
  }

  function update() {
    const query = search.value.trim();
    const tests = searchTests(query);
    const groups = Object.values(selected).filter(group => group.size);
    const extra = venueGroups.flatMap(name => Array.from(selected[name]));
    extraLabel.textContent = extra.length ? extra.map(filterLabel).join(' · ') : defaultLabel;
    buttons.forEach(button => {
      const { group, filter } = button.dataset;
      const active = filter === 'all' ? !groups.length && !query : selected[group].has(filter);
      button.setAttribute('aria-pressed', active);
    });
    let count = 0;
    for (const paper of rows) {
      const matches = groups.every(group => paper.tags.some(tag => group.has(tag))) &&
        tests.every(test => test(paper));
      paper.row.hidden = !matches;
      if (matches) count++;
    }
    const labels = groups.map(group => {
      const names = Array.from(group, filterLabel).join(' or ');
      return group.size > 1 ? '(' + names + ')' : names;
    });
    if (query) labels.push('“' + query + '”');
    resultCount.textContent = count;
    criteria.textContent = labels.join(' + ') || hint;
    reset.hidden = !labels.length;
    root.querySelector('.paper-empty').hidden = count !== 0;
  }

  function clearFilters() {
    Object.values(selected).forEach(values => values.clear());
    search.value = '';
    update();
  }

  reset.addEventListener('click', clearFilters);
  buttons.forEach(button => button.addEventListener('click', () => {
    const { group, filter } = button.dataset;
    if (filter === 'all') return clearFilters();
    if (conferenceGroups.includes(group)) journalGroups.forEach(name => selected[name].clear());
    if (journalGroups.includes(group)) conferenceGroups.forEach(name => selected[name].clear());
    const values = selected[group];
    if (values.has(filter)) values.delete(filter);
    else values.add(filter);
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
})();
