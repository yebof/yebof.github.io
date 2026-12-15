(() => {
  const root = document.querySelector('.paper-list');
  const buttons = root.querySelectorAll('[data-filter]');
  const search = root.querySelector('input');
  const sort = root.querySelector('select');
  const list = root.querySelector('ol');
  const rows = Array.from(list.children, row => ({
    row,
    tags: row.dataset.tags.split(/\s+/),
    text: (row.textContent + ' ' + row.querySelector('.paper-venue').title).toLowerCase()
  }));
  const selected = { grade: new Set(), role: new Set() };

  function update() {
    const terms = search.value.toLowerCase().trim().split(/\s+/);
    const groups = Object.values(selected).filter(group => group.size);
    buttons.forEach(button => {
      const { group, filter } = button.dataset;
      const active = filter === 'all' ? !groups.length && !search.value.trim() : selected[group].has(filter);
      button.setAttribute('aria-pressed', active);
    });
    let count = 0;
    for (const { row, tags, text } of rows) {
      const matches = groups.every(group => tags.some(tag => group.has(tag))) &&
        terms.every(term => text.includes(term));
      row.hidden = !matches;
      if (matches) count++;
    }
    root.querySelector('[role="status"]').textContent = count + ' of ' + rows.length + ' papers';
    root.querySelector('.paper-empty').hidden = count !== 0;
  }

  buttons.forEach(button => button.addEventListener('click', () => {
    const { group, filter } = button.dataset;
    if (filter === 'all') {
      Object.values(selected).forEach(values => values.clear());
      search.value = '';
    } else {
      const values = selected[group];
      if (values.has(filter)) values.delete(filter);
      else values.add(filter);
    }
    update();
  }));
  search.addEventListener('input', update);
  sort.addEventListener('change', () => {
    const ordered = sort.value === 'desc' ? rows : rows.slice().reverse();
    ordered.forEach(({ row }) => list.appendChild(row));
  });
  update();
})();
