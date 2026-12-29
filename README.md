# calmer-t3code

An unofficial custom frontend for the [T3 Code](https://github.com/pingdotgg/t3code) desktop app.

## How this repo works

| Path | What it is |
| --- | --- |
| `src/` | Calmer's own files |
| `calmer.patch` | Calmer's edits to T3 Code's files |
| `tests/` | Browser tests |
| `build.mjs` | Downloads the matching T3 Code version, adds Calmer and builds it |

These folders are generated and ignored by Git:

| Path | What it is |
| --- | --- |
| `.upstream/` | The downloaded T3 Code source, with Calmer applied |
| `dist/` | The finished frontend, to select in **View → Use Custom Frontend…** |
| `test-output/` | Screenshots and measurements from the last test run |

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Live preview while editing |
| `npm run build` | Build `dist/` |
| `npm run check` | Check types |
| `npm test` | Run all tests, or one with `npm test -- Reading` |
| `npm run save-patch` | Save edits made to T3 Code's files in `.upstream/` |

Edit Calmer's files in `src/`, not their copies in `.upstream/`. After editing a T3 Code file in `.upstream/`, run `npm run save-patch`. Edits that aren't saved to the patch are lost if `.upstream/` is deleted.
