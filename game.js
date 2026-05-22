"use strict";

const WIN_AT = 10;
const HINT_COST = 3;
const CAST_COST = 1;
const ALL = window.MOVIES.slice();
const ALL_GENRES = window.ALL_GENRES.slice();

const el = (id) => document.getElementById(id);
const setupEl = el("setup");
const gameEl = el("game");
const genreGridEl = el("genre-grid");
const poolCountEl = el("pool-count");
const startBtn = el("start-btn");
const selectAllBtn = el("select-all");
const selectNoneBtn = el("select-none");
const yearMinInput = el("year-min");
const yearMaxInput = el("year-max");
const yearMinLabel = el("year-min-label");
const yearMaxLabel = el("year-max-label");
const yearRangeEl = el("year-range");

const posterEl = el("poster");
const choicesEl = el("choices");
const feedbackEl = el("feedback");
const promptTitleEl = el("prompt-title");
const timelineEl = el("timeline");
const scoreEl = el("score");
const keptEl = el("kept");
const roundEl = el("round");
const revealOverlay = el("reveal-overlay");
const revealTitle = el("reveal-title");
const revealYear = el("reveal-year");
const hintEl = el("timeline-hint");
const hintBtn = el("hint-btn");
const castHintBtn = el("cast-hint-btn");
const hintBox = el("hint-box");
const ilOnlyInput = el("il-only");
const ilCountEl = el("il-count");
const modal = el("modal");
const modalTitle = el("modal-title");
const modalText = el("modal-text");
const modalAction = el("modal-action");

let pool = [];
let deck = [];
let timeline = [];
let current = null;
let score = 0;
let round = 0;
let hintUsed = false;
let castHintUsed = false;
let phase = "setup"; // "setup" | "guess" | "place" | "between" | "over"

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function posterPath(m, textless) {
  const folder = textless ? "posters_without_name" : "posters";
  return `${folder}/${encodeURIComponent(m.poster)}`;
}

function pickDistractors(correct, n) {
  // Prefer distractors from the same active pool so the wrong answers are plausible.
  let candidates = pool.filter((m) => m.rank !== correct.rank);
  if (candidates.length < n) candidates = ALL.filter((m) => m.rank !== correct.rank);
  shuffle(candidates);
  return candidates.slice(0, n);
}

function updateStats() {
  scoreEl.textContent = score;
  keptEl.textContent = timeline.length;
  roundEl.textContent = round;
}

function setFeedback(text, kind) {
  feedbackEl.textContent = text || "";
  feedbackEl.className = "feedback" + (kind ? " " + kind : "");
}

function setReveal(m, opts) {
  // opts: { title: bool, year: bool }
  if (!m || (!opts.title && !opts.year)) {
    revealOverlay.classList.add("hidden");
    revealTitle.textContent = "";
    revealYear.textContent = "";
    return;
  }
  revealOverlay.classList.remove("hidden");
  revealTitle.textContent = opts.title ? m.title : "";
  if (opts.year) {
    revealYear.textContent = m.year;
    revealYear.classList.remove("hidden");
  } else {
    revealYear.textContent = "";
    revealYear.classList.add("hidden");
  }
}

function hideHint() {
  hintBox.classList.add("hidden");
  hintBox.innerHTML = "";
}

/* ---------- Setup screen ---------- */

const selectedGenres = new Set();
const YEAR_MIN = Math.min(...ALL.map((m) => m.year));
const YEAR_MAX = Math.max(...ALL.map((m) => m.year));
let yearLo = YEAR_MIN;
let yearHi = YEAR_MAX;

let israeliOnly = false;

function matchesFilters(m) {
  if (israeliOnly && !m.il) return false;
  if (m.year < yearLo || m.year > yearHi) return false;
  if (selectedGenres.size > 0 && !m.genres.some((g) => selectedGenres.has(g))) return false;
  return true;
}

