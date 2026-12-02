import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  getBackgroundMusicMode,
  parseMidiFile
} from "../src/sound.js";

test("11-back music takes priority over revolution music", () => {
  assert.equal(getBackgroundMusicMode(true, true), "tense");
  assert.equal(getBackgroundMusicMode(true, false), "tense");
  assert.equal(getBackgroundMusicMode(false, true), "revolution");
  assert.equal(getBackgroundMusicMode(false, false), "normal");
});

test("the public-domain Chopin score MIDI parses into a complete performance", async () => {
  const file = await readFile(
    new URL("../assets/chopin-revolutionary.mid", import.meta.url)
  );
  const buffer = file.buffer.slice(
    file.byteOffset,
    file.byteOffset + file.byteLength
  );
  const score = parseMidiFile(buffer);

  assert.ok(score.notes.length > 2000);
  assert.ok(score.duration > 120 && score.duration < 130);
  assert.ok(score.notes.every((note) =>
    note.start >= 0 &&
    note.end > note.start &&
    note.pitch >= 0 &&
    note.pitch <= 127
  ));
});

test("the public-domain Beethoven Fifth first-movement MIDI parses", async () => {
  const file = await readFile(
    new URL("../assets/beethoven-symphony5-1.mid", import.meta.url)
  );
  const buffer = file.buffer.slice(
    file.byteOffset,
    file.byteOffset + file.byteLength
  );
  const score = parseMidiFile(buffer);

  assert.ok(score.notes.length > 8000);
  assert.ok(score.duration > 300 && score.duration < 330);

  const openingTheme = score.notes
    .filter((note) => note.channel === 2 && note.start < 2)
    .map((note) => note.pitch);
  assert.deepEqual(openingTheme, [67, 67, 67, 63, 65, 65, 65, 62]);
});

test("the Haydn Surprise Andante excerpt is a packaged MP3 stream", async () => {
  const file = await readFile(
    new URL("../assets/haydn-surprise-andante.mp3", import.meta.url)
  );

  assert.ok(file.length > 1_000_000);
  assert.equal(file[0], 0xff);
  assert.equal(file[1] & 0xe0, 0xe0);
});

test("the 5-skip crowd cheer is a packaged MP3 stream", async () => {
  const file = await readFile(
    new URL("../assets/crowd-yay.mp3", import.meta.url)
  );

  assert.ok(file.length > 100_000);
  assert.equal(file[0], 0xff);
  assert.equal(file[1] & 0xe0, 0xe0);
});
