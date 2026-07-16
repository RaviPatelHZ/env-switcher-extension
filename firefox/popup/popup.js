// popup/popup.js — Main popup logic
//
// Firefox exposes the promise-based `browser.*` namespace; Chrome exposes
// `chrome.*`. This module-scoped shim lets the same file run in both.
const browser = globalThis.browser || globalThis.chrome;

import {
  ENV_COLORS,
  generateId,
  getProjects,
  getProjectById,
  saveProject,
  deleteProject,
  getSettings,
  saveSettings,
  findProjectByDomain,
  exportData,
  importData,
  saveProjects
} from '../lib/storage.js';

import {
  parseUrl,
  switchEnvironment,
  extractDomain,
  extractProtocol
} from '../lib/url-utils.js';

// ═══════════════════════════════════════════════════════
//  State
// ═══════════════════════════════════════════════════════

let state = {
  view: 'dashboard',         // dashboard | no-match | project-list | editor | settings
  currentTab: null,           // { url, hostname, port, pathname, search, hash }
  matchedProject: null,       // project object or null
  matchedEnvIndex: -1,        // index of matched env
  editingProject: null,       // project being edited (clone)
  settings: null,
  searchQuery: '',
  emojiTarget: null           // 'editor' for project emoji
};

// ═══════════════════════════════════════════════════════
//  DOM references
// ═══════════════════════════════════════════════════════

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

const dom = {
  app:              $('#app'),
  headerTitle:      $('#header-title'),
  btnBack:          $('#btn-back'),
  btnSettings:      $('#btn-settings'),

  viewDashboard:    $('#view-dashboard'),
  viewNoMatch:      $('#view-no-match'),
  noMatchDomain:    $('#no-match-domain'),
  viewProjectList:  $('#view-project-list'),
  viewEditor:       $('#view-editor'),
  viewSettings:     $('#view-settings'),

  dashboardIcon:    $('#dashboard-icon'),
  dashboardName:    $('#dashboard-name'),
  dashboardPath:    $('#dashboard-path'),
  dashboardEnvs:    $('#dashboard-envs'),
  btnManageFromDash:$('#btn-manage-from-dash'),

  btnNewFromEmpty:  $('#btn-new-from-empty'),
  btnListFromEmpty: $('#btn-list-from-empty'),

  searchInput:      $('#search-input'),
  projectCards:     $('#project-cards'),
  btnNewProject:    $('#btn-new-project'),

  editorName:       $('#editor-name'),
  editorDefaultEnv: $('#editor-default-env'),
  btnPickEmoji:     $('#btn-pick-emoji'),
  envEditorList:    $('#env-editor-list'),
  btnAddEnv:        $('#btn-add-env'),
  btnEditorCancel:  $('#btn-editor-cancel'),
  btnEditorSave:    $('#btn-editor-save'),

  settingNewTab:    $('#setting-new-tab'),
  settingQuery:     $('#setting-query'),
  settingHash:      $('#setting-hash'),
  settingNotif:     $('#setting-notifications'),
  settingBadge:     $('#setting-badge'),
  settingTheme:     $('#setting-theme'),
  settingGuardBanner:  $('#setting-guard-banner'),
  settingGuardConfirm: $('#setting-guard-confirm'),
  btnExport:        $('#btn-export'),
  btnImport:        $('#btn-import'),
  btnClearAll:      $('#btn-clear-all'),
  btnSettingsDone:  $('#btn-settings-done'),

  toast:            $('#toast'),
  toastMsg:         $('#toast-msg'),
  emojiPicker:      $('#emoji-picker')
};

// ═══════════════════════════════════════════════════════
//  Init
// ═══════════════════════════════════════════════════════

