"use strict";

const byId = (id) => document.getElementById(id);
const deck = JSON.parse(byId("deck-data").textContent);
const cards = deck.cards;

byId("deck-data").remove();

let screen = "home";
let drawPile = [];
let hand = [];
let turn = 1;
let skipped = 0;
const played = new Set();
const screens = ["home", "selection", "poster-wall", "reveal", "finished"];
let picker = "selection";
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
let wallAutoplay = !reducedMotion.matches;
let wallOffset = 0;
let wallColumns = 0;
let wallRowHeight = 0;
let lastWallTop = 0;
let tabbingThroughWall = false;
let wallFrame = 0;
let wallIntroduced = false;
let sceneAnimations = [];

function settleScene() {
  for (const animation of sceneAnimations) animation.cancel();
  sceneAnimations = [];
}

function animateScene(element, frames, options) {
  sceneAnimations.push(element.animate(frames, options));
}

function makeImage(src, alt = "") {
  const img = document.createElement("img");
  img.alt = alt;
  img.width = 750;
  img.height = 1051;
  img.src = src;
  return img;
}

function showScreen(next, focusId) {
  settleScene();
  const scroller = byId("wall-scroll");
  if (screen === "poster-wall") wallOffset = scroller.scrollTop;
  screen = next;
  const inCinema = picker === "poster-wall";
  document.body.classList.toggle("cinema", inCinema);
  document.querySelector('meta[name="theme-color"]').content = inCinema ? "#08090b" : "#f6f1e7";
  for (const id of screens) byId(id).hidden = id !== next;
  byId("end-game").hidden = next === "home" || next === "finished";
  byId("game-status").textContent = next === "home" || next === "finished"
    ? cards.length + " 张双面卡" : "已翻开 " + played.size + " / " + cards.length + " 张";
  window.scrollTo(0, 0);
  if (next === "poster-wall") {
    measureWallRows();
    scroller.scrollTop = wallOffset;
    lastWallTop = scroller.scrollTop;
  }
  byId(focusId).focus({preventScroll: true});
  syncWallMotion();
}

function shuffledCards() {
  const pile = [...cards];
  for (let i = pile.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pile[i], pile[j]] = [pile[j], pile[i]];
  }
  return pile;
}

function posterButton(card, onWall) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = onWall ? "wall-card" : "poster-button";
  button.dataset.cardId = card.id;
  button.setAttribute("aria-label", "翻开海报：《" + card.label + "》");
  const image = makeImage(onWall && card.thumb ? card.thumb : card.poster);
  button.append(image);
  if (onWall) {
    image.loading = "lazy";
    image.decoding = "async";
    const caption = document.createElement("span");
    caption.className = "wall-caption";
    caption.textContent = card.label;
    button.append(caption);
  }
  button.addEventListener("click", () => revealCard(card, image));
  return button;
}

function showTable() {
  picker = "selection";
  byId("table").replaceChildren(...hand.map(card => posterButton(card, false)));
  byId("turn-label").textContent = "第 " + turn + " 轮选牌";
  showScreen("selection", "selection-title");
}

function showWall() {
  picker = "poster-wall";
  const grid = byId("wall-grid");
  if (!grid.childElementCount) grid.append(...cards.map(card => posterButton(card, true)));
  for (const button of grid.children) {
    const id = Number(button.dataset.cardId);
    button.disabled = played.has(id);
    button.setAttribute("aria-label", (button.disabled ? "已翻开：" : "翻开海报：") + "《" + cards[id - 1].label + "》");
  }
  byId("wall-remaining").textContent = "第 " + turn + " 轮 · 剩余 " + (cards.length - played.size) + " / " + cards.length + " 张";
  showScreen("poster-wall", "wall-title");
  if (!wallIntroduced) {
    wallIntroduced = true;
    introducePosters(grid);
  }
}

