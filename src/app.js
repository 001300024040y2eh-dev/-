import {
  activateBackgroundMusic,
  playCardSound,
  playFiveSkipSound,
  playVictorySound,
  updateBackgroundMusic
} from "./sound.js";
import { createPlayerId } from "./player-id.js";

const API_BASE_URL = window.location.hostname === "001300024040y2eh-dev.github.io"
  ? "https://daifugo-online-001300024040y2eh-dev.onrender.com"
  : "";
const lobbyPanel = document.querySelector("#lobby-panel");
const gamePanel = document.querySelector("#game-panel");
const lobbyStatus = document.querySelector("#lobby-status");
const playerNameInput = document.querySelector("#player-name-input");
const roomIdInput = document.querySelector("#room-id-input");
const resumeRoomButton = document.querySelector("#resume-room-button");
const playerCountSelect = document.querySelector("#player-count-select");
const roomShare = document.querySelector("#room-share");
const roomIdDisplay = document.querySelector("#room-id-display");
const copyRoomIdButton = document.querySelector("#copy-room-id-button");
const continueGameButton = document.querySelector("#continue-game-button");
const newGameButton = document.querySelector("#new-game-button");
const handElement = document.querySelector("#hand");
const statusElement = document.querySelector("#status");
const opponentsElement = document.querySelector("#opponents");
const tableCardElement = document.querySelector("#table-card");
const discardNoticeElement = document.querySelector("#discard-notice");
const humanTurnIndicator = document.querySelector("#human-turn-indicator");
const selfName = document.querySelector("#self-name");
const passButton = document.querySelector("#pass-button");
const revolutionButton = document.querySelector("#revolution-button");
const playRevolutionButton = document.querySelector("#play-revolution-button");
const skipActionButton = document.querySelector("#skip-action-button");

let playerId = localStorage.getItem("daifugo-player-id");
if (!playerId) {
  playerId = createPlayerId();
  localStorage.setItem("daifugo-player-id", playerId);
}
let playerName = localStorage.getItem("daifugo-player-name") || "";
let roomId = localStorage.getItem("daifugo-room");
let state = null;
let pollTimer = null;
let pollPending = false;
let actionPending = false;
let stateEpoch = 0;
let pendingGiftCard = null;
let pendingDiscardCard = null;
let selectingRevolution = false;
let selectedRevolutionIds = new Set();
let celebratedWinnerKey = "";
let notifiedGiftKey = "";
let visibleGiftKey = "";

async function api(path, options = {}) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  const response = await fetch(`${API_BASE_URL}${path}`, { ...options, headers });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || "通信エラー");
  return body;
}

function cardLabel(card) {
  return card ? (card.joker ? "ジョーカー" : `${card.suit}${card.rank}`) : "";
}

async function joinRoom(id) {
  playerName = playerNameInput.value.trim();
  if (!playerName) {
    lobbyStatus.textContent = "名前を入力してください";
    return;
  }
  const normalizedRoomId = id.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(normalizedRoomId)) {
    lobbyStatus.textContent = "ルームIDは6文字の英数字で入力してください";
    return;
  }
  lobbyStatus.textContent = "ルームに参加しています...";
  try {
    state = await api("/api/rooms/join", {
      method: "POST",
      body: JSON.stringify({
        roomId: normalizedRoomId,
        name: playerName,
        playerId
      })
    });
    stateEpoch += 1;
    roomId = state.roomId;
    localStorage.setItem("daifugo-player-name", playerName);
    localStorage.setItem("daifugo-room", roomId);
    lobbyPanel.hidden = true;
    gamePanel.hidden = false;
    render();
    startPolling();
  } catch (error) {
    lobbyStatus.textContent = error.message;
  }
}

