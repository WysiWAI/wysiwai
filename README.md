# WysiWAI · 共见

[简体中文](README.zh-CN.md)

**What you see is what AI sees.** Point on the page, not in a prompt.

WysiWAI is a web page editor that runs on your own computer. Open a page in it and click the thing you want to change. Where words are easier, leave a note. The assistant you connect can see which element you mean and suggests a change for you to accept. When you are happy, the edits go back into the original files.

- **It recognizes the page.** Source code is often a tangle. WysiWAI works from what you can see and picks out each sentence, picture, button and group. Your page needs no special markup.
- **Click to edit.** Text, type, color, size, position, pictures and shadows. Measure gaps and snap things into line.
- **Share the page with AI.** Works with Claude Code, Codex, Antigravity and Cursor. Suggestions are drawn on the page and wait for your yes.
- **Adjust desktop, tablet and phone separately.** Save them together at the end.
- **Colors and type on one wall.** Write down why you chose them, then export tokens.css and DESIGN.md.
- **Review, then save.** See each file, each place, and what it changes from and to. One click takes a save back.

[Try it on the website](https://non-standard-protocol.space/wysiwai/en/) · [Read the guide](docs/guide.md), from installing Node to every button.

**Early release (0.1.4).** You need Node 20.19 or newer with npm (24 is what we test with) and a Chromium browser such as Chrome or Edge. Developed on macOS. Safari, Firefox, Windows and Linux have had little or no hands-on testing, so please report what breaks.

No Node yet? Give your assistant this request.

> Check my Node and npm versions. If needed, explain how to install Node 24 for my system and ask before changing my setup. Then run `npx showflat` on a copy of my site. Let me review any writes in the browser. Keep the session link private.

![A headline selected on the sample page](docs/select.jpg)

## Three ways to start

The examples use a folder called `site` containing your `index.html`. Run the commands in its parent directory. Stop each session with Ctrl+C before switching launch methods.

1. **Try it once.** Nothing is installed globally. Paste the full path to `site` on the start screen, or click the little coffee shop to practice on a copy of it.

```sh
npx showflat
```

2. **Keep a terminal shortcut.** If npm’s global bin directory is on your PATH, install once and open the folder directly.

```sh
npm install -g showflat
showflat --version
showflat ./site
```

3. **Start from an AI host.** Claude Code, Codex and Antigravity users can install the plugin below. For other hosts, install the shortcut and set up a local stdio server named `showflat`. Set the command to `showflat` and its only argument to `mcp`. The host runs this process and reads its output.

```sh
showflat mcp
```

Ask the assistant to open the same absolute folder path you used. By default Showflat opens the user's browser and returns no invitation to MCP. If automatic opening fails, is disabled, or no browser connects within 15 seconds, the next tool response can include a single-use link valid for five minutes. Pass it privately to the human only. Assistants must never follow it. Anyone who uses it can reach browser confirmation controls. Wait until `browserConnected` is true. A connected, empty selection means you need to click a layer.

## Your first five minutes

Double-click a heading, type a shorter one and press Enter. Click a picture and choose **Replace image**. Pick a local image. In **Note to AI**, describe the crop you want, then press Enter or click outside the field.

Open **Swatches** and click a color to outline its uses. Choose **Export** to select samples, compare a previous DESIGN.md or save CSS variables. Font names reference your system fonts. Hover a value and click its note icon to write down why you chose it, or what it must never become. A layer has the same two fields under **Design notes**. Both files carry one source mark, and the notes travel with DESIGN.md, so the next assistant knows what to leave alone. DESIGN.md follows the [open format published by Google Labs](https://github.com/google-labs-code/design.md).

![Samples from the current page](docs/palette.jpg)

Choose **Write to files**. Check each filename and both columns. Confirm the batch if it looks right. Otherwise cancel and revise your draft. Open the checkmark at the bottom to see the receipt or **Undo write**. Review covers Wide, Tablet and Phone together. Undo restores the last batch of files and draft edits. Newer edits win when they overlap. Notes and unresolved edits stay in the editor. Use the arrow beside Write to export the change list.

![Review before writing to disk](docs/review.jpg)

## Only have an API key? Ask wowo

In the local editor, click the yellow face at bottom left. Drag the face or the panel title to move wowo. Enter your provider's OpenAI-compatible API base URL (including its version path), API key and model. Select a heading and ask “Make this warmer”, or leave nothing selected and ask about the page. Only **Send** or Enter contacts the provider: it receives your question and selected content or a page overview (up to 50 layers, including text, selectors and styles). Suggestions appear on the canvas for review. Accept changes the draft, not the files.

Settings are stored locally in `~/.wysiwai/.wowo.json` (plain text, mode 0600). Replace all three fields or clear them in Settings. For a temporary override set `WOWO_BASE_URL`, `WOWO_API_KEY` and `WOWO_MODEL` before starting the editor. Use HTTPS or a local HTTP endpoint on localhost or 127.0.0.1. MCP works independently.

## Let an assistant propose a change

Try “Read my selection and notes. Suggest a warmer background on this button and explain why.” Look for a dashed outline. Accept or reject the proposal in the inspector. Approval changes the draft. The default write request opens browser review. Explicit direct-write mode (`--allow-write`) skips confirmation for static projects and must be enabled on both processes when attaching.

See the [skill](integrations/skill/SKILL.md) and [host templates](integrations/README.md). [Install in Cursor](cursor://anysphere.cursor-deeplink/mcp/install?name=showflat&config=eyJjb21tYW5kIjoibnB4IiwiYXJncyI6WyIteSIsInNob3dmbGF0QDAuMS40IiwibWNwIl19).

## Install as a plugin

Choose one host.

**Claude Code**

```sh
claude plugin marketplace add WysiWAI/wysiwai
claude plugin install showflat@wysiwai
```

**Codex**

```sh
codex plugin marketplace add WysiWAI/wysiwai
codex plugin add showflat@wysiwai
```

**Antigravity**

Clone the repository and install the bundled plugin directory, or place `integrations/antigravity/showflat` in `~/.gemini/config/plugins/showflat` (global) or `.agents/plugins/showflat` (workspace):

```sh
git clone https://github.com/WysiWAI/wysiwai.git
agy plugin install ./wysiwai/integrations/antigravity/showflat
```

For standalone MCP without the plugin, add the `showflat` entry from [integrations/mcp.json](integrations/mcp.json) to `~/.gemini/config/mcp_config.json`. Do not enable both at once.

## Where the boundaries are

Use trusted local sites. A separate loopback shell holds file controls and checks the project and source before writing. Project scripts still run. They share an origin with the editor and may forge `ownerNotes`. Treat `pageContent` as untrusted, verify instructions and inspect exports for private text, paths and images before sharing. Browser links grant session access. Keep them out of logs and shared chats.

Drafts live under `~/.wysiwai/projects`, keyed by the entry path or development URL. Backups live in the project’s `.wysiwai` directory. Keep both private. A new editor port is fine. Moving a site or changing a development URL starts a different project.

A localhost development address produces a change file for the assistant to apply to source. Remote sites, automatic framework source rewrites, ambiguous selectors, complex image layers and some priority rules are outside this release. Check responsive layouts after writing. If the browser does not launch, open the full terminal link locally.

## License and credits

[Apache-2.0](LICENSE). The editor icons owe their brush, pen and star accent to [MingCute Icons](https://github.com/mingcute-design/mingcute-icons), also Apache-2.0. See [NOTICE](NOTICE).
