import http from "node:http";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { DaifugoGame } from "./src/game.js";

const PORT = Number(process.env.PORT || 4173);
const ROOT = process.cwd();
const GITHUB_PAGES_ORIGIN = "https://001300024040y2eh-dev.github.io";
const rooms = new Map();
let giftSequence = 0;

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
  ".mp3": "audio/mpeg",
  ".mid": "audio/midi"
};


function sendJson(response, status, data) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": GITHUB_PAGES_ORIGIN,
    "Cache-Control": "no-store"
  });
  response.end(JSON.stringify(data));
}

async function readJson(request) {
  let body = "";
  for await (const chunk of request) body += chunk;
  if (!body) return {};
  return JSON.parse(body);
}

function createRoomId() {
  let id;
  do id = randomBytes(3).toString("hex").toUpperCase();
  while (rooms.has(id));
  return id;
}

function publicRoomState(room, playerId) {
  const seat = room.players.findIndex((player) => player.id === playerId);
  if (seat < 0) return null;
  const names = room.players.map((player) => player.name);
  const game = room.game;
  const hand = game ? game.hands[seat] : [];
  const receivedGift = room.lastGift?.recipientSeat === seat
    ? {
      ...room.lastGift,
      card: hand.find((card) => card.id === room.lastGift.cardId) ?? null
    }
    : null;
  const revolutionOptions = game
    ? (() => {
      if (game.finished || game.currentPlayer !== seat) return [];
      const options = [];
      for (let rank = 3; rank <= 15; rank += 1) {
        const naturals = hand.filter((card) =>
          !card.joker && card.value === rank
        );
        const jokers = hand.filter((card) => card.joker);
        const cards = [
          ...naturals.slice(0, 4),
          ...jokers.slice(0, Math.max(0, 4 - naturals.length))
        ];
        if (cards.length === 4 && game.canPlay(seat, cards)) {
          options.push(rank);
        }
      }
      return options;
    })()
    : [];
  const now = Date.now();
  const lastCut = room.lastCut && room.lastCut.expiresAt > now
    ? room.lastCut
    : null;
  const lastDiscard = room.lastDiscard && room.lastDiscard.expiresAt > now
    ? room.lastDiscard
    : null;
  const opponents = room.players.map((player, index) => ({
    seat: index,
    name: player.name,
    cardCount: game ? game.hands[index].length : 0,
    hasTurn: Boolean(game && !game.finished && game.currentPlayer === index)
  })).filter((_, index) => index !== seat);

  return {
    roomId: room.id,
    seat,
    isHost: room.hostId === playerId,
    names,
    playerCount: room.players.length,
    targetPlayerCount: room.playerCount,
    waiting: room.players.length < room.playerCount,
    hand,
    opponents,
    tableCard: game?.tableCard ?? null,
    tableCards: game?.tableCards ?? [],
    elevenBackActive: game?.elevenBackActive ?? false,
    revolutionActive: game?.revolutionActive ?? false,
    passedPlayers: game ? [...game.passedPlayers] : [],
    skippedPlayer: game?.skippedPlayer ?? null,
    currentPlayer: game?.currentPlayer ?? null,
    leadPlayer: game?.leadPlayer ?? null,
    finished: game?.finished ?? false,
    winners: game?.winners ?? [],
    lastPlacePlayer: game?.lastPlacePlayer ?? null,
    canPass: Boolean(game && game.currentPlayer === seat && !game.finished),
    revolutionOptions,
    receivedGift,
    lastCut,
    lastDiscard,
    playableCardIds: game
      ? hand.filter((card) => game.canPlay(seat, card)).map((card) => card.id)
      : []
  };
}