async function createRoom() {
  playerName = playerNameInput.value.trim();
  if (!playerName) {
    lobbyStatus.textContent = "名前を入力してください";
    return;
  }
  lobbyStatus.textContent = "";
  try {
    state = await api("/api/rooms", {
      method: "POST",
      body: JSON.stringify({
        playerCount: Number(playerCountSelect.value),
        name: playerName,
        playerId
      })
    });
    stateEpoch += 1;
    roomId = state.roomId;
    localStorage.setItem("daifugo-player-name", playerName);
    localStorage.setItem("daifugo-room", roomId);
    lobbyPanel.hidden = true;
    gamePanel.hidden = false;
    render();
    startPolling();
  } catch (error) {
    lobbyStatus.textContent = error.message;
  }
}

function startPolling() {
  if (pollTimer) window.clearInterval(pollTimer);
  pollRoom();
  pollTimer = window.setInterval(pollRoom, 700);
}

async function pollRoom() {
  if (!roomId || !playerId || pollPending) return;
  pollPending = true;
  const requestEpoch = stateEpoch;
  try {
    const nextState = await api(`/api/rooms/${roomId}/${playerId}`);
    if (requestEpoch !== stateEpoch || actionPending) return;
    const changed = JSON.stringify(nextState) !== JSON.stringify(state);
    if (
      nextState.skippedPlayer !== null &&
      nextState.skippedPlayer !== state?.skippedPlayer
    ) {
      playFiveSkipSound();
    }
    state = nextState;
    if (changed) render();
  } catch (error) {
    statusElement.textContent = error.message;
  } finally {
    pollPending = false;
  }
}

function canCompleteRevolution(value) {
  if (!state) return false;
  return state.revolutionOptions.includes(value);
}

