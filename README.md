# Env Switcher

A browser extension (Manifest V3) that lets you instantly jump between your
**Dev, UAT, Staging, and Prod** environments — while preserving the current
page's path, query params, and hash.

Stop hand-editing URLs. Land on the same page in another environment with a
single click or `Ctrl/Cmd + Shift + E`.

## Builds

This repo ships two self-contained, directly-loadable builds — one per browser
engine. They are feature-identical; only the browser-specific plumbing differs.

| Build | Folder | Install guide |
| --- | --- | --- |
| **Chrome / Chromium** (Chrome, Edge, Brave, …) | [chrome/](chrome/) | [chrome/README.md](chrome/README.md) |
| **Firefox** | [firefox/](firefox/) | [firefox/README.md](firefox/README.md) |

There is no build step — load the relevant folder directly (Chrome: *Load
unpacked*; Firefox: *Load Temporary Add-on*). See each build's README for
details.

## Features

- **One-click switching** — swap the domain of the current tab to any environment of a project. The path (and optionally `?query` and `#hash`) come along for the ride.
- **Path prefix rewriting** — strip the current environment's path prefix and apply the target's (e.g. `/v2` → `/`), so apps served under different base paths stay in sync.
- **Auto project detection** — the popup recognizes which project/environment the active tab belongs to by matching its domain.
- **Toolbar badge** — the extension icon shows a colored badge with the current environment name (e.g. `PROD`, `UAT`) so you always know where you are.
- **Production guard** — mark risky environments as *guarded* to get:
  - a draggable, dismissible on-page warning card, and
  - an optional confirmation prompt before switching to them.
- **Projects & environments manager** — create projects, add any number of environments, pick colors and emoji, and set a default environment.
- **Import / Export** — back up or share your configuration as JSON.
- **Syncs across devices** — configuration is stored in `storage.sync`.
- **Dark theme** with a clean, compact popup UI.

## Repository structure

```
env-switcher-extension/
├── chrome/              # Chrome / Chromium (MV3) build — load unpacked
│   ├── manifest.json    #   MV3 manifest (background.service_worker)
│   ├── background.js    #   service worker: badge updates & guard card injection
│   ├── popup/           #   popup.html / popup.css / popup.js
│   ├── lib/             #   storage.js, url-utils.js
│   └── icons/
├── firefox/             # Firefox (MV3) build — load temporary add-on
│   ├── manifest.json    #   MV3 manifest (background.scripts + gecko id)
│   ├── background.js    #   background event page (browser.* namespace)
│   ├── popup/           #   popup.html / popup.css / popup.js
│   ├── lib/             #   storage.js, url-utils.js
│   └── icons/
└── README.md
```

The two builds keep the popup UI (`popup/`) and URL logic (`lib/url-utils.js`)
identical. They diverge only in the manifest and the extension-API plumbing —
Chrome uses a `service_worker` background and the `chrome.*` namespace; Firefox
uses a `scripts` background, the promise-based `browser.*` namespace, and a
`browser_specific_settings.gecko.id` (required for `storage.sync` and signing).
The full comparison is in
[firefox/README.md → What's different from the Chrome build](firefox/README.md#whats-different-from-the-chrome-build).

## Configuration

Global behavior is configurable in **Settings** (identical in both builds):

| Setting | Default | Description |
| --- | --- | --- |
| Open in new tab | off | Open the switched URL in a new tab instead of the current one |
| Preserve query params | on | Keep `?query=...` when switching |
| Preserve hash | on | Keep `#fragment` when switching |
| Notifications on switch | on | Show a toast after switching |
| Warning card on guarded sites | on | Render the draggable warning card on guarded environments |
| Confirm before guarded switch | on | Ask for confirmation before switching to a guarded env |
| Show badge on icon | on | Show the environment badge on the toolbar icon |
| Dark theme | on | Toggle dark/light theme |

## Permissions

- `activeTab`, `tabs` — read the current tab's URL and navigate it.
- `storage` — persist projects and settings (synced).
- `scripting` + `host_permissions` — inject the on-page guard warning card.

## License

MIT
