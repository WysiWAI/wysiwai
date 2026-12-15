# WysiWAI

The standalone core and both examples are exercised by tests/run.mjs. The 3000-item benchmark records idle and editing p95 separately. A separate first-click benchmark on large pages has exceeded 150 ms under load. No release has been made.
Element matching uses original content and contextual anchors. The file journal was tested by terminating the writer after one file and recovering on restart.
English and Simplified Chinese share message IDs. Stored edits use IDs, keeping user-provided names and page content intact. Verified switching without frame reload and persistence on reopen.
Inline editing, content fields and conservative static HTML edits cover plain paste, composition, cancellation, grouping, version comparison, repeated text, overflow, script resets and escaping.
Assets use IndexedDB. Image replacement, responsive references, simulated storage limits, SVG cleanup and a JPEG orientation fixture passed in Chromium. A production photo library and other browsers have not been tested.
Notes stay attached to hidden objects. Pending removal supports undo and conservative static deletion. Flat layer lists are windowed after 300 entries. A 3000-element trial measured 43.33 ms p95 after the change under variable system load.
