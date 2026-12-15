# Integration previews

These files are draft listings. Replace `<owner>` and verify package ownership, versions, installation paths and current host schemas before use. The npx templates assume a published package. For offline use, configure your installed `showflat` command with the single argument `mcp` instead. Do not enable both a plugin and its standalone server in one host.

- Claude Code reads the repository root `.claude-plugin/marketplace.json`. It points to the plugin under `integrations/claude/showflat`.
- Codex reads the root `.agents/plugins/marketplace.json`. In the sandbox build, move the staged file from `integrations/codex/marketplace.json` to that root path before installation. Its local source points to `integrations/codex`, which uses the compatible `.codex-plugin/plugin.json` layout.
- `cursor/install.md` contains a preview deep link. The command is the same as `mcp.json` for generic stdio clients.
- For desktop hosts build the npm preview, then run `node integrations/mcpb/pack.mjs` from the repository root with Node 24 and zip on PATH. This creates an unsigned `.evidence/showflat.mcpb` with the runtime inside. Check the host's embedded Node version.
- `server.json` is the proposed MCP Registry entry. Match its name to the staged npm `mcpName` before submission.

The default setup requests browser confirmation for static writes. Keep browser invitations private. Check source changes before accepting suggestions from any page.
