# PixelReplay

PixelReplay is a small 16 × 16 pixel art studio. Draw on a DOM grid, revise your work, and watch the drawing appear again as a time-lapse.

## Features

- Click or drag to paint, with eight preset colors, a custom color picker, and an eraser.
- Undo and redo entire strokes with buttons or Ctrl+Z and Ctrl+Y. Cmd shortcuts also work on macOS.
- Replay from a blank board at 1x, 2x, or 4x. Change speed while playing or stop to return to the current artwork.
- Automatically save artwork, history, and replay events in browser localStorage.
- Clear the board and its history after confirmation.

## Technologies

HTML5, CSS Grid, and vanilla JavaScript. Each of the 256 pixels is a DOM element. No framework, canvas, or external library is used.

## Run locally

Open `index.html` in a modern browser. For a local server, run `python -m http.server 8000` in this folder and visit `http://localhost:8000`. Local storage is specific to the browser and origin used. If storage is unavailable, the header reports a save failure.

## Undo and redo

`undoStack` holds completed strokes. Each stroke is an array of changes with a cell `index`, its `before` color, and its `after` color. Undo applies the before colors and moves the stroke to `redoStack`. Redo applies the after colors and moves it back. A new stroke after undo clears the redo stack, creating a new branch. Clear Board resets both stacks and the replay log.

## Replay log

`actionLog` is a separate chronological list of visible changes. Drawing appends a stroke, undo appends its inverse, and redo appends the stroke again. This preserves the order of visible edits even after branching. Replay draws these changes onto the displayed grid without modifying the saved artwork. Stop restores the current artwork.

### Hackathon questions

**1. What is pushed when dragging across five cells?** If all five colors change, one array containing five `{ index, before, after }` objects is pushed to `undoStack`. A per-stroke `Map` captures each changed cell’s original color on its first visit. Revisiting it leaves that entry unchanged. Cells already matching the paint color are omitted.

**2. What does replay read?** Replay reads `actionLog`. Speed changes affect the next animation frame without restarting playback. Clear Board asks for confirmation, cancels playback if confirmed, then clears artwork, history, and the log. Canceling the confirmation leaves playback running.

## Application screenshots

_Placeholder for a screenshot of the drawing board._

_Placeholder for a screenshot of replay in progress._