function genreCounts() {
  // Counts reflect the current year + israeli filters so chips show useful numbers.
  const c = Object.create(null);
  for (const g of ALL_GENRES) c[g] = 0;
  for (const m of ALL) {
    if (m.year < yearLo || m.year > yearHi) continue;
    if (israeliOnly && !m.il) continue;
    for (const g of m.genres) if (g in c) c[g] += 1;
  }
  return c;
}

function refreshPool() {
  pool = ALL.filter(matchesFilters);
  poolCountEl.textContent = `${pool.length} movie${pool.length === 1 ? "" : "s"} in pool`;
  startBtn.disabled = pool.length < 5;
  // Re-render genre chip counts whenever the year range changes.
  const counts = genreCounts();
  for (const label of genreGridEl.querySelectorAll(".genre-chip")) {
    const g = label.querySelector("input").value;
    label.querySelector(".count").textContent = counts[g];
  }
}

function updateYearRangeUI() {
  yearMinLabel.textContent = yearLo;
  yearMaxLabel.textContent = yearHi;
  const span = YEAR_MAX - YEAR_MIN || 1;
  const leftPct = ((yearLo - YEAR_MIN) / span) * 100;
  const rightPct = ((yearHi - YEAR_MIN) / span) * 100;
  yearRangeEl.style.left = leftPct + "%";
  yearRangeEl.style.right = 100 - rightPct + "%";
}

function setupYearSlider() {
  yearMinInput.min = String(YEAR_MIN);
  yearMinInput.max = String(YEAR_MAX);
  yearMinInput.value = String(YEAR_MIN);
  yearMaxInput.min = String(YEAR_MIN);
  yearMaxInput.max = String(YEAR_MAX);
  yearMaxInput.value = String(YEAR_MAX);
  yearLo = YEAR_MIN;
  yearHi = YEAR_MAX;

  function onMin() {
    let v = parseInt(yearMinInput.value, 10);
    if (v > yearHi) v = yearHi;
    yearLo = v;
    yearMinInput.value = String(v);
    updateYearRangeUI();
    refreshPool();
  }
  function onMax() {
    let v = parseInt(yearMaxInput.value, 10);
    if (v < yearLo) v = yearLo;
    yearHi = v;
    yearMaxInput.value = String(v);
    updateYearRangeUI();
    refreshPool();
  }
  yearMinInput.oninput = onMin;
  yearMaxInput.oninput = onMax;
  updateYearRangeUI();
}

function renderGenreGrid() {
  const counts = genreCounts();
  genreGridEl.innerHTML = "";
  for (const g of ALL_GENRES) {
    const label = document.createElement("label");
    label.className = "genre-chip";
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.value = g;
    cb.checked = selectedGenres.has(g);
    cb.onchange = () => {
      if (cb.checked) selectedGenres.add(g);
      else selectedGenres.delete(g);
      label.classList.toggle("active", cb.checked);
      refreshPool();
    };
    const name = document.createElement("span");
    name.textContent = g;
    const count = document.createElement("span");
    count.className = "count";
    count.textContent = counts[g];
    label.append(cb, name, count);
    if (cb.checked) label.classList.add("active");
    genreGridEl.appendChild(label);
  }
}

selectAllBtn.onclick = () => {
  for (const g of ALL_GENRES) selectedGenres.add(g);
  renderGenreGrid();
  refreshPool();
};
selectNoneBtn.onclick = () => {
  selectedGenres.clear();
  renderGenreGrid();
  refreshPool();
};
ilOnlyInput.onchange = () => {
  israeliOnly = ilOnlyInput.checked;
  refreshPool();
};
startBtn.onclick = () => startGame();

function showSetup() {
  phase = "setup";
  setupEl.classList.remove("hidden");
  gameEl.classList.add("hidden");
  modal.classList.add("hidden");
  const ilTotal = ALL.reduce((n, m) => n + (m.il ? 1 : 0), 0);
  ilCountEl.textContent = `(${ilTotal} available)`;
  setupYearSlider();
  renderGenreGrid();
  refreshPool();
}

/* ---------- Game ---------- */

