# WysiWAI

The standalone core and both examples are exercised by tests/run.mjs. The 3000-item benchmark records idle and editing p95 separately. A separate first-click benchmark on large pages has exceeded 150 ms under load. No release has been made.
Element matching uses original content and contextual anchors. The file journal was tested by terminating the writer after one file and recovering on restart.
English and Simplified Chinese share message IDs. Stored edits use IDs, keeping user-provided names and page content intact. Verified switching without frame reload and persistence on reopen.
Inline editing, content fields and conservative static HTML edits cover plain paste, composition, cancellation, grouping, version comparison, repeated text, overflow, script resets and escaping.
Assets use IndexedDB. Image replacement, responsive references, simulated storage limits, SVG cleanup and a JPEG orientation fixture passed in Chromium. A production photo library and other browsers have not been tested.
Notes stay attached to hidden objects. Pending removal supports undo and conservative static deletion. Flat layer lists are windowed after 300 entries. A 3000-element trial measured 43.33 ms p95 after the change under variable system load.

2026-12-15 · Effects (batch-3.6). Layer controls, text shadows, image filters, masked outlines, preset switching, shared edits and static undo were checked in Chromium and Node. Multi-layer edits preserve the other shadow in the fixture. The masked icon check samples pixels outside the shape. Complex masks and non-default views still need manual verification. Earlier checkpoints in order are 12ad098, 09652d6, e150f3a, 64b0abd, d12af9e and ac966c2. See .evidence/summary.json for the latest full run.

2026-12-15 · batch-3.7. Checks Fix1 and Fix3–10 cover live captions, compact handles, placing an image, feedback, inspector, local lighting, independent revisions, combined writes and CLI translation. The paired 3000-item benchmark uses DOM readiness with layout. The first-click timings remain diagnostic. Previous checkpoint 2bd6f7d.

2026-12-15 · batch-5. Local CLI, project store, two origins, guarded file review and streaming proxy. Tests cover folder, file, Vite refresh, exit and restart. Nested frame focus was fixed after the first keyboard test. Previous checkpoint e59b183.

2026-12-15 · batch-6a. Swatch Room, opt-in merges and document comparison. SwatchTokens reapplied 27 values. DESIGN.md lint passed with one missing-primary warning. No inferred brand role. Previous checkpoint 246ac48.

2026-12-15 · batch-6b. Shared live editor over stdio MCP, eight tools and two skill translations. SDK checks include confirmation and direct opt-in, conflict handling, reload, group acceptance, version snapshots and undo. Previous checkpoint dc7c83c.

2026-12-15 · batch-7. Settings now follows system preferences and persists overrides. Verified keyboard focus, 12 language, theme and viewport combinations, dark tooltips and four matching pairs of page captures. The first-use test checks that review shows filenames and each note once. External changes to served static stylesheets now invalidate review as well. Previous checkpoint c60fa5b. Browser checks use Chromium. OS launch and real agent hosts remain unverified.

2026-12-15 · batch-7.5a, following 4b5e9c2. Static write review uses browser rule matches and checked source edits, inline fallback and isolated phone/tablet rules. Confirmed rows leave the current draft. File undo restores the pre-write source. The CLI includes usage and version. MCP separates connection states and owner notes. Same-origin page scripts can forge notes. Tested with installed SDK and Chromium, including fresh reads and byte restoration. Host marketplace checks remain offline.

2026-12-15 · batch-7.5b, following 8ff0f49. The previous full run had one timeout in speed, which passed on retry. The hosted toolbar requests shell review, with a collapsible write receipt and keyboard access. Swatches now measure direct text and use samples. The inspector groups images and shows shared counts inline. Desk checks caught keyboard interception, shadow formatting and the restored undo entry. Retested all three with Chromium. UI display names are independent of recognition.

2026-12-15 · batch-8, following 73b6564 (168 public checks passed). The private npm archive bundles the stdio dependency graph with the locked Rolldown tool. A clean local install, isolated global install, npx launch, SDK connection, sample edits and byte restoration passed in Chromium. The unsigned desktop archive passed a local entry-point check. See tests/release.mjs for size and start measurements. The public guides, integration drafts and hosted CI are unpublished. Registry ownership, host schemas, OS compatibility and licensing review remain open.

The release run passed 183 public checks and hit one N4 measurement failure during a scroll redraw. The captured frame had the selection. The navigation test now measures the outline and corner together on the next frame, retaining its coordinate tolerance. The installed preview measured 1,119,311 bytes against 18,284,082 with bundled dependencies. One first launch to the printed address took 252.3 ms against 186.2 ms. No consistent startup improvement observed.

All six navigation and pointer checks passed on the focused rerun, including N4 with a pan of −94 and −60 px. The final public full-run record retains that first failure. Review the hosted CI on each OS before release.

2026-12-15 · batch-8.5, following 302ea59. Review covers all three widths in one transaction. The writer reuses a marked style sheet and verifies computed values on reload. Undo restores the last batch of draft rows across restarts and keeps newer edits. The MCP fallback invitation is restricted to failed, disabled or unconnected launches. A simulated launcher exercised all four paths. Focused tests caught a selection race, an original selector mismatch and a wide override that hid a phone edit. All three passed after repair. Browser verification checks computed values, not final painted pixels.
Full Chromium regression passed 202 public checks and 30 local checks. The offline preview installed in an empty folder and restored the original site after text, image and note review.

2026-12-15 · batch-8.6, following 4dcec66. The inspector aligns fields and color chips. Page backgrounds are included in the palette and swatches. The font menu offers page families and generic fallbacks, with a restricted CSS family list for file writes. Resize retains Swatches. Short pages keep zoom controls below the viewport. Focused tests cover both themes and languages, three editor widths, eight-digit colors and counts. Shared overflow lint initially walked zero nodes across the shadow boundary. After adapting its visibility check it found two clipped type samples. Both passed after correction.

Claude marketplace discovery now starts at the repository root. Codex keeps the compatible .codex-plugin/plugin.json layout for this preview. The catalog lives at .agents/plugins/marketplace.json. Tests check the two local sources and matching versions. Online plugin installation remains unverified here.

The final screenshot pass caught a 13 px offset between neighboring size labels. The corrected labels align across the twelve theme, language and width combinations. The local overflow check covered 334 nodes with zero warnings. All four real-page checks passed. Offline npm and desktop tests passed, including first use and byte restoration. Preview sizes are 528,138 bytes packed, 1,144,678 bytes installed and 259,039 bytes in the unsigned desktop bundle.

Final Chromium regression passed 220 public and 30 local checks. Four plain-page pixel pairs were identical. All three layer checks had zero differences. Paired box and pane measurements were both 19 against 20 for the frozen version. The tree, npm package and desktop package had zero matches in the local privacy check.

2026-12-17 · Release preparation, following 2159a3e. The guides, listings and screenshots describe the published package. `npm run pack:release` writes the publishable archive to `.evidence/publish`, and a check compares it with the preview. The plugin and desktop bundle use the face mark. The project license is now Apache-2.0 and the MingCute credit is in NOTICE. The name `wysiwai` gets a small alias package in `scripts/alias`. Nothing has been published. Registry installs, hosted CI and other operating systems remain unverified.