function render() {
  if (!state) return;
  celebrateIfWon();
  notifyReceivedGift();
  updateBackgroundMusic(
    state.elevenBackActive,
    state.revolutionActive
  );
  roomIdDisplay.textContent = state.roomId;
  roomShare.hidden = state.finished;
  continueGameButton.hidden = !state.finished || !state.isHost;
  newGameButton.hidden = !state.finished || !state.isHost;
  selfName.textContent = `${state.names[state.seat]}（あなた）`;
  const waiting = state.waiting;
  statusElement.textContent = waiting
    ? `ルーム ${roomId} ／待機中（${state.playerCount}/${state.targetPlayerCount}人）`
    : state.finished
      ? `ゲーム終了！${gameResultText()}`
      : state.currentPlayer === state.seat
        ? "あなたの手番です"
        : `${state.names[state.currentPlayer]}の手番です`;

  opponentsElement.replaceChildren();
  state.opponents.forEach((opponent) => {
    const article = document.createElement("article");
    article.className = `opponent${opponent.hasTurn ? " active-turn" : ""}`;
    const name = document.createElement("h2");
    name.textContent = opponent.name;
    const count = document.createElement("span");
    count.className = "card-count";
    count.textContent = `${opponent.cardCount}枚`;
    const turn = document.createElement("span");
    turn.className = "turn-indicator";
    turn.textContent = "手番";
    turn.hidden = !opponent.hasTurn;
    article.append(name, turn, count);
    if (state.passedPlayers.includes(opponent.seat)) {
      const passed = document.createElement("span");
      passed.className = "pass-indicator";
      passed.textContent = "[パス]";
      article.append(passed);
    }
    opponentsElement.append(article);
  });

  tableCardElement.replaceChildren();
  const visibleCards = state.tableCard === null && state.lastCut
    ? state.lastCut.cards
    : state.tableCards.length > 0
    ? state.tableCards
    : state.tableCard ? [state.tableCard] : [];
  tableCardElement.className =
    `table-card${state.tableCard === null && state.lastCut ? " cut-display" : ""}`;
  if (visibleCards.length > 1) {
    const group = document.createElement("div");
    group.className = "table-cards";
    group.setAttribute("aria-label", `出されたカード: ${visibleCards.map(cardLabel).join("、")}`);
    visibleCards.forEach((card) => {
      const playedCard = document.createElement("div");
      playedCard.className =
        `table-played-card${card.joker || ["♥", "♦"].includes(card.suit) ? " red" : ""}`;
      playedCard.setAttribute("aria-label", cardLabel(card));
      if (card.joker) {
        const image = document.createElement("img");
        image.className = "joker-image";
        image.src = "./joker.svg";
        image.alt = "";
        playedCard.append(image);
      } else {
        playedCard.textContent = cardLabel(card);
      }
      group.append(playedCard);
    });
    tableCardElement.append(group);
  } else if (visibleCards[0]?.joker) {
    const image = document.createElement("img");
    image.className = "joker-image";
    image.src = "./joker.svg";
    image.alt = "ジョーカー";
    tableCardElement.append(image);
  } else if (visibleCards[0]) {
    tableCardElement.textContent = cardLabel(visibleCards[0]);
  }

  discardNoticeElement.replaceChildren();
  discardNoticeElement.hidden = !state.lastDiscard;
  if (state.lastDiscard) {
    const message = document.createElement("span");
    message.textContent =
      `${state.names[state.lastDiscard.fromSeat]} が10捨て！`;
    const discardedCard = document.createElement("span");
    discardedCard.className =
      `discarded-card${state.lastDiscard.card.joker || ["♥", "♦"].includes(state.lastDiscard.card.suit) ? " red" : ""}`;
    discardedCard.textContent = cardLabel(state.lastDiscard.card);
    discardedCard.setAttribute("aria-label", `捨てられたカード: ${cardLabel(state.lastDiscard.card)}`);
    discardNoticeElement.append(message, discardedCard);
  }

  humanTurnIndicator.hidden = waiting || state.finished || state.currentPlayer !== state.seat;
  handElement.replaceChildren();
  const actionCard = pendingGiftCard ?? pendingDiscardCard;
  state.hand.forEach((card) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `card${card.joker ? " joker-card" : ["♥", "♦"].includes(card.suit) ? " red" : ""}`;
    if (card.joker) {
      const image = document.createElement("img");
      image.className = "joker-image";
      image.src = "./joker.svg";
      image.alt = "";
      button.append(image);
    } else {
      button.textContent = cardLabel(card);
    }
    button.classList.toggle("revolution-selected", selectedRevolutionIds.has(card.id));
    button.classList.toggle(
      "gift-received",
      visibleGiftKey === `${roomId}:${state.receivedGift?.giftId}:${state.receivedGift?.cardId}` &&
      state.receivedGift?.cardId === card.id
    );
    button.disabled = actionPending || waiting || state.finished || state.currentPlayer !== state.seat ||
      (actionCard
        ? card.id === actionCard.id
        : selectingRevolution
          ? !revolutionCardSelectable(card)
          : !state.playableCardIds.includes(card.id));

    button.addEventListener("click", () => handleCard(card));
    handElement.append(button);
  });

  revolutionButton.hidden = waiting || state.finished || state.currentPlayer !== state.seat;
  revolutionButton.disabled = actionPending || !state.hand.some((card) =>
    !card.joker && canCompleteRevolution(card.value)
  );
  revolutionButton.textContent = selectingRevolution ? "革命選択を解除" : "革命を選択";
  playRevolutionButton.hidden = !selectingRevolution;
  playRevolutionButton.disabled = actionPending || selectedRevolutionIds.size !== 4;
  passButton.disabled = actionPending || !state.canPass || waiting || Boolean(actionCard);
  skipActionButton.hidden = !actionCard;
  skipActionButton.disabled = actionPending;
  skipActionButton.textContent = pendingDiscardCard ? "捨てない" : "渡さない";
  if (pendingGiftCard) {
    statusElement.textContent = `${pendingGiftCard.value === 4 ? "4戻し" : "7渡し"}：渡すカードを選んでください`;
  } else if (pendingDiscardCard) {
    statusElement.textContent = "10捨て：捨てるカードを選んでください";
  }

  activateBackgroundMusic();
  updateTableFlags();
}

