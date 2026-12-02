import test from "node:test";
import assert from "node:assert/strict";
import { createPlayerId } from "../src/player-id.js";

test("player IDs use the native UUID generator when available", () => {
  const expected = "native-player-id";
  assert.equal(createPlayerId({ randomUUID: () => expected }), expected);
});

test("player IDs fall back to secure random bytes when randomUUID is unavailable", () => {
  let generated = false;
  const playerId = createPlayerId({
    getRandomValues(bytes) {
      generated = true;
      bytes.fill(0);
      return bytes;
    }
  });

  assert.equal(generated, true);
  assert.match(playerId, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});
