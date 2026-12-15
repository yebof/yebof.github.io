(() => {
  const root = document.querySelector('.paper-list');
  const buttons = root.querySelectorAll('[data-filter]');
  const search = root.querySelector('input');
  const sort = root.querySelector('select');
  const list = root.querySelector('ol');
  const rows = Array.from(list.children, row => ({
    row,
    tags: row.dataset.tags.split(/\s+/),
    text: row.textContent.toLowerCase()
  }));
  const conferenceGroups = ['CORE', 'EI'];
  const journalGroups = ['WoS', 'CAS', 'JCR'];
  const venueGroups = [...conferenceGroups, ...journalGroups];
  const selected = Object.fromEntries(['grade', 'role', ...venueGroups].map(name => [name, new Set()]));
  const extraLabel = root.querySelector('.venue-filters summary span');
  const defaultLabel = extraLabel.textContent;
  const resultCount = root.querySelector('.paper-count strong');
  const criteria = root.querySelector('.paper-criteria');
  const hint = criteria.textContent;
  const reset = root.querySelector('.paper-reset');

  function filterLabel(tag) {
    if (tag === 'first') return 'First / co-first';
    if (tag === 'corresponding') return 'Corresponding';
    if (selected.grade.has(tag)) return 'CCF ' + tag;
    return tag.replace(/-/g, ' ');
  }

  function update() {
    const query = search.value.trim();
    const terms = query.toLowerCase().split(/\s+/);
    const groups = Object.values(selected).filter(group => group.size);
    const extra = venueGroups.flatMap(name => Array.from(selected[name]));
    extraLabel.textContent = extra.length ? extra.map(filterLabel).join(' · ') : defaultLabel;
    buttons.forEach(button => {
      const { group, filter } = button.dataset;
      const active = filter === 'all' ? !groups.length && !query : selected[group].has(filter);
      button.setAttribute('aria-pressed', active);
    });
    let count = 0;
    for (const { row, tags, text } of rows) {
      const matches = groups.every(group => tags.some(tag => group.has(tag))) &&
        terms.every(term => text.includes(term));
      row.hidden = !matches;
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
  sort.addEventListener('change', () => {
    const ordered = sort.value === 'desc' ? rows : rows.slice().reverse();
    ordered.forEach(({ row }) => list.appendChild(row));
  });
  update();
})();