function introducePosters(grid) {
  if (reducedMotion.matches || !grid.animate) return;
  const viewport = byId("wall-scroll").getBoundingClientRect();
  const visible = Array.from(grid.children).filter(button => {
    const box = button.getBoundingClientRect();
    return box.top < viewport.bottom && box.bottom > viewport.top;
  });
  visible.forEach((button, index) => {
    animateScene(button, [{opacity: 0.18, transform: "translateY(10px)"}, {opacity: 1, transform: "none"}], {
      id: "wall-arrival", duration: 350, delay: Math.min(index * 22, 240),
      easing: "cubic-bezier(.2,.75,.3,1)", fill: "backwards"
    });
  });
}

function startGame(firstPicker) {
  drawPile = shuffledCards();
  hand = drawPile.splice(-3);
  played.clear();
  turn = 1;
  skipped = 0;
  wallOffset = 0;
  byId("wall-grid").replaceChildren();
  tabbingThroughWall = false;
  wallIntroduced = false;
  if (firstPicker === "poster-wall") showWall();
  else showTable();
}

const questionWords = typeof Intl.Segmenter === "function"
  ? new Intl.Segmenter("zh-CN", {granularity: "word"}) : null;

function setQuestion(element, text) {
  const content = document.createDocumentFragment();
  for (const paragraph of text.split("\n")) {
    if (content.childNodes.length) content.append("\n");
    const line = document.createElement("span");
    line.className = "question-paragraph";
    if (questionWords) {
      for (const {segment, isWordLike} of questionWords.segment(paragraph)) {
        if (isWordLike && /^\p{Script=Han}{2,}$/u.test(segment)) {
          const word = document.createElement("span");
          word.className = "question-word";
          word.textContent = segment;
          line.append(word);
        } else {
          line.append(segment);
        }
      }
    } else {
      line.textContent = paragraph;
    }
    content.append(line);
  }
  element.replaceChildren(content);
  element.classList.toggle("long", text.length > 25);
}

function revealCard(card, image) {
  if ((screen !== "selection" && screen !== "poster-wall") || played.has(card.id)) return;
  const origin = screen === "poster-wall" ? image.getBoundingClientRect() : null;
  const slot = hand.indexOf(card);
  if (slot === -1) {
    const inPile = drawPile.indexOf(card);
    if (inPile === -1) return;
    drawPile.splice(inPile, 1);
  } else if (drawPile.length) {
    hand[slot] = drawPile.pop();
  } else {
    hand.splice(slot, 1);
  }
  played.add(card.id);
  byId("chosen-poster").src = card.poster;
  byId("question-image").src = card.poster;
  setQuestion(byId("card-question"), card.text);
  setQuestion(byId("question-text"), card.text);
  showScreen("reveal", "question-text");
  animateReveal(origin);
}

function animateReveal(origin) {
  const flipCard = byId("flip-card");
  if (reducedMotion.matches || !flipCard.animate) return;
  let turnDelay = 0;
  if (origin && origin.width) {
    const scene = flipCard.parentElement;
    const target = scene.getBoundingClientRect();
    const dx = origin.left - target.left;
    const dy = origin.top - target.top;
    const scale = "scale(" + origin.width / target.width + ", " + origin.height / target.height + ")";
    const from = "translate(" + dx + "px, " + dy + "px) " + scale;
    animateScene(scene, [{transform: from}, {transform: "none"}], {
      id: "poster-travel", duration: 360, easing: "cubic-bezier(.24,.7,.23,1)"
    });
    turnDelay = 225;
    animateScene(byId("question-text"), [{opacity: 0, transform: "translateY(7px)"}, {opacity: 1, transform: "none"}], {
      id: "question-appear", duration: 240, delay: turnDelay + 90, fill: "backwards", easing: "ease-out"
    });
  }
  animateScene(flipCard, [{transform: "rotateY(0deg)"}, {transform: "rotateY(180deg)"}], {
    id: "poster-turn", duration: 420, delay: turnDelay, fill: "backwards", easing: "cubic-bezier(.32,.05,.22,1)"
  });
}

