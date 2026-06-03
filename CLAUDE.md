# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Build & Development Commands

```bash
# Install dependencies (run inside src/)
cd src && npm install

# Build the extension zip (run inside src/)
npm run build

# Run in Firefox Developer Edition (includes automatic reload)
npm run start:firefoxdeveloper

# Run in Chromium
npm run start:chromedevwin
```

`web-ext` (v7+) is the only dev dependency. All application source is in `src/`; browser-polyfill and vendored libraries are checked into version control.

There is no test suite, no linter, and no CI beyond a GitHub project-issue workflow.

## Architecture

This is a **browser extension (Manifest v2)** that clips web pages to Markdown. It runs on Firefox, Chrome, Edge, and Safari (via Xcode project in `xcode/`).

### Key Files & Entry Points

**[background/background.js](src/background/background.js)** — The core of the extension. Runs as a persistent background page. Contains:
- `turndown()` — creates a TurndownService instance with custom rules for images, links, math (MathJax/KaTeX), and fenced code blocks, then converts HTML to Markdown
- `getArticleFromDom()` — parses DOM string through Mozilla's **Readability.js** to extract article content; also scrapes math, metadata, and code language info before Readability strips them
- `convertArticleToMarkdown()` — orchestrates template substitution then HTML→Markdown conversion
- `downloadMarkdown()` / `copyMarkdownFromContext()` / `downloadMarkdownFromContext()` — download/copy handlers invoked by context menus, keyboard shortcuts, and popup messages
- `textReplace()` — template engine supporting `{variable}`, `{variable:transform}` (lower/upper/kebab/snake/mixed-kebab/mixed_snake/obsidian-cal/camel/pascal), `{date:FORMAT}`, `{keywords:SEP}`
- `notify()` — message listener; receives `"clip"` messages from the popup and `"download"` messages to trigger saves

**[contentScript/contentScript.js](src/contentScript/contentScript.js)** — Injected into every page. Exposes:
- `getSelectionAndDom()` — returns the page's outer HTML and selected HTML; hides invisible content first
- `copyToClipboard()` / `downloadMarkdown()` — fallback functions for the contentLink download mode (used when browser.downloads API is unavailable, e.g., Safari)

**[contentScript/pageContext.js](src/contentScript/pageContext.js)** — Injected into the page's own JS context (not isolated) to extract MathJax v3 LaTeX which isn't accessible from content scripts.

**[shared/default-options.js](src/shared/default-options.js)** — Default settings object and `getOptions()` loader (reads from `browser.storage.sync`).

**[shared/context-menus.js](src/shared/context-menus.js)** — Dynamically creates all right-click context menus (download tab, copy as markdown, send to Obsidian, toggle settings). Re-created when options change.

**[options/options.js](src/options/options.js)** + **[options/options.html](src/options/options.html)** — Settings page with import/export, all Turndown/Markdown/Download configuration.

**[popup/popup.js](src/popup/popup.js)** + **[popup/popup.html](src/popup/popup.html)** — Browser action popup. Injects content script, triggers clipping, displays rendered Markdown in a CodeMirror editor, allows editing before download. Has toggles for clipSelection, includeTemplate, downloadImages.

### Vendored Libraries (in `src/background/`)

| Library | Version | Purpose |
|---|---|---|
| `Readability.js` | 0.5.0 | Mozilla's article extraction (Firefox Reader View) |
| `turndown.js` | 7.1.3 | HTML-to-Markdown converter |
| `turndown-plugin-gfm.js` | — | GitHub Flavored Markdown plugin for Turndown |
| `moment.min.js` | 2.29.4 | Date formatting in templates |
| `apache-mime-types.js` | — | MIME type lookup for image downloads |

### Two Download Modes

1. **`downloadsApi`** (default) — Uses `browser.downloads` API. Creates Blob URLs and triggers native downloads. Images downloaded via XHR to resolve file extensions before saving.
2. **`contentLink`** — Fallback for browsers without download API (Safari). Injects a `<a download>` click into the content page via `browser.tabs.executeScript`.

### Message Flow

```
Popup UI → tabs.executeScript(contentScript.js) → getSelectionAndDom()
  → runtime.sendMessage("clip") → background.js → notify()
  → Readability → Turndown → runtime.sendMessage("display.md") → popup renders
  → user clicks Download → runtime.sendMessage("download") → background.js → downloadMarkdown()
```

Context menus and keyboard shortcuts bypass the popup entirely — they call `ensureScripts()` then `getArticleFromContent()` directly in the background page.

### Obsidian Integration

Uses "Advanced Obsidian URI" community plugin. Copies markdown to clipboard, then navigates to `obsidian://advanced-uri?vault=...&clipboard=true&mode=new&filepath=...`. Requires `obsidianIntegration: true` and configured vault/folder names.

### File Naming & Templates

The title (filename) template supports `{variable}` substitution with case/transform suffixes. Disallowed characters are stripped. Path separators (`/`) in the title create subdirectories in the Downloads API mode.
