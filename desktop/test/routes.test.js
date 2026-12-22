"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { routeFor, OPEN_WITH } = require("../scripts/routes.cjs");

test("office files open in their editors", () => {
  assert.equal(routeFor("Report.DOCX"), "/write");
  assert.equal(routeFor("budget.xlsx"), "/sheets");
  assert.equal(routeFor("deck.pptx"), "/slides");
  assert.equal(routeFor("notes.odt"), "/write");
});

test("pdfs open in the pdf viewer", () => {
  assert.equal(routeFor("invoice.pdf"), "/viewer?v=pdf-viewer");
});

test("video and audio open in the player", () => {
  assert.equal(routeFor("clip.mkv"), "/tools/video-player");
  assert.equal(routeFor("song.mp3"), "/tools/video-player");
});

test("everything else opens in the viewer", () => {
  for (const name of ["photo.heic", "data.csv", "readme.md", "archive.zip", "no-extension", "weird.xyz"]) {
    assert.equal(routeFor(name), "/viewer", name);
  }
});

test("open-with list has no duplicates and covers the main formats", () => {
  assert.equal(new Set(OPEN_WITH).size, OPEN_WITH.length);
  for (const ext of ["pdf", "docx", "xlsx", "pptx", "heic", "mp4"]) assert.ok(OPEN_WITH.includes(ext), ext);
});