function startGame() {
  if (pool.length < 5) {
    alert("Pick a few more genres — need at least 5 movies in the pool.");
    return;
  }
  setupEl.classList.add("hidden");
  gameEl.classList.remove("hidden");

  deck = shuffle(pool.slice());
  timeline = [];
  score = 0;
  round = 0;
  hintUsed = false;
  castHintUsed = false;
  modal.classList.add("hidden");
  setFeedback("", null);
  hideHint();

  // Seed card: one card placed for free, fully revealed (title + year).
  const seed = deck.pop();
  timeline.push(seed);
  current = null;
  posterEl.src = posterPath(seed, false);
  posterEl.alt = `${seed.title} (${seed.year})`;
  setReveal(seed, { title: true, year: true });

  promptTitleEl.textContent = "Starting card";
  choicesEl.innerHTML = "";
  setFeedback(`Your timeline starts with ${seed.title} (${seed.year}). Click "Next card" to continue.`, "info");
  hintBtn.disabled = true;
  castHintBtn.disabled = true;
  appendNextButton();
  renderTimeline(false);
  updateStats();
}

function appendNextButton() {
  const next = document.createElement("button");
  next.textContent = "Next card →";
  next.className = "choice";
  next.style.gridColumn = "1 / -1";
  next.onclick = beginGuessRound;
  choicesEl.appendChild(next);
}

function beginGuessRound() {
  if (deck.length === 0) {
    endGame(false, "Out of cards in the selected pool.");
    return;
  }
  current = deck.pop();
  round += 1;
  phase = "guess";
  hintUsed = false;
  castHintUsed = false;

  setReveal(null, { title: false, year: false });
  hideHint();
  posterEl.src = posterPath(current, true);
  posterEl.alt = "Mystery poster";
  promptTitleEl.textContent = "Which movie is this?";
  setFeedback("Pick the title.", null);
  hintBtn.textContent = `Plot (–${HINT_COST} pts)`;
  castHintBtn.textContent = `Cast (–${CAST_COST} pt)`;
  refreshHintButtons();

  const distractors = pickDistractors(current, 3);
  const choices = shuffle([current, ...distractors]);
  choicesEl.innerHTML = "";
  for (const c of choices) {
    const b = document.createElement("button");
    b.className = "choice";
    b.textContent = c.title;
    b.onclick = () => onGuess(b, c);
    choicesEl.appendChild(b);
  }
  renderTimeline(false);
  updateStats();
}

function onGuess(btn, picked) {
  if (phase !== "guess") return;
  const correct = picked.rank === current.rank;
  for (const b of choicesEl.querySelectorAll("button")) {
    b.disabled = true;
    if (b.textContent === current.title) b.classList.add("correct");
    if (b === btn && !correct) b.classList.add("wrong");
  }
  if (correct) {
    score += 1;
    setFeedback("Correct! Now place the card on your timeline.", "good");
  } else {
    setFeedback(`Wrong — it was "${current.title}". Now place it on the timeline.`, "bad");
  }
  // Reveal title only — year stays hidden so timeline placement is still a guess.
  posterEl.src = posterPath(current, false);
  setReveal(current, { title: true, year: false });
  hintBtn.disabled = true;
  castHintBtn.disabled = true;
  phase = "place";
  renderTimeline(true);
  updateStats();
}

function refreshHintButtons() {
  if (phase !== "guess") {
    hintBtn.disabled = true;
    castHintBtn.disabled = true;
    return;
  }
  hintBtn.disabled = hintUsed || score < HINT_COST;
  castHintBtn.disabled = castHintUsed || score < CAST_COST;
}

function appendHintLine(label, body) {
  const line = document.createElement("div");
  line.innerHTML = "";
  const strong = document.createElement("strong");
  strong.textContent = label + ": ";
  line.appendChild(strong);
  line.appendChild(document.createTextNode(body));
  if (!hintBox.classList.contains("hidden")) {
    line.style.marginTop = "8px";
  }
  hintBox.appendChild(line);
  hintBox.classList.remove("hidden");
}

