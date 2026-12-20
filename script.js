"use strict";

const SIZE = 16;
const WHITE = "#ffffff";
const STORAGE_KEY = "pixelReplay.v1";
const COLORS = ["#6655d8", "#27243d", "#e95770", "#f59e42", "#f1d55b", "#48a879", "#39a9c7", "#ffffff"];
const $ = (id) => document.getElementById(id);
const grid = $("grid");
const pixels = [];
let artwork = Array(SIZE * SIZE).fill(WHITE);
let undoStack = [];
let redoStack = [];
let actionLog = [];
let selectedColor = COLORS[0];
let erasing = false;
let stroke = null;
let pointerId = null;
let lastCell = null;
let replaying = false;
let frame = null;
let replayIndex = 0;
let replaySteps = [];
let lastTime = null;
let credit = 0;

function showCell(index, color) {
  pixels[index].style.backgroundColor = color;
}

function showArtwork() {
  artwork.forEach((color, index) => showCell(index, color));
}

function updateControls() {
  $("undo").disabled = replaying || !undoStack.length;
  $("redo").disabled = replaying || !redoStack.length;
  $("replay").disabled = replaying || !actionLog.length;
  $("stop").hidden = !replaying;
  $("eraser").disabled = replaying;
  $("customColor").disabled = replaying;
  document.querySelectorAll(".swatch").forEach((button) => { button.disabled = replaying; });
  $("clear").disabled = !replaying && !undoStack.length && !redoStack.length && !actionLog.length;
}

function updatePalette() {
  document.querySelectorAll(".swatch").forEach((button) => {
    button.setAttribute("aria-pressed", String(!erasing && button.dataset.color === selectedColor));
  });
  $("eraser").setAttribute("aria-pressed", String(erasing));
  $("customColor").value = selectedColor;
}

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ artwork, undoStack, redoStack, actionLog }));
    $("saveStatus").textContent = "Saved locally";
  } catch (error) {
    $("saveStatus").textContent = "Unable to save locally";
  }
}

// Validate the whole saved snapshot before restoring any of it.
function load() {
  const validColor = (color) => typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color);
  const validChange = (change) => change && Number.isInteger(change.index) && change.index >= 0 &&
    change.index < SIZE * SIZE && validColor(change.before) && validColor(change.after);
  const validEntry = (entry) => Array.isArray(entry) && entry.every(validChange);
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    if (!data || !Array.isArray(data.artwork) || data.artwork.length !== SIZE * SIZE ||
        !data.artwork.every(validColor) || !Array.isArray(data.undoStack) || !data.undoStack.every(validEntry) ||
        !Array.isArray(data.redoStack) || !data.redoStack.every(validEntry) ||
        !Array.isArray(data.actionLog) || !data.actionLog.every(validEntry)) return;
    artwork = data.artwork;
    undoStack = data.undoStack;
    redoStack = data.redoStack;
    actionLog = data.actionLog;
  } catch (error) {
    $("saveStatus").textContent = "Local save unavailable or invalid";
  }
}

function startStroke() {
  stroke = new Map();
}

function paintCell(index) {
  if (!stroke || stroke.has(index)) return;
  const color = erasing ? WHITE : selectedColor;
  if (artwork[index] === color) return;
  // The first visit captures the original color for this entire stroke.
  stroke.set(index, { index, before: artwork[index], after: color });
  artwork[index] = color;
  showCell(index, color);
}

function recordAction(changes) {
  if (!changes.length) return;
  undoStack.push(changes);
  redoStack = [];
  actionLog.push(changes);
  save();
  updateControls();
}

function finishStroke() {
  if (!stroke) return;
  const changes = [...stroke.values()];
  stroke = null;
  pointerId = null;
  lastCell = null;
  recordAction(changes);
}

function applyChanges(changes, direction) {
  changes.forEach((change) => {
    artwork[change.index] = change[direction];
    showCell(change.index, change[direction]);
  });
}

function undo() {
  if (replaying || stroke || !undoStack.length) return;
  const changes = undoStack.pop();
  applyChanges(changes, "before");
  redoStack.push(changes);
  // Log the visible reversal so replay also reproduces undo and branching.
  actionLog.push(changes.map(({ index, before, after }) => ({ index, before: after, after: before })));
  save();
  updateControls();
}

function redo() {
  if (replaying || stroke || !redoStack.length) return;
  const changes = redoStack.pop();
  applyChanges(changes, "after");
  undoStack.push(changes);
  actionLog.push(changes);
  save();
  updateControls();
}