async function init() {
  state.settings = await getSettings();
  applyTheme();

  // Get current tab info
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (tab && tab.url) {
    const parsed = parseUrl(tab.url);
    if (parsed) {
      state.currentTab = { url: tab.url, ...parsed };
    }
  }

  // Try to match current domain to a project
  if (state.currentTab) {
    const match = await findProjectByDomain(state.currentTab.hostname, state.currentTab.port);
    if (match) {
      state.matchedProject = match.project;
      state.matchedEnvIndex = match.envIndex;
      showView('dashboard');
    } else {
      showView('no-match');
    }
  } else {
    showView('no-match');
  }

  bindEvents();
  buildEmojiPicker();
}

// ═══════════════════════════════════════════════════════
//  View Management
// ═══════════════════════════════════════════════════════

function showView(view) {
  state.view = view;
  const views = [dom.viewDashboard, dom.viewNoMatch, dom.viewProjectList, dom.viewEditor, dom.viewSettings];
  views.forEach(v => v.classList.add('hidden'));

  // Back button
  const showBack = ['project-list', 'editor', 'settings'].includes(view);
  dom.btnBack.classList.toggle('hidden', !showBack);

  // Settings button
  dom.btnSettings.classList.toggle('hidden', view === 'settings');

  switch (view) {
    case 'dashboard':
      dom.viewDashboard.classList.remove('hidden');
      dom.headerTitle.textContent = 'Env Switcher';
      renderDashboard();
      break;
    case 'no-match':
      dom.viewNoMatch.classList.remove('hidden');
      dom.headerTitle.textContent = 'Env Switcher';
      dom.noMatchDomain.textContent = state.currentTab
        ? extractDomain(state.currentTab.url)
        : 'this site';
      break;
    case 'project-list':
      dom.viewProjectList.classList.remove('hidden');
      dom.headerTitle.textContent = 'Projects';
      renderProjectList();
      setTimeout(() => dom.searchInput.focus(), 0);
      break;
    case 'editor':
      dom.viewEditor.classList.remove('hidden');
      dom.headerTitle.textContent = state.editingProject?.id ? 'Edit Project' : 'New Project';
      renderEditor();
      break;
    case 'settings':
      dom.viewSettings.classList.remove('hidden');
      dom.headerTitle.textContent = 'Settings';
      renderSettings();
      break;
  }
}

// ═══════════════════════════════════════════════════════
//  Dashboard
// ═══════════════════════════════════════════════════════

function renderDashboard() {
  const project = state.matchedProject;
  if (!project) return;

  dom.dashboardIcon.textContent = project.icon || '📁';
  dom.dashboardName.textContent = project.name;

  // Current path
  const path = state.currentTab
    ? `${state.currentTab.pathname}${state.currentTab.search}${state.currentTab.hash}`
    : '/';
  dom.dashboardPath.textContent = path;

  // Env list
  dom.dashboardEnvs.innerHTML = '';
  project.environments.forEach((env, i) => {
    const isActive = i === state.matchedEnvIndex;
    const pill = document.createElement('div');
    pill.className = `env-pill${isActive ? ' active' : ''}`;
    pill.style.setProperty('--env-color', env.color || ENV_COLORS[i % ENV_COLORS.length]);
    pill.dataset.envIndex = i;

    const portStr = env.port ? `:${env.port}` : '';
    const domainDisplay = `${env.protocol || 'https'}://${env.domain}${portStr}`;

    pill.innerHTML = `
      <span class="env-dot"></span>
      <div class="env-info">
        <div class="env-name">${escHtml(env.name)}${env.guard ? ' <span class="env-guard-mark" title="Production / guarded">⚠</span>' : ''}</div>
        <div class="env-domain">${escHtml(domainDisplay)}</div>
      </div>
      ${isActive
        ? '<span class="env-badge" style="color:var(--success);font-size:0.72rem;font-weight:600;">ACTIVE</span>'
        : '<svg class="env-arrow" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>'
      }
    `;

    if (!isActive) {
      pill.tabIndex = 0;
      pill.setAttribute('role', 'button');
      pill.addEventListener('click', () => switchToEnv(project, env, i));
      pill.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          switchToEnv(project, env, i);
        }
      });
    }

    dom.dashboardEnvs.appendChild(pill);
  });

  // Arrow-key navigation between switchable env pills
  const switchable = [...dom.dashboardEnvs.querySelectorAll('.env-pill[tabindex]')];
  dom.dashboardEnvs.onkeydown = (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const idx = switchable.indexOf(document.activeElement);
    const next = e.key === 'ArrowDown'
      ? (idx + 1) % switchable.length
      : (idx - 1 + switchable.length) % switchable.length;
    switchable[next]?.focus();
  };

  // Focus the first switchable env so the keyboard is immediately useful
  switchable[0]?.focus();
}

