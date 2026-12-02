import assert from "node:assert/strict";
import test from "node:test";
import { createServer } from "../server.js";

const pagesOrigin = "https://001300024040y2eh-dev.github.io";

test("GitHub Pages can preflight API requests", async (t) => {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const { port } = server.address();
  const response = await fetch(`http://127.0.0.1:${port}/api/rooms`, {
    method: "OPTIONS",
    headers: { Origin: pagesOrigin }
  });

  assert.equal(response.status, 204);
  assert.equal(response.headers.get("access-control-allow-origin"), pagesOrigin);
  assert.match(response.headers.get("access-control-allow-methods"), /POST/);
});

test("GitHub Pages can create rooms through the API", async (t) => {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const { port } = server.address();
  const response = await fetch(`http://127.0.0.1:${port}/api/rooms`, {
    method: "POST",
    headers: {
      Origin: pagesOrigin,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      playerCount: 4,
      name: "test",
      playerId: "00000000-0000-4000-8000-000000000001"
    })
  });
  const room = await response.json();

  assert.equal(response.status, 201);
  assert.equal(response.headers.get("access-control-allow-origin"), pagesOrigin);
  assert.equal(room.playerCount, 1);
});
