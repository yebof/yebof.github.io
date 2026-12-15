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
  let filter = 'all';

  function update() {
    const terms = search.value.toLowerCase().trim().split(/\s+/);
    let count = 0;
    for (const { row, tags, text } of rows) {
      const matches = (filter === 'all' || tags.includes(filter)) && terms.every(term => text.includes(term));
      row.hidden = !matches;
      if (matches) count++;
    }
    root.querySelector('[role="status"]').textContent = count + ' of ' + rows.length + ' papers';
    root.querySelector('.paper-empty').hidden = count !== 0;
  }

  buttons.forEach(button => button.addEventListener('click', () => {
    filter = button.dataset.filter === filter ? 'all' : button.dataset.filter;
    buttons.forEach(item => item.setAttribute('aria-pressed', item.dataset.filter === filter));
    update();
  }));
  search.addEventListener('input', update);
  sort.addEventListener('change', () => {
    const ordered = sort.value === 'asc' ? rows : rows.slice().reverse();
    ordered.forEach(({ row }) => list.appendChild(row));
  });
  update();
})();
