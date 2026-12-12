/* Review Radar — options page. */
'use strict';

const DEFAULTS = {
  enabled: true,
  flagThreshold: 60,
  crossReview: true,
  showBadges: true,
  showSummary: true,
  autoScan: true,
  disabledSites: []
};

const SITES = [
  { host: 'amazon.com', name: 'Amazon' },
  { host: 'walmart.com', name: 'Walmart' },
  { host: 'bestbuy.com', name: 'Best Buy' },
  { host: 'target.com', name: 'Target' },
  { host: 'ebay.com', name: 'eBay' },
  { host: 'etsy.com', name: 'Etsy' },
  { host: 'flipkart.com', name: 'Flipkart' },
  { host: 'newegg.com', name: 'Newegg' }
];

const SAMPLE_AI =
  'I recently purchased this product and I must say it has exceeded my expectations. ' +
  'The build quality is top-notch, featuring a sleek design that seamlessly integrates ' +
  'into any modern living space. Setup was a breeze and took less than five minutes. ' +
  'What really sets this apart is the attention to detail — every component feels premium ' +
  'and thoughtfully engineered. Whether you\'re a seasoned professional or a casual user, ' +
  'this is a fantastic addition to your collection. Highly recommend!';

const SAMPLE_HUMAN =
  'Bought these for my son\'s dorm room. They fit the twin XL mattress fine but the corners ' +
  'are a little loose, i had to tuck them under a few times the first week. Color is more grey ' +
  'than the photo shows, more of a blue-grey. Washed twice so far, no pilling. For $24 its fine, ' +
  'wouldnt pay more than that though.';

const $ = (id) => document.getElementById(id);
const CHECKS = ['enabled', 'crossReview', 'autoScan', 'showBadges', 'showSummary'];

/* ---------------- settings load/save --------------------------------- */
function load() {
  chrome.storage.sync.get(DEFAULTS, (raw) => {
    const s = Object.assign({}, DEFAULTS, raw || {});
    CHECKS.forEach((k) => { $(k).checked = !!s[k]; });
    $('flagThreshold').value = s.flagThreshold;
    $('flagThresholdVal').textContent = s.flagThreshold;
    renderSites(s.disabledSites || []);
  });
}

function collect() {
  const disabled = Array.from(document.querySelectorAll('#sites input'))
    .filter((c) => !c.checked)
    .map((c) => c.value);
  const out = { flagThreshold: Number($('flagThreshold').value), disabledSites: disabled };
  CHECKS.forEach((k) => { out[k] = $(k).checked; });
  return out;
}

function save() {
  chrome.storage.sync.set(collect(), () => {
    $('saved').classList.add('on');
    setTimeout(() => $('saved').classList.remove('on'), 1400);
    /* Push the change to any open shopping tabs. */
    chrome.tabs.query({}, (tabs) => {
      for (const t of tabs) {
        try {
          chrome.tabs.sendMessage(t.id, { type: 'AIRD_SETTINGS_CHANGED' }, () => void chrome.runtime.lastError);
        } catch (e) { /* tab has no content script */ }
      }
    });
  });
}

function renderSites(disabled) {
  const box = $('sites');
  box.textContent = '';
  for (const s of SITES) {
    const label = document.createElement('label');
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.value = s.host;
    cb.checked = !disabled.includes(s.host);
    label.appendChild(cb);
    label.appendChild(document.createTextNode(s.name));
    box.appendChild(label);
  }
}

/* ---------------- weights table --------------------------------------- */
function renderWeights() {
  const tbody = $('weights');
  const { WEIGHTS, META } = AIRD.model;
  const rows = Object.keys(WEIGHTS).sort((a, b) => Math.abs(WEIGHTS[b]) - Math.abs(WEIGHTS[a]));
  for (const k of rows) {
    const tr = document.createElement('tr');
    const td1 = document.createElement('td');
    td1.textContent = META[k].label;
    const td2 = document.createElement('td');
    td2.textContent = META[k].up;
    const td3 = document.createElement('td');
    td3.className = 'num';
    td3.textContent = (WEIGHTS[k] > 0 ? '+' : '') + WEIGHTS[k].toFixed(2);
    td3.style.color = WEIGHTS[k] > 0 ? '#b91c1c' : '#16a34a';
    tr.append(td1, td2, td3);
    tbody.appendChild(tr);
  }
}

/* ---------------- live tester ------------------------------------------ */
function runTest() {
  const text = $('testInput').value.trim();
  const out = $('testOut');
  out.textContent = '';
  if (!text) {
    out.textContent = 'Paste some text first.';
    return;
  }
  const result = AIRD.model.score(text);
  const panel = AIRD.ui.renderPanel(result);
  panel.hidden = false;
  out.appendChild(panel);
}

/* ---------------- wiring ------------------------------------------------ */
$('flagThreshold').addEventListener('input', (e) => {
  $('flagThresholdVal').textContent = e.target.value;
});
$('save').addEventListener('click', save);
$('reset').addEventListener('click', () => {
  chrome.storage.sync.set(DEFAULTS, load);
});
$('testRun').addEventListener('click', runTest);
$('testSampleAi').addEventListener('click', () => { $('testInput').value = SAMPLE_AI; runTest(); });
$('testSampleHuman').addEventListener('click', () => { $('testInput').value = SAMPLE_HUMAN; runTest(); });

load();
renderWeights();