function finishGame() {
  const allUsed = played.size === cards.length;
  byId("summary").textContent = (allUsed ? "整副牌都翻过了。" : "") + "本场翻开 " + played.size + " 张，跳过 " + skipped + " 张。";
  showScreen("finished", "finished-title");
}

function resolveCard(skip) {
  if (screen !== "reveal") return;
  if (skip) skipped++;
  else turn++;
  if (!hand.length) finishGame();
  else if (picker === "poster-wall") showWall();
  else showTable();
}

function measureWallRows() {
  if (screen !== "poster-wall") return;
  const grid = byId("wall-grid");
  const scroller = byId("wall-scroll");
  const top = scroller.scrollTop;
  const preferred = Number(getComputedStyle(grid).getPropertyValue("--wall-columns"));
  // A tall display may show almost the whole deck. Enlarge its posters until
  // two rows can be recycled outside the viewport, without duplicating cards.
  for (let columns = preferred; columns >= 1; columns--) {
    grid.style.setProperty("--fitted-columns", columns);
    wallColumns = columns;
    wallRowHeight = grid.children[columns].offsetTop - grid.firstElementChild.offsetTop;
    if (scroller.scrollHeight - scroller.clientHeight >= 2 * wallRowHeight + 48) break;
  }
  // Trying a wider grid may momentarily remove the scrollbar.
  scroller.scrollTop = top;
  lastWallTop = scroller.scrollTop;
}

// Move one whole, off-screen row. Anchor a retained poster at its exact
// viewport position, even when the CSS grid uses fractional row heights.
function recycleWallRow(forward) {
  const grid = byId("wall-grid");
  const scroller = byId("wall-scroll");
  const buttons = Array.from(grid.children);
  const anchor = forward ? buttons[wallColumns] : buttons[0];
  const before = anchor.getBoundingClientRect().top;
  if (forward) grid.append(...buttons.slice(0, wallColumns));
  else grid.prepend(...buttons.slice(-wallColumns));
  const adjustment = anchor.getBoundingClientRect().top - before;
  scroller.scrollTop += adjustment;
  lastWallTop = scroller.scrollTop;
}

function loopWallAtEdge() {
  if (screen !== "poster-wall") return;
  const scroller = byId("wall-scroll");
  const top = scroller.scrollTop;
  const change = top - lastWallTop;
  lastWallTop = top;
  const limit = scroller.scrollHeight - scroller.clientHeight;
  if (!change || tabbingThroughWall || !wallRowHeight || limit < 2 * wallRowHeight) return;
  // Recycle before even a partially filled final row enters the viewport.
  if (change > 0 && limit - top <= wallRowHeight + 24) recycleWallRow(true);
  else if (change < 0 && top <= 16) recycleWallRow(false);
}

function syncWallMotion() {
  cancelAnimationFrame(wallFrame);
  const control = byId("wall-motion");
  control.textContent = wallAutoplay ? "暂停滚动" : "自动滚动";
  control.setAttribute("aria-pressed", String(wallAutoplay));
  if (!wallAutoplay || screen !== "poster-wall" || document.hidden || document.querySelector("dialog[open]")) return;
  const scroller = byId("wall-scroll");
  if (wallRowHeight && scroller.scrollTop > wallRowHeight &&
      scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1) recycleWallRow(true);
  let fraction = 0;
  let previousTime;
  function advance(now) {
    if (previousTime !== undefined) {
      fraction += Math.min(now - previousTime, 80) * 0.033;
      const pixels = Math.floor(fraction);
      if (pixels) {
        fraction -= pixels;
        scroller.scrollTop += pixels;
        loopWallAtEdge();
      }
    }
    previousTime = now;
    wallFrame = requestAnimationFrame(advance);
  }
  wallFrame = requestAnimationFrame(advance);
}

function pauseWall() {
  if (!wallAutoplay) return;
  wallAutoplay = false;
  syncWallMotion();
}

