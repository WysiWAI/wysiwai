# WysiWAI guide

New here? Read from the top. You do not need to know how to code. Already using it? Jump to the part you need.

## What WysiWAI does

WysiWAI is an open source web page editor that runs on your own computer. Open a page with it and change whatever you click: words, pictures, colors, sizes, positions. When you are not sure how something should change, leave a note on it. The AI you connect can see exactly which thing you mean, suggests an edit and waits for you to accept. When you are happy, the changes go back into the page's own files.

It helps when:

- An AI built you a page. The headline is a bit too big, the button a bit too far right, and describing that in chat keeps going wrong.
- You have web page files and want to change a few words or a picture without digging through source code.
- You build front ends and want to settle spacing and color by eye, then hand exact values to your AI.

It opens pages on your computer. It cannot open other people's websites or pages that are already online.

## Install it

**1. Get Node.** WysiWAI runs on it. Download the version marked LTS from [nodejs.org](https://nodejs.org) and click through the installer. You need 20.19 or newer.

**2. Open a terminal.** On a Mac press <kbd>⌘</kbd> and space, type Terminal, press return. On Windows look for Terminal or PowerShell in the Start menu.

**3. Type this line and press return.**

```sh
npx showflat
```

The first time, it asks whether to download. Press <kbd>y</kbd> and return. Your browser opens the start screen by itself. Use Chrome or Edge, since other browsers have had little testing.

Keep the terminal window open while you work. To stop, press <kbd>Ctrl</kbd> and <kbd>C</kbd> in it.

If you use it often, install it once. It starts faster and can open a page straight away:

```sh
npm install -g showflat
showflat ./site
```

> Rather not touch the terminal? Send this to your AI: Check whether I have Node, and walk me through installing it if not. Then run npx showflat on a copy of my page, and let me review the changes before anything is written. Keep the session link private.

## Open a page

![The start screen, with a box for your page and a small coffee shop to practice on](guide/start-en.webp)

There are three ways in:

- **Practice first.** Click the little coffee shop. You get your own copy of a small page with a menu, slides and a cart. Break it if you like. Click again for a fresh one.
- **Open your own page.** Paste the path of the folder your page is in, or of the `.html` file. On a Mac, select the folder in Finder and press <kbd>⌥</kbd> <kbd>⌘</kbd> <kbd>C</kbd> to copy its path.
- **Open a page you are developing.** With Vite, Next.js and similar tools, start your project as usual and paste its address, such as `http://localhost:3000`. Only addresses on your own computer work.

Pages you opened before are listed below. Click one to open it again.

## Find your way around

![WysiWAI with layers on the left, the page in the middle and properties on the right](guide/edit-en.webp)

| Where | What is there |
|---|---|
| Left | **Layers**: everything on the page, one per line. **Vars**: colors and sizes the page has named. **Versions**: drafts you saved. **Swatches**: every color and font in use. |
| Middle | Your page. Click, drag and double-click here. |
| Right | **Properties**: how the selected thing looks now. Change a value and the page follows. **Changes**: everything you changed so far, each with its own undo. |
| Top | Hide the side panels, undo and redo, then Wide, Tablet and Phone widths, zoom, rulers, selection mode and preview. **Write to files** is at the far right. |

When a page opens, WysiWAI looks it over and works out what is text, a picture, a button or a card, and which things belong together. However messy the code is, the layers list what you see. If the page itself changes, click **Rescan**.

To use the page as a visitor would, turn on **Preview**. Turn it off to go back to editing.

## Select things

| To | Do this |
|---|---|
| Select one thing | Click it, or click its name under Layers |
| Select several | Hold <kbd>⇧</kbd> and click each one, or drag a box from an empty spot |
| Select what is around it | Press <kbd>Esc</kbd>, one step out each time |
| Select everything beside it | <kbd>⌘</kbd> <kbd>A</kbd> |
| Always get the whole group first | Switch the selection mode at the top to **Groups first** |

Lock anything you do not want to touch with the small lock on its layer. The eye hides it for now.

## Change words

Double-click words on the page, type, and press return. <kbd>Esc</kbd> leaves them as they were. You can also edit them under **Content** on the right.

A sentence split over two lines shows as two lines in the box. Join them to get one line, or press <kbd>⇧</kbd> return to add another. **Remove line breaks** does it in one click.

Font, size, weight, line height, tracking and color are on the right too. Type a number, or drag its label left and right.

Some values show a count such as “6 uses”. Other things share that value. Open it to choose between changing only this one and changing them all.

## Move and resize

- Drag. Things line up with their neighbors, and you see the distance in pixels. Hold <kbd>D</kbd> while dragging to stop the snapping.
- Arrow keys move 1 pixel. Add <kbd>⇧</kbd> for 10.
- Drag the small squares around the selection to resize, or type a width and height.
- Pull the left or right side of some text and the words wrap to the new width. The height follows.
- Select a few things to align them, space them evenly or tidy the gaps under **Arrange**.

![Holding Alt over another object shows the distance](guide/measure-en.webp)

**Measure.** Select something, hold <kbd>⌥</kbd> and point at something else to see how far apart they are.

**Guides.** Click **Rulers** and drag a line out from the edge. Double-click to remove it.

**Things on top of each other.** <kbd>⌘</kbd> <kbd>]</kbd> brings one forward, <kbd>⌘</kbd> <kbd>[</kbd> sends it back.

## Pictures

![Dragging and zooming a picture inside its frame](guide/crop-en.webp)

- **Replace.** Select the picture, click **Replace image** and choose one. Big files are compressed for you. The original is left alone.
- **Crop.** Double-click the picture, drag to move it, scroll to zoom, press return to keep it.
- **Cover or contain.** Cover fills the frame and may trim the edges. Contain shows all of it and may leave space.
- **Put a picture in a card.** Select the card and click **Add an image**.
- **Restore original** brings the old one back.

Convert HEIC photos from an iPhone to JPEG or PNG first.

## Shadows and effects

Under **Effects** there are four ready-made looks: Lift, Raised, Soft glow and Light rim. To mix your own, choose a shadow, inner shadow, glow, inner glow, blur or background blur, click the plus, and adjust color, strength and size.

## Copy a look

Select the thing that looks right, click the small brush at the top right, then click the one that should match. Font, size, color, fill, corners and shadow carry over. The words stay.

## Swatches: the colors and fonts in use

![Swatches lists the page colors, and picking one outlines everywhere it is used](guide/wall-en.webp)

Open **Swatches** on the left. Colors, fonts, sizes, spacing, corners and shadows are all collected here, with a count of how often each is used. Click one and everything that uses it lights up.

When two colors are almost the same, it asks whether to merge them.

**Export** saves the ones you pick as:

- `tokens.css`, variables for your page.
- `DESIGN.md`, design notes for people and AI. Other AI tools read this format too.

Already have a DESIGN.md? Compare it with the page to see what drifted.

### Write down why

![A reason and a limit attached to a color](guide/reason-en.webp)

Point at a swatch and click its note icon. There are two fields: **Why** you chose it, and what it must **Never** become, such as “no yellower than this”. Layers have the same two fields under **Design notes**. Your AI reads them before it starts, so it will not undo the color you spent three tries on.

## Save versions and compare

![Original and current side by side](guide/compare-en.webp)

Open **Versions** and click **Save as version** to name how things look now. To compare, pick a version for each side and click **Compare**. See them side by side, or switch to **Swipe** and drag the line across the same spot.

**Restore** goes back to a version. Your current draft is saved first.

## Desktop, tablet and phone

Click **Tablet 768** or **Phone 390** at the top to see the page at that width. What you change there applies to that width only, and the desktop page stays as it is. All three are written together at the end.

## Write to files

Until now everything was a draft and your files have not changed. Drafts save themselves on your computer, so you can close the page and come back.

![Reviewing every change before it is written](guide/review-en.webp)

1. Click **Write to files** at the top right.
2. Check the list: which file, which spot, from what to what. Anything that cannot be written is listed separately with the reason.
3. Click **Confirm write**.

Some styles go into a new file called `showflat.css`, which is linked to your page for you.

**Undo.** After writing, an undo button appears at the bottom. It puts the files and your draft back to where they were. If it has folded away, click the small checkmark. It undoes the last write.

Your original files are backed up first, in a `.wysiwai` folder next to your page. You can leave that folder out when you share or publish the page.

**A file changed somewhere else.** If you edit the same file in another program, WysiWAI stops and tells you. Click **Reload** to read the new version, then carry on.

**Something cannot be written.** Usually a script on the page creates those words, or a stronger style overrides yours. Export the changes and let your AI edit the source.

## Work with an AI

![Two AI suggestions outlined on the page, each with accept and reject](guide/ask-en.webp)

### Connect your AI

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

Clone the repository and install the bundled plugin folder, or copy `integrations/antigravity/showflat` into `~/.gemini/config/plugins/showflat` (all workspaces) or `.agents/plugins/showflat` (one workspace):

```sh
git clone https://github.com/WysiWAI/wysiwai.git
agy plugin install ./wysiwai/integrations/antigravity/showflat
```

To connect only the MCP server instead, add the `showflat` stdio block (`npx -y showflat@0.1.4 mcp`) to `~/.gemini/config/mcp_config.json`.

**Cursor and others** that support MCP: add a local server named `showflat` with the command `npx` and the arguments `-y showflat mcp`.

### Step by step

1. Tell your AI: “Open this folder in WysiWAI”, followed by its path. Your browser opens the editor.
2. Click the thing you want to change. Under **Note to AI** write what you want, such as “say it like the barista would”. You can also select it and say so in chat.
3. Tell your AI: “Look at my selection and notes, and suggest a change.”
4. Suggestions appear as dashed outlines on the page and as a list on the right, with the old value, the new value and the reason. **Accept** puts one into your draft. **Reject** drops it.
5. You still review and write, as always.

An AI can suggest words, colors, font sizes, corners, widths, heights and design notes this way. For bigger changes, let it read your notes and edit the source.

### What the AI can see

What you selected, the notes you wrote, the page's layers, colors and fonts, and your list of changes. It gets no access to other files through WysiWAI, though your AI app may have its own. By default writing needs your click in the browser, which the AI cannot make.

## Pages built with React, Vue and the like

Open your local development address. Selecting, editing and styling all work the same. The last step differs: the source of such a page does not match what you see line for line, so WysiWAI does not write to it. The main button becomes **Send changes to AI** and saves a list of every change, from what to what, for your AI to apply.

## Shortcuts

On Windows and Linux use <kbd>Ctrl</kbd> for <kbd>⌘</kbd> and <kbd>Alt</kbd> for <kbd>⌥</kbd>. Press <kbd>?</kbd> in the editor to see this list.

| To | Press |
|---|---|
| Undo / redo | <kbd>⌘</kbd> <kbd>Z</kbd> / <kbd>⇧</kbd> <kbd>⌘</kbd> <kbd>Z</kbd> |
| Edit the selected words | <kbd>↵</kbd> |
| Nudge / ten pixels | Arrows / <kbd>⇧</kbd> and arrows |
| Measure | Hold <kbd>⌥</kbd> and point |
| Pause snapping | Hold <kbd>D</kbd> |
| One step out / everything beside it | <kbd>Esc</kbd> / <kbd>⌘</kbd> <kbd>A</kbd> |
| Group / ungroup | <kbd>⌘</kbd> <kbd>G</kbd> / <kbd>⇧</kbd> <kbd>⌘</kbd> <kbd>G</kbd> |
| Copy style / paste style | <kbd>⌥</kbd> <kbd>⌘</kbd> <kbd>C</kbd> / <kbd>⌥</kbd> <kbd>⌘</kbd> <kbd>V</kbd> |
| Space evenly across / down | <kbd>H</kbd> / <kbd>V</kbd> |
| Forward / back one layer | <kbd>⌘</kbd> <kbd>]</kbd> / <kbd>⌘</kbd> <kbd>[</kbd> |
| Bring to front / send to back | <kbd>⌥</kbd> <kbd>⌘</kbd> <kbd>]</kbd> / <kbd>⌥</kbd> <kbd>⌘</kbd> <kbd>[</kbd> |
| Zoom in / out | <kbd>⌘</kbd> <kbd>+</kbd> / <kbd>⌘</kbd> <kbd>-</kbd>, or <kbd>⌘</kbd> and scroll |
| Actual size / fit | <kbd>⌘</kbd> <kbd>0</kbd> / <kbd>⇧</kbd> <kbd>1</kbd> |
| Pan | Hold space and drag |

## Questions

**My browser did not open.** Paste the whole address from the terminal into Chrome or Edge. That address works like a key, so keep it to yourself.

**Is my page uploaded anywhere?** Editing runs locally. When you send a message through wowo, your chosen provider receives the message and selected content, or a page overview if nothing is selected (up to 50 layers, including text, selectors and styles). An AI app connected over MCP handles content under its own terms.

**Can I edit someone else's website?** No. It opens files on your computer and local addresses.

**It picked the wrong thing.** Press <kbd>Esc</kbd> to step out, or click the name under Layers.

**My page looks the same after a refresh.** Check that you clicked **Write to files**. If you did, force a refresh, because the browser may have kept the old copy.

**My draft is gone.** Drafts belong to the page's location. A moved folder or a new development server port counts as another page. Move it back and the draft returns.

**How do I remove it?** Run `npm uninstall -g showflat`. Drafts and practice shops are in `.wysiwai` in your user folder, and you can delete that too.

**Is it safe to open any page?** Open only pages you trust. Scripts on a page still run inside WysiWAI.

Something else? Tell us on [GitHub](https://github.com/WysiWAI/wysiwai/issues).
