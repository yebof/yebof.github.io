const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('assets/js/analytics.js', 'utf8');

// In-memory fixture only. No script is fetched and no data leaves these tests.
const fixtureId = 'G-UNITTEST';
function harness(host = 'yebof.github.io', id = fixtureId) {
  const scripts = [], listeners = [];
  const window = { location: { hostname: host, href: `https://${host}/publications/` } };
  const document = {
    currentScript: { dataset: { measurementId: id, allowedHosts: 'yebof.github.io,fengyebo.com,www.fengyebo.com' } },
    head: { appendChild: script => scripts.push(script) },
    createElement: () => ({}),
    addEventListener: (type, fn) => listeners.push({ type, fn })
  };
  const context = vm.createContext({ window, document, URL });
  const run = () => vm.runInContext(source, context);
  run();
  return { window, scripts, listeners, run };
}
function click(h, href, options = {}) {
  const link = { href, textContent: 'PDF', id: '', className: 'btn', getAttribute: () => null };
  h.listeners[0].fn({
    button: 0, defaultPrevented: false,
    target: { closest: () => link }, ...options
  });
}
function downloads(h) {
  return h.window.dataLayer.filter(x => x[0] === 'event');
}

test('all three hosts share one automatic pageview config, even if initialized twice', () => {
  for (const host of ['yebof.github.io', 'fengyebo.com', 'www.fengyebo.com']) {
    const h = harness(host);
    h.run();
    assert.equal(h.scripts.length, 1);
    assert.equal(h.listeners.length, 1);
    assert.deepEqual(Array.from(h.window.dataLayer, x => x[0]), ['js', 'config']);
    assert.equal(h.window.dataLayer[1][1], fixtureId);
    assert.equal(h.window.dataLayer[1].length, 2); // Do not force canonical as page_location.
  }
});
test('no tracking on preview hosts or without a valid ID', () => {
  for (const h of [harness('localhost'), harness('preview.example'), harness('yebof.github.io', ''), harness('yebof.github.io', 'UA-123')]) {
    assert.equal(h.scripts.length, 0);
    assert.equal(h.listeners.length, 0);
    assert.equal(h.window.dataLayer, undefined);
  }
});
test('ordinary PDFs, CVs, and supported extensions are left to enhanced measurement', () => {
  const h = harness();
  for (const path of ['/assets/pdf/paper.pdf', '/assets/pdf/cv.PDF?v=2#page=1', 'https://arxiv.org/pdf/2611.31806.pdf', '/slides.pptx']) click(h, path);
  assert.equal(downloads(h).length, 0);
});
test('extensionless arXiv PDFs emit one file_download with link details', () => {
  const h = harness('fengyebo.com');
  click(h, 'https://arxiv.org/pdf/2611.31806');
  assert.equal(downloads(h).length, 1);
  const event = downloads(h)[0];
  assert.equal(event[1], 'file_download');
  assert.equal(event[2].link_url, 'https://arxiv.org/pdf/2611.31806');
  assert.equal(event[2].file_name, '/pdf/2611.31806');
  assert.equal(event[2].file_extension, 'pdf');
  assert.equal(event[2].send_to, fixtureId);
});
test('unmarked links, cancelled clicks and non-web URLs do not generate downloads', () => {
  const h = harness();
  click(h, 'https://arxiv.org/pdf/2611.31806', { defaultPrevented: true });
  click(h, 'https://arxiv.org/pdf/2611.31806', { target: { closest: () => null } });
  click(h, 'mailto:someone@example.com');
  assert.equal(downloads(h).length, 0);
});