async function switchToEnv(project, targetEnv, targetIndex) {
  if (!state.currentTab) return;

  // Guard: confirm before navigating to a production-marked environment
  if (targetEnv.guard && state.settings.guardConfirm) {
    const ok = confirm(`⚠ "${targetEnv.name}" is marked as a production / guarded environment.\n\nSwitch to it?`);
    if (!ok) return;
  }

  const currentEnv = project.environments[state.matchedEnvIndex];
  const newUrl = switchEnvironment(state.currentTab.url, targetEnv, currentEnv, state.settings);

  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (!tab) return;

  if (state.settings.openInNewTab) {
    await browser.tabs.create({ url: newUrl });
  } else {
    await browser.tabs.update(tab.id, { url: newUrl });
  }

  if (state.settings.notifications) {
    showToast(`Switched to ${targetEnv.name}`);
    setTimeout(() => window.close(), 600);
  } else {
    window.close();
  }
}

// ═══════════════════════════════════════════════════════
//  Project List
// ═══════════════════════════════════════════════════════

async function renderProjectList() {
  const projects = await getProjects();
  const query = state.searchQuery.toLowerCase();
  const filtered = query
    ? projects.filter(p => p.name.toLowerCase().includes(query))
    : projects;

  dom.projectCards.innerHTML = '';

  if (filtered.length === 0) {
    dom.projectCards.innerHTML = `
      <div class="empty-state" style="padding:18px 0">
        <p style="font-size:0.82rem;color:var(--text-secondary);">${query ? 'No projects match your search.' : 'No projects yet.'}</p>
      </div>
    `;
    return;
  }

  filtered.forEach(project => {
    const card = document.createElement('div');
    card.className = 'project-card';
    card.dataset.id = project.id;

    const envsHtml = (project.environments || []).map((env, i) => {
      const color = env.color || ENV_COLORS[i % ENV_COLORS.length];
      return `<span class="project-card-env-dot" style="--dot-color:${color}">${escHtml(env.name)}</span>`;
    }).join('');

    card.innerHTML = `
      <span class="project-card-icon">${project.icon || '📁'}</span>
      <div class="project-card-body">
        <div class="project-card-name">${escHtml(project.name)}</div>
        <div class="project-card-envs">${envsHtml}</div>
      </div>
      <div class="project-card-actions">
        <button class="btn-icon btn-edit-project" data-id="${project.id}" title="Edit">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
        </button>
        <button class="btn-icon btn-delete-project" data-id="${project.id}" title="Delete">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
        </button>
      </div>
    `;

    // Click card body to edit
    card.addEventListener('click', (e) => {
      if (e.target.closest('.btn-edit-project') || e.target.closest('.btn-delete-project')) return;
      openEditor(project);
    });

    dom.projectCards.appendChild(card);
  });

  // Attach edit/delete handlers
  dom.projectCards.querySelectorAll('.btn-edit-project').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const project = await getProjectById(btn.dataset.id);
      if (project) openEditor(project);
    });
  });

  dom.projectCards.querySelectorAll('.btn-delete-project').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (confirm('Delete this project?')) {
        await deleteProject(btn.dataset.id);
        showToast('Project deleted');
        renderProjectList();
      }
    });
  });
}

