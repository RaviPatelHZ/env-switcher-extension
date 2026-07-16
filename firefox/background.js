// background.js — Firefox background event page for badge updates & tab change detection
//
// Firefox note: this file runs as a non-persistent background *script* (see
// manifest `background.scripts`). Firefox exposes the promise-based `browser.*`
// namespace natively, so we use it directly here. The `chrome.*` alias in
// Firefox is callback-only, which is why we avoid it for awaited calls.

const DEFAULT_SETTINGS = {
  openInNewTab: false,
  preserveQueryParams: true,
  preserveHash: true,
  showBadge: true,
  theme: 'dark',
  notifications: true,
  guardBanner: true,
  guardConfirm: true
};

async function getProjects() {
  const data = await browser.storage.sync.get('projects');
  return data.projects || [];
}

async function getSettings() {
  const data = await browser.storage.sync.get('settings');
  return { ...DEFAULT_SETTINGS, ...(data.settings || {}) };
}

async function findProjectByDomain(hostname, port) {
  const projects = await getProjects();
  const hostWithPort = port && port !== '443' && port !== '80'
    ? `${hostname}:${port}`
    : hostname;

  for (const project of projects) {
    for (let i = 0; i < project.environments.length; i++) {
      const env = project.environments[i];
      let envDomain = env.domain.replace(/^https?:\/\//, '').replace(/\/+$/, '');
      if (envDomain === hostWithPort || envDomain === hostname) {
        return { project, environment: env, envIndex: i };
      }
    }
  }
  return null;
}

async function updateBadge(tabId, url) {
  const settings = await getSettings();

  if (!settings.showBadge || !url) {
    await browser.action.setBadgeText({ tabId, text: '' });
    return;
  }

  try {
    const urlObj = new URL(url);
    const match = await findProjectByDomain(urlObj.hostname, urlObj.port);

    if (match) {
      const envName = match.environment.name;
      const badgeText = envName.length > 4 ? envName.slice(0, 4).toUpperCase() : envName.toUpperCase();
      const badgeColor = match.environment.color || '#22d3ee';

      await browser.action.setBadgeText({ tabId, text: badgeText });
      await browser.action.setBadgeBackgroundColor({ tabId, color: badgeColor });
      // setBadgeTextColor is supported in Firefox; guard in case an older
      // build lacks it so a failure here never breaks the badge text/colour.
      try {
        await browser.action.setBadgeTextColor({ tabId, color: '#ffffff' });
      } catch { /* older Firefox — ignore */ }
    } else {
      await browser.action.setBadgeText({ tabId, text: '' });
    }
  } catch {
    await browser.action.setBadgeText({ tabId, text: '' });
  }
}

// ── Production / guard card ─────────────────────────────

// Injected into the page (runs in the content-script isolated world).
// Renders a draggable floating warning card that marks a guarded environment.
// This runs in a content-script context in both Chrome and Firefox, where the
// callback-style `chrome.storage` API is available in both browsers — so we
// intentionally use `chrome.*` with callbacks here for cross-browser parity.
function renderGuardCard(opts) {
  const ID = '__env_switcher_guard_pill__';
  const POS_KEY = 'guardPillPos'; // stored in the extension's storage.local
  document.getElementById(ID)?.remove();
  if (!opts) return; // opts === null → just clear

  const color = opts.color || '#ef4444';

  // Floating warning card: hazard-striped top edge, big icon, env + project
  const pill = document.createElement('div');
  pill.id = ID;
  pill.title = 'Guarded environment — drag to move';
  Object.assign(pill.style, {
    position: 'fixed', top: '16px', right: '16px', left: 'auto',
    zIndex: '2147483647',
    width: '208px', boxSizing: 'border-box',
    background: '#15181d', color: '#fff',
    borderRadius: '12px', border: `2px solid ${color}`,
    boxShadow: '0 10px 30px rgba(0,0,0,0.5)',
    font: '600 13px/1.3 system-ui, -apple-system, sans-serif',
    cursor: 'grab', userSelect: 'none', overflow: 'hidden'
  });

  // Hazard-striped top edge
  const stripe = document.createElement('div');
  Object.assign(stripe.style, {
    height: '8px',
    backgroundImage: `repeating-linear-gradient(45deg, ${color} 0 10px, #15181d 10px 20px)`
  });
  pill.appendChild(stripe);

  const body = document.createElement('div');
  Object.assign(body.style, { padding: '12px 14px' });

  const titleRow = document.createElement('div');
  Object.assign(titleRow.style, { display: 'flex', alignItems: 'center', gap: '8px' });

  const icon = document.createElement('span');
  icon.textContent = '⚠';
  Object.assign(icon.style, { fontSize: '20px', lineHeight: '1' });

  const env = document.createElement('span');
  env.textContent = (opts.envName || '').toUpperCase();
  Object.assign(env.style, {
    fontSize: '14px', fontWeight: '700', letterSpacing: '0.06em', color
  });

  const close = document.createElement('button');
  close.textContent = '✕';
  close.title = 'Dismiss (reappears on reload)';
  Object.assign(close.style, {
    marginLeft: 'auto', background: 'transparent', border: 'none',
    color: '#9aa4b2', cursor: 'pointer', fontSize: '14px', lineHeight: '1',
    padding: '2px 4px', borderRadius: '4px', flexShrink: '0'
  });
  // Don't let a click on ✕ start a drag; just remove the card
  close.addEventListener('mousedown', (e) => e.stopPropagation());
  close.addEventListener('click', (e) => {
    e.stopPropagation();
    pill.remove();
  });

  titleRow.appendChild(icon);
  titleRow.appendChild(env);
  titleRow.appendChild(close);
  body.appendChild(titleRow);

  if (opts.projName) {
    const proj = document.createElement('div');
    proj.textContent = opts.projName;
    Object.assign(proj.style, {
      marginTop: '4px', fontSize: '11px', fontWeight: '500', color: '#9aa4b2',
      whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'
    });
    body.appendChild(proj);
  }

  pill.appendChild(body);

  // Restore a previously dragged position from the extension's own storage
  // (content scripts can access storage; never touches the page's storage)
  try {
    chrome.storage?.local?.get(POS_KEY, (data) => {
      const saved = data && data[POS_KEY];
      if (saved && Number.isFinite(saved.left) && Number.isFinite(saved.top)) {
        pill.style.left = saved.left + 'px';
        pill.style.top = saved.top + 'px';
        pill.style.right = 'auto';
      }
    });
  } catch { /* storage unavailable — keep default position */ }

  // Drag handling — listeners attach only while dragging to avoid leaks
  let offsetX = 0, offsetY = 0, moved = false;

  const onMove = (e) => {
    moved = true;
    let x = Math.max(0, Math.min(e.clientX - offsetX, window.innerWidth - pill.offsetWidth));
    let y = Math.max(0, Math.min(e.clientY - offsetY, window.innerHeight - pill.offsetHeight));
    pill.style.left = x + 'px';
    pill.style.top = y + 'px';
  };

  const onUp = () => {
    document.removeEventListener('mousemove', onMove);
    document.removeEventListener('mouseup', onUp);
    pill.style.cursor = 'grab';
    if (moved) {
      try {
        chrome.storage?.local?.set({
          [POS_KEY]: {
            left: parseFloat(pill.style.left),
            top: parseFloat(pill.style.top)
          }
        });
      } catch { /* ignore */ }
    }
  };

  pill.addEventListener('mousedown', (e) => {
    moved = false;
    const rect = pill.getBoundingClientRect();
    offsetX = e.clientX - rect.left;
    offsetY = e.clientY - rect.top;
    pill.style.right = 'auto';
    pill.style.cursor = 'grabbing';
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
    e.preventDefault();
  });

  document.documentElement.appendChild(pill);
}

async function applyGuard(tabId, url) {
  const settings = await getSettings();
  if (!settings.guardBanner || !url || !/^https?:/.test(url)) return;

  try {
    const urlObj = new URL(url);
    const match = await findProjectByDomain(urlObj.hostname, urlObj.port);
    if (!match || !match.environment.guard) return;

    await browser.scripting.executeScript({
      target: { tabId },
      func: renderGuardCard,
      args: [{
        envName: match.environment.name,
        projName: match.project.name,
        color: match.environment.color || '#ef4444'
      }]
    });
  } catch { /* restricted page or no host access — ignore */ }
}

async function refreshTab(tabId, url) {
  await updateBadge(tabId, url);
  await applyGuard(tabId, url);
}

// Update badge + guard when tab is activated
browser.tabs.onActivated.addListener(async (activeInfo) => {
  try {
    const tab = await browser.tabs.get(activeInfo.tabId);
    await refreshTab(activeInfo.tabId, tab.url);
  } catch { /* ignore */ }
});

// Update badge + guard when tab URL changes / finishes loading
browser.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.url || changeInfo.status === 'complete') {
    await refreshTab(tabId, tab.url);
  }
});

// Re-check when storage changes (user edited projects)
browser.storage.onChanged.addListener(async () => {
  try {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    if (tab) await refreshTab(tab.id, tab.url);
  } catch { /* ignore */ }
});