async function handleApi(request, response, url) {
  if (request.method === "POST" && url.pathname === "/api/rooms") {
    const body = await readJson(request);
    const playerCount = Number(body.playerCount || 4);
    const name = String(body.name || "").trim();
    const playerId = String(body.playerId || "");
    if (!name || name.length > 16 || !playerId) {
      return sendJson(response, 400, { error: "名前を入力してください" });
    }
    if (!Number.isInteger(playerCount) || playerCount < 3 || playerCount > 5) {
      return sendJson(response, 400, { error: "プレイ人数は3〜5人で指定してください" });
    }
    const id = createRoomId();
    const room = {
      id,
      playerCount,
      hostId: playerId,
      players: [{ id: playerId, name }],
      game: null
    };
    rooms.set(id, room);
    return sendJson(response, 201, publicRoomState(room, playerId));
  }

  if (request.method === "POST" && url.pathname === "/api/rooms/join") {
    const { roomId, name, playerId, restartMode = null } = await readJson(request);
    const room = rooms.get(String(roomId || "").trim().toUpperCase());
    if (!room) return sendJson(response, 404, { error: "ルームが見つかりません" });
    const normalizedName = String(name || "").trim();
    if (!normalizedName || normalizedName.length > 16 || !playerId) {
      return sendJson(response, 400, { error: "名前を入力してください" });
    }
    if (restartMode !== null && !["continue", "new"].includes(restartMode)) {
      return sendJson(response, 400, { error: "再戦方法が無効です" });
    }
    const alreadyJoined = room.players.some((player) => player.id === playerId);
    if (room.game && !alreadyJoined) {
      return sendJson(response, 409, { error: "このルームは開始済みです" });
    }
    if (!alreadyJoined) {
      if (room.players.length >= room.playerCount) {
        return sendJson(response, 409, { error: "ルームは満員です" });
      }
      room.players.push({ id: playerId, name: normalizedName });
    }
    if (restartMode !== null) {
      if (!alreadyJoined || room.hostId !== playerId) {
        return sendJson(response, 403, { error: "再戦を開始できるのはルーム作成者だけです" });
      }
      if (!room.game?.finished) {
        return sendJson(response, 409, { error: "ゲーム終了後に再戦を開始できます" });
      }
      const previousGame = room.game;
      const nextGame = new DaifugoGame({ playerCount: room.playerCount });
      if (restartMode === "continue") {
        const richSeat = previousGame.winners[0];
        const poorSeat = previousGame.lastPlacePlayer;
        if (
          !Number.isInteger(richSeat) ||
          !Number.isInteger(poorSeat) ||
          richSeat < 0 ||
          richSeat >= room.playerCount ||
          poorSeat < 0 ||
          poorSeat >= room.playerCount ||
          richSeat === poorSeat
        ) {
          return sendJson(response, 409, { error: "前回の順位からカード交換を決められません" });
        }
        if (!nextGame.exchangeGrandAndPoorCards(richSeat, poorSeat)) {
          return sendJson(response, 409, { error: "前回の順位からカード交換を決められません" });
        }
      }
      room.game = nextGame;
      room.lastGift = null;
      room.lastCut = null;
      room.lastDiscard = null;
    }
    if (room.players.length === room.playerCount) {
      room.game ??= new DaifugoGame({ playerCount: room.playerCount });
    }
    return sendJson(response, 200, publicRoomState(room, playerId));
  }

  const roomMatch = url.pathname.match(/^\/api\/rooms\/([A-Z0-9]+)\/([a-f0-9-]+)$/);
  if (request.method === "GET" && roomMatch) {
    const room = rooms.get(roomMatch[1]);
    const playerId = roomMatch[2];
    if (!room || !room.players.some((player) => player.id === playerId)) {
      return sendJson(response, 404, { error: "ルームが見つかりません" });
    }
    return sendJson(response, 200, publicRoomState(room, playerId));
  }

  if (request.method === "POST" && url.pathname === "/api/action") {
    const { roomId, playerId, type, cardIds, giftCardId, discardCardId } = await readJson(request);
    const room = rooms.get(String(roomId || "").toUpperCase());
    if (!room?.game) return sendJson(response, 404, { error: "ゲームが見つかりません" });
    const seat = room.players.findIndex((player) => player.id === playerId);
    if (seat < 0) return sendJson(response, 403, { error: "このルームに参加していません" });
    let acted = false;
    let giftCardBefore = null;
    let discardCardBefore = null;
    let playedCardBefore = null;
    let wasElevenBackActive = false;
    let wasRevolutionActive = false;
    let wasJokerOnTable = false;
    let cardsToPlay = null;
    if (type === "pass") {
      acted = room.game.pass(seat);
    } else if (type === "play" && Array.isArray(cardIds) && cardIds.length > 0) {
      const cards = cardIds.map((id) =>
        room.game.hands[seat].find((card) => card.id === id)
      );
      if (cards.some((card) => !card)) {
        return sendJson(response, 400, { error: "カードが無効です" });
      }
      cardsToPlay = cards;
      wasElevenBackActive = room.game.elevenBackActive;
      wasRevolutionActive = room.game.revolutionActive;
      wasJokerOnTable = room.game.tableCard?.joker === true;
      playedCardBefore = cards.length === 4
        ? cards.find((card) => !card.joker)
        : cards[0];
      giftCardBefore = giftCardId
        ? room.game.hands[seat].find((card) => card.id === giftCardId)
        : null;
      discardCardBefore = discardCardId
        ? room.game.hands[seat].find((card) => card.id === discardCardId)
        : null;
      acted = room.game.play(seat, cards, giftCardId ?? null, discardCardId ?? null);
    }
    if (!acted) return sendJson(response, 409, { error: "操作できません" });
    if (playedCardBefore?.value === 10 && discardCardBefore) {
      room.lastDiscard = {
        discardId: ++giftSequence,
        card: discardCardBefore,
        fromSeat: seat,
        expiresAt: Date.now() + 4000
      };
    }
    if (cardsToPlay) {
      const cutCard = cardsToPlay.length === 1 ? cardsToPlay[0] : null;
      const immediatelyCut = Boolean(cutCard && (
        cutCard.value === 8 ||
        (cutCard.value === 15 &&
          wasElevenBackActive &&
          wasRevolutionActive) ||
        (cutCard.value === 3 &&
          (wasJokerOnTable || wasElevenBackActive || wasRevolutionActive)) ||
        room.game.tableCard === null
      ));
      if (immediatelyCut) {
        let effect = "場切り";
        if (cutCard.value === 8) effect = "8切り";
        else if (cutCard.value === 3 && wasElevenBackActive) {
          effect = "イレブンバック中の3切り";
        } else if (cutCard.value === 3 && wasJokerOnTable) {
          effect = "ジョーカーを切った3";
        } else if (cutCard.value === 3 && wasRevolutionActive) {
          effect = "革命中の3切り";
        } else if (cutCard.value === 15 && wasElevenBackActive && wasRevolutionActive) {
          effect = "2切り";
        }
        room.lastCut = {
          cutId: ++giftSequence,
          effect,
          cards: cardsToPlay,
          fromSeat: seat,
          expiresAt: Date.now() + 4000
        };
      } else if (cardsToPlay.length === 4) {
        room.lastCut = null;
      } else {
        room.lastCut = null;
      }
    }
    if (giftCardBefore && playedCardBefore) {
      const recipientSeat = playedCardBefore.value === 4
        ? room.game.getPreviousActivePlayer(seat)
        : playedCardBefore.value === 7
          ? room.game.getNextActivePlayer(seat)
          : null;
      if (recipientSeat !== null) {
        room.lastGift = {
          giftId: ++giftSequence,
          recipientSeat,
          cardId: giftCardBefore.id,
          effect: playedCardBefore.value === 4 ? "4戻し" : "7渡し",
          fromSeat: seat
        };
      }
    }
    return sendJson(response, 200, publicRoomState(room, playerId));
  }

  return sendJson(response, 404, { error: "APIが見つかりません" });
}