// ═══════════════════════════════════════════════════════
//  Project Editor
// ═══════════════════════════════════════════════════════

function openEditor(project) {
  if (project) {
    state.editingProject = JSON.parse(JSON.stringify(project)); // deep clone
  } else {
    // New project — prefill with current domain if available
    state.editingProject = {
      id: '',
      name: '',
      icon: '📁',
      defaultEnvIndex: 0,
      environments: [
        {
          name: 'Dev',
          domain: state.currentTab ? state.currentTab.hostname : '',
          protocol: state.currentTab ? state.currentTab.protocol : 'https',
          port: state.currentTab ? state.currentTab.port : '',
          pathPrefix: '',
          color: ENV_COLORS[0]
        }
      ]
    };
  }
  showView('editor');
}

function renderEditor() {
  const proj = state.editingProject;
  if (!proj) return;

  dom.editorName.value = proj.name;
  dom.btnPickEmoji.textContent = proj.icon || '📁';

  renderEnvEditorList();
  updateDefaultEnvSelect();
}

function renderEnvEditorList() {
  const proj = state.editingProject;
  dom.envEditorList.innerHTML = '';

  proj.environments.forEach((env, i) => {
    const row = document.createElement('div');
    row.className = 'env-editor-row';
    row.dataset.envIndex = i;

    const color = env.color || ENV_COLORS[i % ENV_COLORS.length];

    row.innerHTML = `
      <div class="env-editor-row-header">
        <div class="env-color-swatch" style="background:${color}" data-env-index="${i}" title="Change color"></div>
        <button class="btn-remove-env" data-env-index="${i}" title="Remove environment">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>
      <div class="env-editor-fields">
        <input type="text" class="form-input env-field-name" placeholder="Name (e.g. Dev)" value="${escAttr(env.name)}" data-env-index="${i}" data-field="name">
        <select class="form-select env-field-protocol" data-env-index="${i}" data-field="protocol">
          <option value="https"${env.protocol === 'https' ? ' selected' : ''}>https</option>
          <option value="http"${env.protocol === 'http' ? ' selected' : ''}>http</option>
        </select>
        <div class="env-editor-domain-row">
          <input type="text" class="form-input env-field-domain" placeholder="Domain (e.g. dev.myapp.com)" value="${escAttr(env.domain)}" data-env-index="${i}" data-field="domain">
          <button class="btn btn-sm btn-secondary btn-use-current" data-env-index="${i}" title="Use current tab's domain">📍 Use Current</button>
        </div>
        <div class="env-editor-extras">
          <input type="text" class="form-input env-field-port" placeholder="Port (optional)" value="${escAttr(env.port || '')}" data-env-index="${i}" data-field="port">
          <input type="text" class="form-input env-field-prefix" placeholder="Path prefix (optional)" value="${escAttr(env.pathPrefix || '')}" data-env-index="${i}" data-field="pathPrefix">
        </div>
        <label class="env-guard-toggle">
          <input type="checkbox" class="env-field-guard" data-env-index="${i}" data-field="guard"${env.guard ? ' checked' : ''}>
          <span>⚠ Mark as production (guard)</span>
        </label>
      </div>
    `;

    dom.envEditorList.appendChild(row);
  });

  // Bind field change events
  dom.envEditorList.querySelectorAll('.form-input, .form-select').forEach(input => {
    input.addEventListener('input', (e) => {
      const idx = parseInt(e.target.dataset.envIndex);
      const field = e.target.dataset.field;
      if (field && proj.environments[idx] !== undefined) {
        proj.environments[idx][field] = e.target.value;
      }
    });
  });

  // Guard checkbox (boolean field)
  dom.envEditorList.querySelectorAll('.env-field-guard').forEach(box => {
    box.addEventListener('change', (e) => {
      const idx = parseInt(e.target.dataset.envIndex);
      if (proj.environments[idx] !== undefined) {
        proj.environments[idx].guard = e.target.checked;
      }
    });
  });

  // Use current domain buttons
  dom.envEditorList.querySelectorAll('.btn-use-current').forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = parseInt(btn.dataset.envIndex);
      if (state.currentTab) {
        proj.environments[idx].domain = state.currentTab.hostname;
        proj.environments[idx].protocol = state.currentTab.protocol;
        proj.environments[idx].port = state.currentTab.port;
        renderEnvEditorList();
        showToast('Domain filled from current tab');
      } else {
        showToast('No active tab detected');
      }
    });
  });

  // Remove env buttons
  dom.envEditorList.querySelectorAll('.btn-remove-env').forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = parseInt(btn.dataset.envIndex);
      if (proj.environments.length <= 1) {
        showToast('Need at least one environment');
        return;
      }
      proj.environments.splice(idx, 1);
      renderEnvEditorList();
      updateDefaultEnvSelect();
    });
  });

  // Color swatches
  dom.envEditorList.querySelectorAll('.env-color-swatch').forEach(swatch => {
    swatch.addEventListener('click', (e) => {
      e.stopPropagation();
      const idx = parseInt(swatch.dataset.envIndex);
      showColorPicker(swatch, idx);
    });
  });
}