hintBtn.onclick = () => {
  if (phase !== "guess" || hintUsed || score < HINT_COST) return;
  hintUsed = true;
  score = Math.max(0, score - HINT_COST);
  updateStats();
  const text = (current && current.overview) ? current.overview : "(No summary available.)";
  appendHintLine("Plot", text);
  hintBtn.textContent = "Plot used";
  setFeedback(`Plot revealed (–${HINT_COST} points).`, "info");
  refreshHintButtons();
};

castHintBtn.onclick = () => {
  if (phase !== "guess" || castHintUsed || score < CAST_COST) return;
  castHintUsed = true;
  score = Math.max(0, score - CAST_COST);
  updateStats();
  const cast = (current && current.cast) || [];
  const text = cast.length ? cast.slice(0, 5).join(", ") : "(No cast info available.)";
  appendHintLine("Cast", text);
  castHintBtn.textContent = "Cast used";
  setFeedback(`Cast revealed (–${CAST_COST} point).`, "info");
  refreshHintButtons();
};

function renderTimeline(armed) {
  timelineEl.innerHTML = "";
  if (timeline.length === 0) {
    timelineEl.textContent = "(empty)";
    return;
  }
  hintEl.textContent = armed ? "Click the slot where this card fits." : "";

  for (let i = 0; i <= timeline.length; i++) {
    const slot = document.createElement("button");
    slot.className = "tl-slot" + (armed ? " armed" : "");
    slot.disabled = !armed;
    const left = i === 0 ? null : timeline[i - 1].year;
    const right = i === timeline.length ? null : timeline[i].year;
    if (left === null && right !== null) slot.textContent = `< ${right}`;
    else if (left !== null && right === null) slot.textContent = `> ${left}`;
    else slot.textContent = `${left}–${right}`;
    if (armed) slot.onclick = () => placeAt(i);
    timelineEl.appendChild(slot);

    if (i < timeline.length) {
      const card = timeline[i];
      const node = document.createElement("div");
      node.className = "tl-card";
      const img = document.createElement("img");
      img.src = posterPath(card, false);
      img.alt = `${card.title} (${card.year})`;
      const yr = document.createElement("div");
      yr.className = "tl-year";
      yr.textContent = card.year;
      const ttl = document.createElement("div");
      ttl.className = "tl-title";
      ttl.textContent = card.title;
      node.append(img, yr, ttl);
      timelineEl.appendChild(node);
    }
  }
}

function placeAt(slotIndex) {
  if (phase !== "place") return;
  const left  = slotIndex === 0 ? -Infinity : timeline[slotIndex - 1].year;
  const right = slotIndex === timeline.length ? Infinity : timeline[slotIndex].year;
  const y = current.year;
  const fits = y >= left && y <= right;

  // Reveal the year now that placement is locked in.
  setReveal(current, { title: true, year: true });

  if (fits) {
    timeline.splice(slotIndex, 0, current);
    setFeedback(`Kept! ${current.title} (${current.year}) is in your timeline.`, "good");
  } else {
    setFeedback(`Wrong slot — ${current.title} is from ${current.year}. Card discarded.`, "bad");
  }
  phase = "between";
  renderTimeline(false);
  updateStats();

  if (timeline.length >= WIN_AT) {
    endGame(true);
    return;
  }
  choicesEl.innerHTML = "";
  appendNextButton();
}

function endGame(won, msg) {
  phase = "over";
  if (won) {
    modalTitle.textContent = "You did it!";
    modalText.textContent = `10 cards on your timeline. Final score: ${score} across ${round} round${round === 1 ? "" : "s"}.`;
  } else {
    modalTitle.textContent = "Game over";
    modalText.textContent = msg || "No cards left.";
  }
  modal.classList.remove("hidden");
}

modalAction.onclick = () => showSetup();
el("restart").onclick = () => {
  if (phase === "over" || phase === "setup" || confirm("Restart? Your progress will be lost.")) {
    showSetup();
  }
};

showSetup();