async function handleRequest(request, response) {
  const url = new URL(request.url, `http://${request.headers.host || "localhost"}`);
  try {
    if (request.method === "OPTIONS" && url.pathname.startsWith("/api/")) {
      response.writeHead(204, {
        "Access-Control-Allow-Origin": GITHUB_PAGES_ORIGIN,
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
        "Access-Control-Max-Age": "86400"
      });
      response.end();
      return;
    }
    if (url.pathname.startsWith("/api/")) {
      await handleApi(request, response, url);
      return;
    }
    let pathname = url.pathname === "/" ? "/index.html" : url.pathname;
    pathname = normalize(decodeURIComponent(pathname)).replace(/^(\.\.[/\\])+/, "");
    const filePath = join(ROOT, pathname);
    if (!filePath.startsWith(ROOT)) return sendJson(response, 403, { error: "禁止されています" });
    const content = await readFile(filePath);
    response.writeHead(200, {
      "Content-Type": mimeTypes[extname(filePath)] || "application/octet-stream",
      "Cache-Control": "no-cache"
    });
    response.end(content);
  } catch (error) {
    if (error instanceof SyntaxError) {
      sendJson(response, 400, { error: "不正なJSONです" });
    } else if (error.code === "ENOENT") {
      sendJson(response, 404, { error: "ファイルが見つかりません" });
    } else {
      console.error(error);
      sendJson(response, 500, { error: "サーバーエラー" });
    }
  }
}

export function createServer() {
  return http.createServer(handleRequest);
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  createServer().listen(PORT, "0.0.0.0", () => {
    console.log(`大富豪オンライン対戦サーバー: http://localhost:${PORT}`);
  });
}