function revolutionCardSelectable(card) {
  const selected = state.hand.filter((handCard) => selectedRevolutionIds.has(handCard.id));
  const selectedNatural = selected.find((handCard) => !handCard.joker);
  if (card.joker) return selectedNatural !== undefined;
  if (selectedNatural) return selectedNatural.value === card.value;
  return canCompleteRevolution(card.value);
}

function notifyReceivedGift() {
  if (!state.receivedGift) return;
  const gift = state.receivedGift;
  const giftKey = `${roomId}:${gift.giftId}:${gift.cardId}`;
  if (giftKey === notifiedGiftKey) return;
  notifiedGiftKey = giftKey;
  visibleGiftKey = giftKey;
  statusElement.textContent =
    `${gift.effect}で ${cardLabel(gift.card)} があなたに渡されました！`;
  window.setTimeout(() => {
    visibleGiftKey = "";
    render();
  }, 3500);
}

function gameResultText() {
  if (!state.winners.length) return "";
  return state.winners.map((winner, index) =>
    `${index + 1}位：${state.names[winner]}`
  ).join(" ／ ");
}

function celebrateIfWon() {
  if (!state.winners.includes(state.seat)) return;
  const winnerKey = `${roomId}:${state.winners.join("-")}`;
  if (winnerKey === celebratedWinnerKey) return;
  celebratedWinnerKey = winnerKey;
  playVictorySound();
  showPartyCelebration();
}

function showPartyCelebration() {
  const overlay = document.querySelector("#celebration-overlay");
  if (!overlay) return;
  overlay.hidden = false;
  overlay.querySelectorAll(".celebration-confetti").forEach((piece) => piece.remove());

  const colors = ["#fde047", "#fb7185", "#60a5fa", "#34d399", "#f472b6", "#f97316"];
  for (let index = 0; index < 72; index += 1) {
    const piece = document.createElement("span");
    piece.className = "celebration-confetti";
    piece.style.setProperty("--confetti-x", `${Math.round(Math.random() * 100)}vw`);
    piece.style.setProperty("--confetti-delay", `${(Math.random() * 0.35).toFixed(2)}s`);
    piece.style.setProperty("--confetti-duration", `${(1.8 + Math.random() * 1.6).toFixed(2)}s`);
    piece.style.setProperty("--confetti-color", colors[index % colors.length]);
    piece.style.setProperty("--confetti-spin", `${Math.round(Math.random() * 720 - 360)}deg`);
    piece.style.left = `${Math.random() * 100}%`;
    piece.style.animationDelay = piece.style.getPropertyValue("--confetti-delay");
    piece.style.animationDuration = piece.style.getPropertyValue("--confetti-duration");
    overlay.append(piece);
  }

  window.setTimeout(() => {
    overlay.hidden = true;
    overlay.querySelectorAll(".celebration-confetti").forEach((piece) => piece.remove());
  }, 4200);
}

function updateTableFlags() {
  const flags = [
    state.elevenBackActive ? "イレブンバック中" : "",
    state.revolutionActive ? "革命中" : ""
  ].filter(Boolean).join(" ／ ");
  if (flags) statusElement.textContent += ` ／ ${flags}`;
  if (state.lastCut) {
    statusElement.textContent += ` ／ ${state.lastCut.effect}`;
  }
}

