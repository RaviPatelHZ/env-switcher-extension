# Env Switcher — Firefox

The Firefox (Manifest V3) build of **Env Switcher** — instantly jump between your
**Dev, UAT, Staging, and Prod** environments while preserving the current page's
path, query params, and hash.

This folder is a self-contained Firefox add-on. It mirrors the Chrome extension
in [../chrome/](../chrome/) feature-for-feature; only the browser-specific
plumbing differs (see
[What's different from the Chrome build](#whats-different-from-the-chrome-build)).

## Features

- **One-click switching** — swap the domain of the current tab to any environment of a project. The path (and optionally `?query` and `#hash`) come along for the ride.
- **Path prefix rewriting** — strip the current environment's path prefix and apply the target's (e.g. `/v2` → `/`).
- **Auto project detection** — the popup recognizes which project/environment the active tab belongs to by matching its domain.
- **Toolbar badge** — the toolbar icon shows a colored badge with the current environment name (e.g. `PROD`, `UAT`).
- **Production guard** — mark risky environments as *guarded* to get a draggable, dismissible on-page warning card and an optional confirmation prompt before switching.
- **Projects & environments manager**, **Import / Export**, **dark/light theme**.
- **Syncs across devices** via `storage.sync` (requires the add-on ID — see below).

## Installation

### Temporary install (for development / testing)

1. Open Firefox and go to `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on…**.
3. Select the [manifest.json](manifest.json) inside this `firefox/` folder.
4. The extension loads until you restart Firefox. Pin it and click the icon
   (or press `Ctrl/Cmd + Shift + E`) to open the popup.

> **Grant site access.** Firefox MV3 treats `host_permissions` as opt-in. For the
> toolbar badge and the on-page guard card to appear on your sites, open
> **Add-ons → Env Switcher → Permissions** (or the extension's toolbar menu) and
> allow it to **Access your data for all websites** (or per-site).

### Permanent install

Firefox only installs **signed** add-ons permanently. To sign this build, submit
it (or self-distribute) via [addons.mozilla.org (AMO)](https://addons.mozilla.org/developers/)
or use `web-ext sign`. The `browser_specific_settings.gecko.id` in the manifest
is required for signing and for `storage.sync`.

### Optional: build/run with web-ext

[`web-ext`](https://extensionworkshop.com/documentation/develop/getting-started-with-web-ext/)
makes iterating easier:

```bash
npm install -g web-ext
cd firefox
web-ext run        # launches Firefox with the add-on loaded + live reload
web-ext lint       # validates the manifest and sources
web-ext build      # produces a .zip in web-ext-artifacts/ for AMO submission
```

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

## What's different from the Chrome build

The UI (`popup/`) and URL logic (`lib/url-utils.js`) are byte-for-byte identical.
The Firefox-specific changes are:

| Area | Chrome (`../chrome/`) | Firefox (this folder) |
| --- | --- | --- |
| Background | `background.service_worker` | `background.scripts` (non-persistent event page — Firefox MV3 does not run service-worker backgrounds) |
| API namespace | `chrome.*` (promise-based in MV3) | `browser.*` (native promises). `lib/storage.js` and `popup/popup.js` resolve `globalThis.browser \|\| globalThis.chrome`, so the files stay cross-browser. |
| Add-on identity | not required | `browser_specific_settings.gecko.id` — **required** for `storage.sync` and for signing |
| Min version | n/a | `strict_min_version: "109.0"` (MV3 `action` + `_execute_action` command) |
| Host access | granted at install | opt-in; user grants per-site or all-sites (see install note) |
| Guard card injection | `chrome.scripting.executeScript` | `browser.scripting.executeScript`; the injected function keeps `chrome.storage` **callbacks**, which work in the content-script world of both browsers |

## Project structure

```
firefox/
├── manifest.json        # MV3 manifest — gecko id, background.scripts, commands
├── background.js        # Background event page: badge updates & guard card injection
├── popup/
│   ├── popup.html       # Popup markup (dashboard, project list, editor, settings)
│   ├── popup.css        # Styles
│   └── popup.js         # Popup logic & UI wiring
├── lib/
│   ├── storage.js       # CRUD for projects & settings (storage.sync)
│   └── url-utils.js     # URL parsing, domain matching, environment switching
└── icons/               # Extension icons (16 / 48 / 128)
```

## Permissions

- `activeTab`, `tabs` — read the current tab's URL and navigate it.
- `storage` — persist projects and settings (synced).
- `scripting` + `host_permissions` — inject the on-page guard warning card.

### Data collection

The manifest declares `gecko.data_collection_permissions.required: ["none"]` —
Firefox now requires new add-ons to declare their data-collection practices.
Env Switcher collects **no** user data: your projects and settings are your own
configuration, stored locally / synced via `storage.sync`, and are never
transmitted to any server.

## License

MIT
