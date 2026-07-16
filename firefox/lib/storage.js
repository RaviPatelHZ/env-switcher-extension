// lib/storage.js — CRUD for projects & settings using storage.sync
//
// Firefox exposes the promise-based `browser.*` namespace; Chrome exposes
// `chrome.*` (which also returns promises in MV3). This module-scoped shim lets
// the same file run in both browsers. (Safe here because ES modules have their
// own scope — no clash with Firefox's global `browser`.)
const browser = globalThis.browser || globalThis.chrome;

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

const ENV_COLORS = [
  '#22d3ee', // cyan
  '#a78bfa', // violet
  '#f472b6', // pink
  '#34d399', // emerald
  '#fbbf24', // amber
  '#fb923c', // orange
  '#60a5fa', // blue
  '#e879f9', // fuchsia
];

function generateId() {
  return crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2);
}

// ── Projects ────────────────────────────────────────────

async function getProjects() {
  const data = await browser.storage.sync.get('projects');
  return data.projects || [];
}

async function saveProjects(projects) {
  await browser.storage.sync.set({ projects });
}

async function getProjectById(id) {
  const projects = await getProjects();
  return projects.find(p => p.id === id) || null;
}

async function saveProject(project) {
  const projects = await getProjects();
  const now = new Date().toISOString();

  if (project.id) {
    // Update
    const idx = projects.findIndex(p => p.id === project.id);
    if (idx !== -1) {
      projects[idx] = { ...projects[idx], ...project, updatedAt: now };
    } else {
      project.createdAt = now;
      project.updatedAt = now;
      projects.push(project);
    }
  } else {
    // Create
    project.id = generateId();
    project.createdAt = now;
    project.updatedAt = now;
    // Auto-assign colors to environments that don't have one
    project.environments = (project.environments || []).map((env, i) => ({
      ...env,
      color: env.color || ENV_COLORS[i % ENV_COLORS.length]
    }));
    projects.push(project);
  }

  await saveProjects(projects);
  return project;
}

async function deleteProject(id) {
  let projects = await getProjects();
  projects = projects.filter(p => p.id !== id);
  await saveProjects(projects);
}

// ── Settings ────────────────────────────────────────────

async function getSettings() {
  const data = await browser.storage.sync.get('settings');
  return { ...DEFAULT_SETTINGS, ...(data.settings || {}) };
}

async function saveSettings(settings) {
  const merged = { ...DEFAULT_SETTINGS, ...settings };
  await browser.storage.sync.set({ settings: merged });
  return merged;
}

// ── Domain Matching ─────────────────────────────────────

/**
 * Find a project whose environment matches the given domain (+ optional port).
 * Returns { project, environment, envIndex } or null.
 */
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

// ── Import / Export ─────────────────────────────────────

async function exportData() {
  const [projects, settings] = await Promise.all([getProjects(), getSettings()]);
  return JSON.stringify({ projects, settings, exportedAt: new Date().toISOString() }, null, 2);
}

async function importData(jsonString) {
  const data = JSON.parse(jsonString);
  if (data.projects) await saveProjects(data.projects);
  if (data.settings) await saveSettings(data.settings);
  return { projectCount: (data.projects || []).length };
}

export {
  DEFAULT_SETTINGS,
  ENV_COLORS,
  generateId,
  getProjects,
  saveProjects,
  getProjectById,
  saveProject,
  deleteProject,
  getSettings,
  saveSettings,
  findProjectByDomain,
  exportData,
  importData
};
