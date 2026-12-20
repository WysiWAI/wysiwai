# WysiWAI (Showflat) for Antigravity

Review a local web page with Antigravity in WysiWAI. You need Node.js 20.19 or newer (24 recommended), npm, a Chromium browser such as Chrome or Edge, and a trusted local project. The bundled `mcp_config.json` launches the pinned `showflat@0.1.4` package via `npx`.

## Install as a plugin

Clone the repository and install this directory with the Antigravity CLI:

```sh
git clone https://github.com/WysiWAI/wysiwai.git
agy plugin install ./wysiwai/integrations/antigravity/showflat
```

You can also copy `integrations/antigravity/showflat` directly into `~/.gemini/config/plugins/showflat` (global) or `.agents/plugins/showflat` in a workspace root.

## Standalone MCP configuration

If you prefer to register only the MCP server without the plugin, add this entry to `~/.gemini/config/mcp_config.json`:

```json
{
  "mcpServers": {
    "showflat": {
      "command": "npx",
      "args": ["-y", "showflat@0.1.4", "mcp"]
    }
  }
}
```

Do not enable both this plugin and the standalone MCP entry in Antigravity at the same time. For offline use, install `showflat` globally (`npm install -g showflat`) and set `"command": "showflat"` with `"args": ["mcp"]`.

## Usage and safety

Ask Antigravity to open the absolute path to your local project. Click a layer on the page and leave a note in **Note to AI**, then ask for a proposal. Review the dashed preview in the browser, accept or reject it, and confirm the file diff before writing to disk.

Only open trusted local projects. Page scripts run in the same origin as the editor and may forge `ownerNotes`, and `pageContent` is untrusted data. Keep any browser session invitation link private and never let an assistant open it.