async function handleCard(card) {
  if (actionPending) return;
  if (pendingGiftCard) {
    const giftCardId = card.id;
    const playedCard = pendingGiftCard;
    pendingGiftCard = null;
    await act({ type: "play", cardIds: [playedCard.id], giftCardId });
    return;
  }
  if (pendingDiscardCard) {
    const discardCardId = card.id;
    const playedCard = pendingDiscardCard;
    pendingDiscardCard = null;
    await act({ type: "play", cardIds: [playedCard.id], discardCardId });
    return;
  }
  if (selectingRevolution) {
    if (selectedRevolutionIds.has(card.id)) {
      selectedRevolutionIds.delete(card.id);
    } else if (selectedRevolutionIds.size < 4 && revolutionCardSelectable(card)) {
      if (!card.joker) {
        const selectedNatural = state.hand.find((handCard) =>
          !handCard.joker && selectedRevolutionIds.has(handCard.id)
        );
        if (selectedNatural && selectedNatural.value !== card.value) {
          selectedRevolutionIds.clear();
        }
      }
      selectedRevolutionIds.add(card.id);
    }
    render();
    return;
  }
  if (card.value === 4 || card.value === 7) {
    pendingGiftCard = card;
    render();
    return;
  }
  if (card.value === 10) {
    pendingDiscardCard = card;
    render();
    return;
  }
  await act({ type: "play", cardIds: [card.id] });
}

async function act(payload) {
  if (actionPending) return;
  actionPending = true;
  render();
  let actionError = null;
  try {
    const previousSkippedPlayer = state?.skippedPlayer ?? null;
    state = await api("/api/action", {
      method: "POST",
      body: JSON.stringify({ roomId, playerId, ...payload })
    });
    stateEpoch += 1;
    playCardSound(payload.cardIds?.length === 4);
    if (
      state.skippedPlayer !== null &&
      state.skippedPlayer !== previousSkippedPlayer
    ) {
      playFiveSkipSound();
    }
    selectedRevolutionIds.clear();
    selectingRevolution = false;
  } catch (error) {
    actionError = error;
  } finally {
    actionPending = false;
    render();
    if (actionError) statusElement.textContent = actionError.message;
  }
}

async function restartGame(mode) {
  continueGameButton.disabled = true;
  newGameButton.disabled = true;
  try {
    state = await api("/api/rooms/join", {
      method: "POST",
      body: JSON.stringify({ roomId, name: playerName, playerId, restartMode: mode })
    });
    stateEpoch += 1;
    pendingGiftCard = null;
    pendingDiscardCard = null;
    selectedRevolutionIds.clear();
    selectingRevolution = false;
    render();
  } catch (error) {
    statusElement.textContent = error.message;
  } finally {
    continueGameButton.disabled = false;
    newGameButton.disabled = false;
  }
}

document.querySelector("#create-room-button").addEventListener("click", createRoom);
document.querySelector("#join-room-button").addEventListener("click", () =>
  joinRoom(roomIdInput.value)
);
resumeRoomButton.addEventListener("click", () => joinRoom(roomId));
continueGameButton.addEventListener("click", () => restartGame("continue"));
newGameButton.addEventListener("click", () => restartGame("new"));
copyRoomIdButton.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(state.roomId);
    copyRoomIdButton.textContent = "コピーしました";
    window.setTimeout(() => {
      copyRoomIdButton.textContent = "コピー";
    }, 1500);
  } catch {
    lobbyStatus.textContent = `ルームID: ${state.roomId}`;
  }
});
passButton.addEventListener("click", () => act({ type: "pass" }));
revolutionButton.addEventListener("click", () => {
  selectingRevolution = !selectingRevolution;
  selectedRevolutionIds.clear();
  render();
});
playRevolutionButton.addEventListener("click", () =>
  act({ type: "play", cardIds: [...selectedRevolutionIds] })
);
skipActionButton.addEventListener("click", () => {
  if (pendingGiftCard) {
    const card = pendingGiftCard;
    pendingGiftCard = null;
    act({ type: "play", cardIds: [card.id] });
  } else if (pendingDiscardCard) {
    const card = pendingDiscardCard;
    pendingDiscardCard = null;
    act({ type: "play", cardIds: [card.id] });
  }
});
document.addEventListener("pointerdown", activateBackgroundMusic, { once: true });

playerNameInput.value = playerName;
resumeRoomButton.hidden = !roomId;
if (roomId) resumeRoomButton.textContent = `前回のルーム（${roomId}）に戻る`;
