/* Review Radar — popup. Talks to the content script on the active tab. */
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

const BANDS = [
  { key: 'human',   label: 'Likely human',   color: '#16a34a' },
  { key: 'unclear', label: 'Uncertain',      color: '#b45309' },
  { key: 'likely',  label: 'Likely AI',      color: '#c2410c' },
  { key: 'very',    label: 'Very likely AI', color: '#b91c1c' }
];

const $ = (id) => document.getElementById(id);

function activeTab() {
  return new Promise((res) => chrome.tabs.query({ active: true, currentWindow: true }, (t) => res(t[0])));
}

function send(tabId, msg) {
  return new Promise((res) => {
    try {
      chrome.tabs.sendMessage(tabId, msg, (r) => {
        void chrome.runtime.lastError; // content script absent on this page
        res(r || null);
      });
    } catch (e) { res(null); }
  });
}

function getSettings() {
  return new Promise((res) => chrome.storage.sync.get(DEFAULTS, (s) => res(Object.assign({}, DEFAULTS, s || {}))));
}

function setSettings(patch) {
  return new Promise((res) => chrome.storage.sync.set(patch, res));
}

function renderSummary(summary) {
  if (!summary || !summary.total) {
    $('results').hidden = true;
    $('empty').hidden = false;
    $('empty').textContent = 'No reviews found on this page yet.';
    return;
  }
  $('results').hidden = false;
  $('empty').hidden = true;

  $('pct').textContent = summary.analyzed ? summary.pctFlagged + '%' : '—';
  $('pct').style.color = summary.verdictColor;
  $('sub').textContent = summary.analyzed
    ? `${summary.flagged} of ${summary.analyzed} flagged as likely AI`
    : 'no reviews long enough to score';
  $('verdict').textContent = summary.verdict;
  $('verdict').style.color = summary.verdictColor;

  const stack = $('stack');
  stack.textContent = '';
  const legend = $('legend');
  legend.textContent = '';

  for (const band of BANDS) {
    const n = summary.counts[band.key] || 0;
    if (n && summary.analyzed) {
      const seg = document.createElement('i');
      seg.style.width = (n / summary.analyzed) * 100 + '%';
      seg.style.background = band.color;
      seg.title = `${n} ${band.label}`;
      stack.appendChild(seg);
    }
    const row = document.createElement('div');
    const sw = document.createElement('em');
    sw.style.background = band.color;
    row.appendChild(sw);
    row.appendChild(document.createTextNode(band.label));
    const b = document.createElement('b');
    b.textContent = String(n);
    row.appendChild(b);
    legend.appendChild(row);
  }
}

async function refresh() {
  const settings = await getSettings();
  $('enabled').checked = settings.enabled;
  $('threshold').value = settings.flagThreshold;
  $('thresholdVal').textContent = settings.flagThreshold;
  $('crossReview').checked = settings.crossReview;
  $('showSummary').checked = settings.showSummary;

  const tab = await activeTab();
  if (!tab || !tab.id) return;
  const state = await send(tab.id, { type: 'AIRD_GET_STATE' });
  if (!state) {
    $('results').hidden = true;
    $('empty').hidden = false;
    $('empty').textContent = 'Review Radar does not run on this page. Open a product page on a supported shopping site.';
    return;
  }
  renderSummary(state.summary);
}

async function pushSettings(patch) {
  await setSettings(patch);
  const tab = await activeTab();
  if (tab && tab.id) {
    const r = await send(tab.id, { type: 'AIRD_SETTINGS_CHANGED' });
    if (r && r.summary) renderSummary(r.summary);
    else if (r && r.disabled) {
      $('results').hidden = true;
      $('empty').hidden = false;
      $('empty').textContent = 'Turned off for this page.';
    }
  }
}

$('enabled').addEventListener('change', (e) => pushSettings({ enabled: e.target.checked }));
$('crossReview').addEventListener('change', (e) => pushSettings({ crossReview: e.target.checked }));
$('showSummary').addEventListener('change', (e) => pushSettings({ showSummary: e.target.checked }));

$('threshold').addEventListener('input', (e) => { $('thresholdVal').textContent = e.target.value; });
$('threshold').addEventListener('change', (e) => pushSettings({ flagThreshold: Number(e.target.value) }));

$('rescan').addEventListener('click', async () => {
  const btn = $('rescan');
  btn.textContent = 'Scanning…';
  const tab = await activeTab();
  if (tab && tab.id) {
    const r = await send(tab.id, { type: 'AIRD_RESCAN' });
    if (r && r.summary) renderSummary(r.summary);
  }
  btn.textContent = 'Rescan page';
});

$('options').addEventListener('click', () => chrome.runtime.openOptionsPage());

refresh();