function setupWall() {
  const scroller = byId("wall-scroll");
  const layout = new ResizeObserver(measureWallRows);
  layout.observe(byId("wall-grid"));
  layout.observe(scroller);
  scroller.addEventListener("scroll", loopWallAtEdge, {passive: true});
  byId("start-wall").addEventListener("click", () => startGame("poster-wall"));
  byId("open-wall").addEventListener("click", showWall);
  byId("wall-to-table").addEventListener("click", showTable);
  byId("wall-motion").addEventListener("click", () => {
    tabbingThroughWall = false;
    wallAutoplay = !wallAutoplay;
    syncWallMotion();
  });
  function browseWall(event) {
    pauseWall();
    tabbingThroughWall = event.type === "keydown" && event.key === "Tab";
    // At the initial top edge, make preceding posters available to a reverse swipe.
    const canGoBack = event.pointerType === "touch" || event.pointerType === "pen" ||
      event.deltaY < 0 || event.key === "ArrowUp" || event.key === "PageUp";
    if (canGoBack && scroller.scrollTop < 1 && wallRowHeight &&
        scroller.scrollHeight - scroller.clientHeight >= 2 * wallRowHeight) recycleWallRow(false);
  }
  for (const type of ["wheel", "pointerdown", "keydown"]) scroller.addEventListener(type, browseWall, {passive: true});
  scroller.addEventListener("focusin", pauseWall);
  scroller.addEventListener("pointermove", event => {
    if (event.pointerType === "mouse" && (event.movementX || event.movementY)) pauseWall();
  });
  function syncVisibility() {
    document.body.toggleAttribute("data-page-hidden", document.hidden);
    if (document.hidden) settleScene();
    syncWallMotion();
  }
  syncVisibility();
  document.addEventListener("visibilitychange", syncVisibility);
  reducedMotion.addEventListener("change", () => {
    if (reducedMotion.matches) {
      settleScene();
      pauseWall();
    }
  });
  for (const dialog of document.querySelectorAll("dialog")) dialog.addEventListener("close", syncWallMotion);
}

function setupRules() {
  const dialog = byId("rules-dialog");
  byId("show-rules").addEventListener("click", () => {
    settleScene();
    dialog.showModal();
    syncWallMotion();
    dialog.scrollTop = 0;
  });
  byId("close-rules").addEventListener("click", () => dialog.close());
}

function setupFullscreen() {
  const button = byId("full-screen");
  const root = document.documentElement;
  if (!document.fullscreenEnabled && !document.webkitFullscreenEnabled) return;
  button.hidden = false;
  const active = () => document.fullscreenElement || document.webkitFullscreenElement;
  const update = () => {
    const label = active() ? "退出全屏" : "进入全屏";
    button.setAttribute("aria-label", label);
    button.title = label;
    button.querySelector("use").setAttribute("href", active() ? "#i-contract" : "#i-expand");
  };
  button.addEventListener("click", async () => {
    try {
      if (active()) await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      else await (root.requestFullscreen || root.webkitRequestFullscreen).call(root);
    } catch {
      byId("game-status").textContent = "此窗口暂时无法切换全屏";
    }
  });
  document.addEventListener("fullscreenchange", update);
  document.addEventListener("webkitfullscreenchange", update);
}

// Fan out three covers in back-to-front print order.
byId("cover-art").replaceChildren(...["春光乍泄", "罗马假日", "爱乐之城"].map(title => makeImage(cards.find(card => card.label === title).poster)));
byId("start-game").addEventListener("click", () => startGame("selection"));
byId("restart-game").addEventListener("click", () => startGame(picker));
byId("next-player").addEventListener("click", () => resolveCard(false));
byId("skip-card").addEventListener("click", () => resolveCard(true));
byId("end-game").addEventListener("click", () => {
  settleScene();
  byId("end-dialog").showModal();
  syncWallMotion();
});
byId("keep-playing").addEventListener("click", () => byId("end-dialog").close());
byId("confirm-end").addEventListener("click", () => {
  byId("end-dialog").close();
  finishGame();
});
setupRules();
setupFullscreen();
setupWall();
