# WysiWAI · 共见

Serve this directory over HTTP on localhost. Open /examples/en.html?lab or /examples/zh.html?lab to try Showflat. Click a layer, drag it, or use the inspector. Preview turns page interactions back on. Remove the query for the original page.

For a page you own, load packages/core/index.js as a module and call mountWysiWAI() only when the lab query is present. The editable frame uses the same origin as your page. Drafts belong to the browser profile and origin. Export before clearing site data.

See tests/README for test setup. The editor uses browser APIs without a package install.
