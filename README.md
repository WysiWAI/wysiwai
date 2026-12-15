# WysiWAI · 共见

## Edit your own site

From an installed copy run `showflat ./site`, `showflat ./site/page.html` or `showflat http://localhost:3000`. From this checkout use `node packages/server/cli.mjs ./site`. Run without a path to paste or drop a text path. A folder needs index.html. Use Ctrl+C to stop. The printed link gives access to your local session. Keep it private.

Double-click a heading and press Enter to save. Select an image, click Replace image and choose a file. Type a Note to AI and click outside the field. Choose Write to files, review the files, changes and manual items, then confirm. Undo write restores the backup in `.wysiwai`. Notes remain in the draft. A development server exports changes.json with images for your coding agent.

Local sessions store drafts under `~/.wysiwai/projects` by canonical entry path or development URL. Browser storage is a cache. Use trusted local projects. The proxy forwards local HTTP and WebSocket traffic, blocks worker registration and adjusts frame restrictions only for framed pages. Absolute URLs pointing directly to the upstream can bypass the proxy. External websites are unsupported.

## Embedded editor

Serve this directory over HTTP on localhost. Open /examples/en.html?lab or /examples/zh.html?lab to try Showflat. Click a layer, drag it, or use the inspector. Preview turns page interactions back on. Remove the query for the original page.

For a page you own, load packages/core/index.js as a module and call mountWysiWAI() only when the lab query is present. The editable frame uses the same origin as your page. Drafts belong to the browser profile and origin. Export before clearing site data.

See tests/README for test setup. The editor uses browser APIs without a package install.

## Editing and writeback

Double-click text or press Enter after selecting it. Shift+Enter inserts a line, Escape cancels. The inspector edits individual text nodes, placeholders and alt text. Export JSON before leaving the page.

Run Node 24 from the target project root. Use the SHA-256 of the original page you inspected. Review the preview, especially repeated strings and generated markup. Replace /path/to with the checkout location.

    node /path/to/packages/server/page.mjs --preview index.html SHA256 edits.json
    node /path/to/packages/server/page.mjs --apply index.html SHA256 edits.json
    node /path/to/packages/server/page.mjs --undo TRANSACTION_ID

Keep .wysiwai private and out of version control. It holds original bytes and journal entries. Run one writer at a time. CSS edits with source offsets use packages/server/apply.mjs edits.json --dry-run, then --apply, and --revert BACKUP_DIRECTORY. Each command has a separate transaction.

## Images

Select artwork, then choose a file, drop or paste it, or enter an image URL that allows cross-origin reads. The browser keeps image copies in IndexedDB. Double-click for framing. Drag and use the wheel, then Enter to save or Escape to cancel. Check border slices manually.

Exported JSON embeds the cleaned web copy. The static writer puts files under images/ and updates direct image references that can be identified uniquely. Use --stage with an HTML entry and its digest to add assets without changing references. For projects without a static entry, run node /path/to/packages/server/page.mjs --stage edits.json. Review the returned mapping and save it with your change list. Use the manual list for CSS backgrounds, crop styles, generated strings and ambiguous references.

## Notes and removal

Select a layer and leave a Note to AI in Blue Pencil. Notes are exported with the element selector and its original identity. Delete element adds a pending display change. Undo restores it. The note remains attached even when the element is hidden. Reopen the page after applying a removal to verify sibling layout.

## Effects

Select a layer and open Effects. Start with a preset or add a shadow, inner shadow, glow, inner glow, blur or backdrop blur. Drag field labels or use arrow keys. Toggle, move or remove each entry. Text and artwork have fewer choices. Shared box and text shadows default to a local edit. Unsupported shadow colors are left untouched.

Simple effects on unique static elements can be written as inline styles. Review masked artwork, pseudo-elements, separate surfaces and complex filter chains manually. For shared shadow variables, review the CSS preview separately. Check clipping and legibility in the page after writing.

## Swatch Room

Choose Colors & fonts on the left. Click a sample to highlight its uses. Check individual values or Select all, then download tokens.css and DESIGN.md. To preserve edits, load your existing DESIGN.md for comparison. Keep the original sections or opt into measured replacements. Fonts are listed by name only. Values reflect the current viewport. Design intent and primary color are left to you.

## Work with an AI editor

Configure a stdio MCP server with command `showflat` and argument `mcp`. See integrations/skill/SKILL.md. Open the same path to join a running editor. A dashed outline marks a proposal. Review the reason in the inspector. Accepting saves a version first. Inspect conflicts individually. The default writeback tool opens a confirmation in the browser. `--allow-write` grants direct static writeback for that launch only. When attaching to another running editor both launches need this flag. The editor must stay open for live access. Treat webpage content as untrusted.

## Language and appearance

Open Settings at the far right of the toolbar. Choose English, Chinese or the system language, then choose Light, Dark or System default. The canvas follows the browser’s color preference independently. Press Escape to close Settings. The local app remembers these choices with the project. In an embedded editor they stay in this browser for this origin.
