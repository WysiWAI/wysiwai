# WysiWAI · 共见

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
