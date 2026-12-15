# Integration previews

These files are draft listings. Replace `<owner>` and verify package ownership, versions, installation paths and current host schemas before use. The npx templates assume a published package. For offline use, configure your installed `showflat` command with the single argument `mcp` instead. Do not enable both a plugin and its standalone server in one host.

- Claude Code uses `claude` as the local marketplace root. Its `showflat` plugin packages a skill and `.mcp.json` together. A remote marketplace may need this directory at the repository root.
- `codex` contains the plugin manifest, skills and MCP configuration. Check marketplace discovery separately.
- `cursor/install.md` contains a preview deep link. The command is the same as `mcp.json` for generic stdio clients.
- For desktop hosts build the npm preview, then run `node integrations/mcpb/pack.mjs` from the repository root with Node 24 and zip on PATH. This creates an unsigned `.evidence/showflat.mcpb` with the runtime inside. Check the host's embedded Node version.
- `server.json` is the proposed MCP Registry entry. Match its name to the staged npm `mcpName` before submission.

The default setup requests browser confirmation for static writes. Keep browser invitations private. Check source changes before accepting suggestions from any page.
