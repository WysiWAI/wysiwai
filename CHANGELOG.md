# Changelog

## 0.1.4

Ask wowo about a selection or a whole page from the local editor using an OpenAI-compatible provider. Drag the face or the panel title to move it. Questions can get an explanation without queuing edits. Proposed edits use the same review flow as MCP: accept to update the draft, then confirm separately to write files. This release also includes the draft status labels from 0.1.3.

## 0.1.3

The inspector now distinguishes previews from draft changes. AI suggestions explain that accepting a proposal updates the draft without writing to project files. English and Chinese labels follow the editor language.

## 0.1.2

Security and writeback hardening across static HTML/CSS editing, SVG sanitization, devserver proxying, crash recovery, and stdio MCP lifecycle. Adds native Google Antigravity plugin and MCP support alongside Claude Code, Codex, and Cursor. Upgrades the inspector with a dedicated shared-variable scope capsule sub-row, closes the Swatch Room loop with "Promote to CSS variable" (live Vars linkage, static `showflat.css` writeback, and byte-exact undo), adds a floating image crop toolbar with cross-browser zoom fallback, and adds a collapsible "Source diff" preview toggle to the review confirmation dialog.

## 0.1.1

Edit text, images and styles on a local canvas. Review static writes and undo them, export changes for a development server, compare measured styles and review proposals through stdio MCP. Write down why a value or layer looks the way it does, and export those notes with DESIGN.md. Practice on the sample coffee shop from the start screen. Includes an illustrated guide in English and Chinese. Available on npm and as Claude Code and Codex plugins. The unsigned desktop bundle is still a draft.