// Fill gaps between pointer events, even during a fast diagonal drag.
function paintLine(from, to) {
  let x = from % SIZE;
  let y = Math.floor(from / SIZE);
  const endX = to % SIZE;
  const endY = Math.floor(to / SIZE);
  const dx = Math.abs(endX - x);
  const dy = -Math.abs(endY - y);
  const sx = x < endX ? 1 : -1;
  const sy = y < endY ? 1 : -1;
  let error = dx + dy;
  while (true) {
    paintCell(y * SIZE + x);
    if (x === endX && y === endY) break;
    const twice = 2 * error;
    if (twice >= dy) { error += dy; x += sx; }
    if (twice <= dx) { error += dx; y += sy; }
  }
}

function cellAtPointer(event) {
  const rect = grid.getBoundingClientRect();
  const x = Math.floor((event.clientX - rect.left - 1) / (rect.width - 2) * SIZE);
  const y = Math.floor((event.clientY - rect.top - 1) / (rect.height - 2) * SIZE);
  return x >= 0 && x < SIZE && y >= 0 && y < SIZE ? y * SIZE + x : null;
}

grid.addEventListener("pointerdown", (event) => {
  if (replaying || stroke || event.button !== 0) return;
  const index = cellAtPointer(event);
  if (index === null) return;
  event.preventDefault();
  startStroke();
  pointerId = event.pointerId;
  lastCell = index;
  grid.setPointerCapture(event.pointerId);
  paintCell(index);
});

grid.addEventListener("pointermove", (event) => {
  if (!stroke || event.pointerId !== pointerId) return;
  const index = cellAtPointer(event);
  if (index === null) { lastCell = null; return; }
  if (lastCell === null) paintCell(index);
  else paintLine(lastCell, index);
  lastCell = index;
});

function endPointer(event) {
  if (event.pointerId === pointerId) finishStroke();
}
document.addEventListener("pointerup", endPointer);
document.addEventListener("pointercancel", endPointer);
grid.addEventListener("lostpointercapture", endPointer);
window.addEventListener("blur", finishStroke);

COLORS.forEach((color) => {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "swatch";
  button.dataset.color = color;
  button.style.backgroundColor = color;
  button.setAttribute("aria-label", `Select color ${color}`);
  button.addEventListener("click", () => {
    selectedColor = color;
    erasing = false;
    updatePalette();
  });
  $("palette").appendChild(button);
});

$("customColor").addEventListener("input", (event) => {
  selectedColor = event.target.value.toLowerCase();
  erasing = false;
  updatePalette();
});
$("eraser").addEventListener("click", () => { erasing = !erasing; updatePalette(); });
$("undo").addEventListener("click", undo);
$("redo").addEventListener("click", redo);
document.addEventListener("keydown", (event) => {
  if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
  const key = event.key.toLowerCase();
  if (key === "z" || key === "y") {
    event.preventDefault();
    if (key === "y" || event.shiftKey) redo();
    else undo();
  }
});

function stopReplay() {
  if (frame !== null) cancelAnimationFrame(frame);
  frame = null;
  replaying = false;
  lastTime = null;
  credit = 0;
  replaySteps = [];
  showArtwork();
  $("replayStatus").textContent = "Ready to replay";
  updateControls();
}

function replayFrame(time) {
  if (!replaying) return;
  if (lastTime !== null) credit += (time - lastTime) * Number($("speed").value) / 35;
  lastTime = time;
  while (credit >= 1 && replayIndex < replaySteps.length) {
    const change = replaySteps[replayIndex++];
    showCell(change.index, change.after);
    credit--;
  }
  if (replayIndex >= replaySteps.length) {
    stopReplay();
    $("replayStatus").textContent = "Replay complete";
    return;
  }
  frame = requestAnimationFrame(replayFrame);
}

function startReplay() {
  if (replaying || stroke || !actionLog.length) return;
  replaySteps = actionLog.flat();
  if (!replaySteps.length) return;
  replaying = true;
  replayIndex = 0;
  lastTime = null;
  credit = 0;
  pixels.forEach((_, index) => showCell(index, WHITE));
  $("replayStatus").textContent = "Replaying artwork…";
  updateControls();
  frame = requestAnimationFrame(replayFrame);
}

$("replay").addEventListener("click", startReplay);
$("stop").addEventListener("click", stopReplay);
$("clear").addEventListener("click", () => {
  if (!window.confirm("Clear the board and permanently remove its history?")) return;
  if (replaying) stopReplay();
  finishStroke();
  artwork = Array(SIZE * SIZE).fill(WHITE);
  undoStack = [];
  redoStack = [];
  actionLog = [];
  showArtwork();
  $("replayStatus").textContent = "Ready to replay";
  save();
  updateControls();
});

for (let index = 0; index < SIZE * SIZE; index++) {
  const pixel = document.createElement("div");
  pixel.className = "pixel";
  pixel.dataset.index = String(index);
  pixel.dataset.row = String(Math.floor(index / SIZE));
  pixel.dataset.col = String(index % SIZE);
  grid.appendChild(pixel);
  pixels.push(pixel);
}
load();
showArtwork();
updatePalette();
updateControls();
