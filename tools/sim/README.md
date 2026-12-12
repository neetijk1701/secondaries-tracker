# Simulated students

Browser simulations that use the real app the way applicants do, and check after every step that nothing crashed, nothing was lost on reload, and nothing odd ("undefined", "NaN", injected HTML) shows on screen.

Serve the app first: `cd public && python3 -m http.server 8766`. Then, from this folder (Node with Playwright installed):

| Script | What it does |
|---|---|
| `journey.js` | One applicant's whole year with the clock moved through it: experience log, primary, secondaries with a reused base, interviews, decisions, calendar export, backup/erase/restore, sample data. `PHONE=1` runs it on an iPhone screen. Writes `maya-end.json`, which the next scripts use. |
| `edge.js` | Deleting things other things depend on, lowering a limit below the text, two tabs, restore then Undo, every page at phone width, 34 schools for speed. |
| `drive2.js` | A laptop and a phone sharing one simulated Google Drive, both editing the same essay, activity and school notes before syncing. |
| `skew.js` | The same, with the phone's clock two days fast. |
| `monkey.js SEED STEPS empty|sample` | Random clicking, typing and reloading, seeded so a failure can be replayed. |
| `drive_barrier.js [base]` | Deterministic two-device races on a fake Drive that holds one device's upload until the other has read: same record, different records, two lessons in one experience, the same lesson, delete vs edit, a failed upload, an expired sign-in. Pass an older build's URL to see which cases it fails. |
| `privacy.js [base]` | Plants marked text in private lessons, a private experience, captures and writer notes, then searches every output for it (the privacy matrix). Also: old-workspace load, capture → lesson, strength rename, frozen writer copy, backup round trip, a capture synced from a second device. |
| `capture.js [base]` | Quick capture on an iPhone screen, combining three captures into one lesson, finalize-then-make-private, Mark as shared, keyboard-only capture, unlabeled controls. |
| `entry_check.js [base]` | What a new visitor sees at `/` and at `/#experiences` (the guide's entry link). |
| `syn.js FILE` | Quick syntax check of the page's script. |

Each prints a JSON list of findings; an empty list means clean.
