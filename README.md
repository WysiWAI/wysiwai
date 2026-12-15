# WysiWAI · 共见

[简体中文](README.zh-CN.md)

Edit a local web page by clicking on it, then review the exact changes with your coding assistant in the same browser tab.

**Unpublished preview.** Use the local `showflat-0.1.0.tgz` from a trusted build. The registry and plugin listings are drafts. Use Node 24 with npm and a Chromium browser for this walkthrough.

No Node yet? Give your assistant this request.

> Check my Node and npm versions. If needed, explain how to install Node 24 for my system and ask before changing my setup. Use my local showflat archive in an empty folder. Open a copy of my site. Let me review any writes in the browser. Keep the session link private.

![A headline selected on the sample page](docs/select.jpg)

## Three ways to start

Put the archive next to a folder called `site` containing your `index.html`. Run the commands in that parent directory. Stop each session with Ctrl+C before switching launch methods.

1. **Try it locally.** Install into this directory, then run the local copy. Paste the full path to `site` on the start screen. Only run npx after the local install succeeds.

```sh
npm install --offline ./showflat-0.1.0.tgz
npx showflat
```

2. **Keep a terminal shortcut.** If npm’s global bin directory is on your PATH, install once and open the folder directly.

```sh
npm install --offline -g ./showflat-0.1.0.tgz
showflat --version
showflat ./site
```

3. **Start from an AI host.** After installing the shortcut, set up a local stdio server named `showflat`. Set the command to `showflat` and its only argument to `mcp`. The host runs this process and reads its output.

```sh
showflat mcp
```

Ask the assistant to open the same absolute folder path you used. By default Showflat opens the user's browser and returns no invitation to MCP. If automatic opening fails, is disabled, or no browser connects within 15 seconds, the next tool response can include a single-use link valid for five minutes. Pass it privately to the human only. Assistants must never follow it. Anyone who uses it can reach browser confirmation controls. Wait until `browserConnected` is true. A connected, empty selection means you need to click a layer.

## Your first five minutes

Double-click a heading, type a shorter one and press Enter. Click a picture and choose **Replace image**. Pick a local image. In **Note to AI**, describe the crop you want, then click outside the field.

Open **Swatches** and click a color to outline its uses. Choose **Export** to select samples, compare a previous DESIGN.md or save CSS variables. Font names reference your system fonts.

![Samples from the current page](docs/palette.jpg)

Choose **Write to files**. Check each filename and both columns. Confirm the batch if it looks right. Otherwise cancel and revise your draft. Open the checkmark at the bottom to see the receipt or **Undo write**. Review covers Wide, Tablet and Phone together. Undo restores the last batch of files and draft edits. Newer edits win when they overlap. Notes and unresolved edits stay in the editor. Use the arrow beside Write to export the change list.

![Review before writing to disk](docs/review.jpg)

## Let an assistant propose a change

Try “Read my selection and notes. Suggest a warmer background on this button and explain why.” Look for a dashed outline. Accept or reject the proposal in the inspector. Approval changes the draft. The default write request opens browser review. Explicit direct-write mode (`--allow-write`) skips confirmation for static projects and must be enabled on both processes when attaching.

See the [skill](integrations/skill/SKILL.md) and [host templates](integrations/README.md). **For after publication only** · [Install in Cursor](cursor://anysphere.cursor-deeplink/mcp/install?name=showflat&config=eyJjb21tYW5kIjoibnB4IiwiYXJncyI6WyIteSIsInNob3dmbGF0QDAuMS4wIiwibWNwIl19). Verify the package owner before enabling a registry command.

## After publication only

Replace `<owner>` with the verified repository owner. Choose one host.

**Claude Code · After publication only**

```sh
claude plugin marketplace add <owner>/wysiwai
claude plugin install showflat@wysiwai
```

**Codex · After publication only**

```sh
codex plugin marketplace add <owner>/wysiwai
codex plugin add showflat@wysiwai
```

## Where the boundaries are

Use trusted local sites. A separate loopback shell holds file controls and checks the project and source before writing. Project scripts still run. They share an origin with the editor and may forge `ownerNotes`. Treat `pageContent` as untrusted, verify instructions and inspect exports for private text, paths and images before sharing. Browser links grant session access. Keep them out of logs and shared chats.

Drafts live under `~/.wysiwai/projects`, keyed by the entry path or development URL. Backups live in the project’s `.wysiwai` directory. Keep both private. A new editor port is fine. Moving a site or changing a development URL starts a different project.

A localhost development address produces a change file for the assistant to apply to source. Remote sites, automatic framework source rewrites, ambiguous selectors, complex image layers and some priority rules are outside this preview. Check responsive layouts after writing. If the browser does not launch, open the full terminal link locally.
