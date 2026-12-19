# Integrations

The npx templates fetch the pinned version from npm. For offline use, configure your installed `showflat` command with the single argument `mcp` instead. Do not enable both a plugin and its standalone server in one host.

- Claude Code reads the repository root `.claude-plugin/marketplace.json`. It points to the plugin under `integrations/claude/showflat`.
- Codex reads the root `.agents/plugins/marketplace.json`. Its local source points to `integrations/codex`, which uses the compatible `.codex-plugin/plugin.json` layout.
- Antigravity uses the native plugin under `integrations/antigravity/showflat` (`plugin.json`, `mcp_config.json`, `skills/showflat/`). Install it from a local clone with `agy plugin install ./integrations/antigravity/showflat`, copy it into `~/.gemini/config/plugins/showflat` (or `.agents/plugins/showflat` in a workspace), or add `mcp.json`'s `showflat` entry to `~/.gemini/config/mcp_config.json` for standalone MCP.
- `cursor/install.md` contains an install link. The command is the same as `mcp.json` for generic stdio clients.
- For desktop hosts build the npm preview, then run `node integrations/mcpb/pack.mjs` from the repository root with Node 24 and zip on PATH. This creates an unsigned `.evidence/showflat.mcpb` with the runtime inside. Check the host's embedded Node version.
- `server.json` is the MCP Registry entry, not submitted yet. Match its name to the staged npm `mcpName` before submission.

The default setup requests browser confirmation for static writes. Keep browser invitations private. Check source changes before accepting suggestions from any page.