function updateDefaultEnvSelect() {
  const proj = state.editingProject;
  const sel = dom.editorDefaultEnv;
  sel.innerHTML = '';

  proj.environments.forEach((env, i) => {
    const opt = document.createElement('option');
    opt.value = i;
    opt.textContent = env.name || `Environment ${i + 1}`;
    if (i === (proj.defaultEnvIndex || 0)) opt.selected = true;
    sel.appendChild(opt);
  });
}

function showColorPicker(anchorEl, envIndex) {
  // Remove existing
  document.querySelectorAll('.color-picker-popover').forEach(p => p.remove());

  const popover = document.createElement('div');
  popover.className = 'color-picker-popover';

  ENV_COLORS.forEach(color => {
    const btn = document.createElement('button');
    btn.style.background = color;
    if (state.editingProject.environments[envIndex].color === color) {
      btn.classList.add('selected');
    }
    btn.addEventListener('click', () => {
      state.editingProject.environments[envIndex].color = color;
      popover.remove();
      renderEnvEditorList();
    });
    popover.appendChild(btn);
  });

  // Custom color (native picker)
  const current = state.editingProject.environments[envIndex].color || '';
  const custom = document.createElement('label');
  custom.className = 'color-picker-custom';
  custom.title = 'Custom color';
  if (!ENV_COLORS.includes(current)) custom.classList.add('selected');

  const input = document.createElement('input');
  input.type = 'color';
  input.value = /^#[0-9a-f]{6}$/i.test(current) ? current : '#22d3ee';
  // Update live while picking; commit (re-render) when the dialog closes
  input.addEventListener('input', (e) => {
    state.editingProject.environments[envIndex].color = e.target.value;
  });
  input.addEventListener('change', () => {
    popover.remove();
    renderEnvEditorList();
  });

  custom.appendChild(input);
  popover.appendChild(custom);

  anchorEl.parentElement.style.position = 'relative';
  anchorEl.parentElement.appendChild(popover);

  // Close on outside click
  setTimeout(() => {
    const handler = (e) => {
      if (!popover.contains(e.target)) {
        popover.remove();
        document.removeEventListener('click', handler);
      }
    };
    document.addEventListener('click', handler);
  }, 0);
}

