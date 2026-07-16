# Env Switcher — Chrome

The Chrome / Chromium (Manifest V3) build of **Env Switcher** — instantly jump
between your **Dev, UAT, Staging, and Prod** environments while preserving the
current page's path, query params, and hash.

Works in Chrome, Edge, Brave, and other Chromium browsers. For Firefox, see
[../firefox/README.md](../firefox/README.md).

## Features

- **One-click switching** — swap the domain of the current tab to any environment of a project. The path (and optionally `?query` and `#hash`) come along for the ride.
- **Path prefix rewriting** — strip the current environment's path prefix and apply the target's (e.g. `/v2` → `/`).
- **Auto project detection** — the popup recognizes which project/environment the active tab belongs to by matching its domain.
- **Toolbar badge** — the icon shows a colored badge with the current environment name (e.g. `PROD`, `UAT`).
- **Production guard** — mark risky environments as *guarded* for a draggable, dismissible on-page warning card and an optional confirmation prompt before switching.
- **Projects & environments manager**, **Import / Export**, **dark/light theme**.
- **Syncs across devices** via `chrome.storage.sync`.

## Installation (load unpacked)

1. Clone this repository:
   ```bash
   git clone https://github.com/RaviPatelHZ/env-switcher-extension.git
   ```
2. Open Chrome and go to `chrome://extensions`.
3. Enable **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select this `chrome/` folder.
5. Pin the extension and click its icon (or press `Ctrl/Cmd + Shift + E`) to open the popup.

## Usage

1. Open the popup and click **Manage Projects → + New Project**.
2. Name the project and add environments. For each environment set:
   - **Name** (e.g. `Dev`, `UAT`, `Prod`)
   - **Domain** (e.g. `uat.myapp.com` or `localhost:3000`)
   - Optional **protocol**, **port**, and **path prefix**
   - Optional **color** and a **guard** flag for production-like environments
3. Browse to any page of one of those environments — the popup auto-detects the
   project and lists the other environments.
4. Click an environment to switch — you land on the same path in the target.

## Configuration

Global behavior lives in **Settings**:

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

## Project structure

```
chrome/
├── manifest.json        # MV3 manifest, permissions, commands
├── background.js        # Service worker: badge updates & guard card injection
├── popup/
│   ├── popup.html       # Popup markup (dashboard, project list, editor, settings)
│   ├── popup.css        # Styles
│   └── popup.js         # Popup logic & UI wiring
├── lib/
│   ├── storage.js       # CRUD for projects & settings (chrome.storage.sync)
│   └── url-utils.js     # URL parsing, domain matching, environment switching
└── icons/               # Extension icons (16 / 48 / 128)
```

## Permissions

- `activeTab`, `tabs` — read the current tab's URL and navigate it.
- `storage` — persist projects and settings (synced).
- `scripting` + `host_permissions` — inject the on-page guard warning card.

## License

MIT