async function saveEditorProject() {
  const proj = state.editingProject;
  proj.name = dom.editorName.value.trim();
  proj.defaultEnvIndex = parseInt(dom.editorDefaultEnv.value) || 0;

  if (!proj.name) {
    showToast('Project name is required');
    return;
  }

  const validEnvs = proj.environments.filter(e => e.name.trim() && e.domain.trim());
  if (validEnvs.length === 0) {
    showToast('Add at least one environment with name & domain');
    return;
  }

  proj.environments = validEnvs.map((e, i) => ({
    ...e,
    name: e.name.trim(),
    domain: e.domain.trim().replace(/^https?:\/\//, '').replace(/\/+$/, ''),
    color: e.color || ENV_COLORS[i % ENV_COLORS.length]
  }));

  await saveProject(proj);
  showToast(proj.id ? 'Project updated' : 'Project created');

  // Refresh match
  if (state.currentTab) {
    const match = await findProjectByDomain(state.currentTab.hostname, state.currentTab.port);
    if (match) {
      state.matchedProject = match.project;
      state.matchedEnvIndex = match.envIndex;
      showView('dashboard');
      return;
    }
  }
  showView('project-list');
}

// ═══════════════════════════════════════════════════════
//  Settings
// ═══════════════════════════════════════════════════════

function renderSettings() {
  const s = state.settings;
  dom.settingNewTab.checked = s.openInNewTab;
  dom.settingQuery.checked = s.preserveQueryParams;
  dom.settingHash.checked = s.preserveHash;
  dom.settingNotif.checked = s.notifications;
  dom.settingBadge.checked = s.showBadge;
  dom.settingTheme.checked = s.theme === 'dark';
  dom.settingGuardBanner.checked = s.guardBanner;
  dom.settingGuardConfirm.checked = s.guardConfirm;
}

async function saveCurrentSettings() {
  state.settings = {
    openInNewTab: dom.settingNewTab.checked,
    preserveQueryParams: dom.settingQuery.checked,
    preserveHash: dom.settingHash.checked,
    notifications: dom.settingNotif.checked,
    showBadge: dom.settingBadge.checked,
    theme: dom.settingTheme.checked ? 'dark' : 'light',
    guardBanner: dom.settingGuardBanner.checked,
    guardConfirm: dom.settingGuardConfirm.checked
  };
  await saveSettings(state.settings);
  applyTheme();
}

function applyTheme() {
  if (state.settings.theme === 'light') {
    dom.app.classList.add('light');
  } else {
    dom.app.classList.remove('light');
  }
}

// ═══════════════════════════════════════════════════════
//  Emoji Picker
// ═══════════════════════════════════════════════════════

const PROJECT_EMOJIS = [
  '📁','📂','🌐','🚀','⚡','🔥','💎','🎯',
  '🔧','🛠️','📦','🏗️','🧪','🔬','📊','📈',
  '🎨','🖥️','📱','🗄️','☁️','🌍','🔒','🔑',
  '🏢','🏠','🎮','🤖','💡','⭐','🌟','✨'
];

function buildEmojiPicker() {
  dom.emojiPicker.innerHTML = '';
  PROJECT_EMOJIS.forEach(emoji => {
    const btn = document.createElement('button');
    btn.textContent = emoji;
    btn.addEventListener('click', () => {
      if (state.editingProject) {
        state.editingProject.icon = emoji;
        dom.btnPickEmoji.textContent = emoji;
      }
      dom.emojiPicker.classList.add('hidden');
    });
    dom.emojiPicker.appendChild(btn);
  });
}

// ═══════════════════════════════════════════════════════
//  Toast
// ═══════════════════════════════════════════════════════

let toastTimeout;
function showToast(msg) {
  clearTimeout(toastTimeout);
  dom.toastMsg.textContent = msg;
  dom.toast.classList.remove('hidden');
  requestAnimationFrame(() => dom.toast.classList.add('show'));
  toastTimeout = setTimeout(() => {
    dom.toast.classList.remove('show');
    setTimeout(() => dom.toast.classList.add('hidden'), 300);
  }, 2000);
}

// ═══════════════════════════════════════════════════════
//  Event Bindings
// ═══════════════════════════════════════════════════════

function bindEvents() {
  // Navigation
  dom.btnBack.addEventListener('click', () => {
    if (state.view === 'editor') {
      showView('project-list');
    } else if (state.view === 'settings') {
      // Go back to wherever makes sense
      if (state.matchedProject) showView('dashboard');
      else showView('project-list');
    } else if (state.view === 'project-list') {
      if (state.matchedProject) showView('dashboard');
      else showView('no-match');
    }
  });

  dom.btnSettings.addEventListener('click', () => showView('settings'));
  dom.btnManageFromDash.addEventListener('click', () => showView('project-list'));
  dom.btnNewFromEmpty.addEventListener('click', () => openEditor(null));
  dom.btnListFromEmpty.addEventListener('click', () => showView('project-list'));
  dom.btnNewProject.addEventListener('click', () => openEditor(null));

  // Editor
  dom.btnAddEnv.addEventListener('click', () => {
    const proj = state.editingProject;
    const nextColor = ENV_COLORS[proj.environments.length % ENV_COLORS.length];
    proj.environments.push({
      name: '',
      domain: '',
      protocol: 'https',
      port: '',
      pathPrefix: '',
      color: nextColor
    });
    renderEnvEditorList();
    updateDefaultEnvSelect();

    // Scroll to new row
    const list = dom.envEditorList;
    list.scrollTop = list.scrollHeight;
  });

  dom.btnEditorCancel.addEventListener('click', () => {
    state.editingProject = null;
    showView('project-list');
  });

  dom.btnEditorSave.addEventListener('click', saveEditorProject);

  // Emoji picker
  dom.btnPickEmoji.addEventListener('click', (e) => {
    e.stopPropagation();
    dom.emojiPicker.classList.toggle('hidden');
  });

  // Close emoji picker on outside click
  document.addEventListener('click', (e) => {
    if (!dom.emojiPicker.contains(e.target) && e.target !== dom.btnPickEmoji) {
      dom.emojiPicker.classList.add('hidden');
    }
  });

  // Search
  dom.searchInput.addEventListener('input', () => {
    state.searchQuery = dom.searchInput.value;
    renderProjectList();
  });

  // Settings toggles — save on change
  [dom.settingNewTab, dom.settingQuery, dom.settingHash, dom.settingNotif, dom.settingBadge, dom.settingTheme, dom.settingGuardBanner, dom.settingGuardConfirm].forEach(toggle => {
    toggle.addEventListener('change', saveCurrentSettings);
  });

  dom.btnSettingsDone.addEventListener('click', () => {
    if (state.matchedProject) showView('dashboard');
    else showView('no-match');
  });

  // Export
  dom.btnExport.addEventListener('click', async () => {
    const json = await exportData();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `env-switcher-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported successfully');
  });

  // Import
  dom.btnImport.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const result = await importData(text);
      showToast(`Imported ${result.projectCount} project(s)`);
      e.target.value = '';
      renderProjectList();
    } catch (err) {
      showToast('Invalid JSON file');
    }
  });

  // Clear all data
  dom.btnClearAll.addEventListener('click', async () => {
    if (confirm('Delete ALL projects and reset settings? This cannot be undone.')) {
      await saveProjects([]);
      await saveSettings({});
      state.settings = await getSettings();
      state.matchedProject = null;
      state.matchedEnvIndex = -1;
      applyTheme();
      showToast('All data cleared');
      showView('no-match');
    }
  });
}

// ═══════════════════════════════════════════════════════
//  Helpers
// ═══════════════════════════════════════════════════════

function escHtml(str) {
  const div = document.createElement('div');
  div.textContent = str || '';
  return div.innerHTML;
}

function escAttr(str) {
  return (str || '').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// ═══════════════════════════════════════════════════════
//  Boot
// ═══════════════════════════════════════════════════════

init();
