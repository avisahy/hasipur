const POS_KEY = "hasipur_last_position_v1";
const RATE_KEY = "hasipur_rate_v1";
const VOICE_KEY = "hasipur_voice_uri_v1";
const STORY_API_TIMEOUT_MS = 20000;

const state = {
  stories: [],
  saved: [],
  audience: "מבוגר",
  historyTab: "favorites",
  armedDeleteId: null,
  armedDeleteTimer: null,
  armedClearAll: false,
  armedClearTimer: null,
  current: null,
  index: 0,
  runId: 0,
  playing: false,
  paused: false,
  generating: false,
  timer: null,
  voice: null,
  rate: Number(localStorage.getItem(RATE_KEY)) || 0.88
};

const els = {
  chips: document.getElementById("audienceChips"),
  list: document.getElementById("storyList"),
  instructionsForm: document.getElementById("instructionsForm"),
  instructionsInput: document.getElementById("instructionsInput"),
  generateBtn: document.getElementById("generateBtn"),
  player: document.getElementById("player"),
  title: document.getElementById("storyTitle"),
  save: document.getElementById("saveBtn"),
  fav: document.getElementById("favBtn"),
  progress: document.getElementById("progressText"),
  paragraph: document.getElementById("currentParagraph"),
  prev: document.getElementById("prevBtn"),
  next: document.getElementById("nextBtn"),
  play: document.getElementById("playBtn"),
  pause: document.getElementById("pauseBtn"),
  resume: document.getElementById("resumeBtn"),
  stop: document.getElementById("stopBtn"),
  rateInput: document.getElementById("rateInput"),
  rateValue: document.getElementById("rateValue"),
  voiceSelect: document.getElementById("voiceSelect"),
  status: document.getElementById("statusText"),
  historyTabs: document.getElementById("historyTabs"),
  clearHistoryBtn: document.getElementById("clearHistoryBtn"),
  historyList: document.getElementById("historyList"),
  historyStatus: document.getElementById("historyStatus")
};

function populateHebrewVoices() {
  if (!("speechSynthesis" in window)) return;
  const heVoices = window.speechSynthesis
    .getVoices()
    .filter((v) => v.lang.toLowerCase().startsWith("he"));

  const savedUri = localStorage.getItem(VOICE_KEY) || "";
  if (!heVoices.length) {
    state.voice = null;
    if (els.voiceSelect) els.voiceSelect.innerHTML = `<option value="">קול ברירת מחדל</option>`;
    return;
  }

  const chosen = heVoices.find((v) => v.voiceURI === savedUri) || heVoices[0];
  state.voice = chosen;

  if (!els.voiceSelect) return;
  els.voiceSelect.innerHTML = "";
  for (const v of heVoices) {
    const opt = document.createElement("option");
    opt.value = v.voiceURI;
    opt.textContent = v.name;
    els.voiceSelect.appendChild(opt);
  }
  els.voiceSelect.value = chosen.voiceURI;
}

function savePosition() {
  if (!state.current) return;
  localStorage.setItem(POS_KEY, JSON.stringify({ id: state.current.id, index: state.index }));
}

function loadPosition(storyId) {
  try {
    const raw = JSON.parse(localStorage.getItem(POS_KEY) || "null");
    if (raw && raw.id === storyId && Number.isInteger(raw.index)) return raw.index;
  } catch {}
  return 0;
}

function clearPlayback() {
  state.runId += 1;
  state.playing = false;
  state.paused = false;
  clearTimeout(state.timer);
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
}

function resetArmedDelete() {
  clearTimeout(state.armedDeleteTimer);
  state.armedDeleteId = null;
}

function resetArmedClearAll() {
  clearTimeout(state.armedClearTimer);
  state.armedClearAll = false;
  els.clearHistoryBtn.textContent = "מחק הכל";
  els.clearHistoryBtn.classList.remove("armed");
}

function getFilteredStories() {
  const filtered = state.stories.filter((s) => s.audience === state.audience);
  return filtered.length ? filtered : state.stories;
}

function splitStoryParagraphs(text) {
  const raw = String(text || "");
  const byBlankLine = raw
    .split(/\n\s*\n+/)
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  if (byBlankLine.length > 1) return byBlankLine;

  return raw
    .split(/\n+/)
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

function buildTitleFromInstructions(instructions, customTitle) {
  const explicit = (customTitle || "").trim();
  if (explicit) return explicit;

  const clean = String(instructions || "").replace(/\s+/g, " ").trim();
  if (!clean) return "סיפור אישי";
  return clean.length <= 42 ? clean : `${clean.slice(0, 41).trim()}…`;
}

function pickLocalFallbackStory() {
  const pool = getFilteredStories();
  if (!pool.length) return state.stories[0] || null;
  if (pool.length === 1) return pool[0];

  const candidates = pool.filter((s) => s.id !== state.current?.id);
  const list = candidates.length ? candidates : pool;
  return list[Math.floor(Math.random() * list.length)];
}

function buildCustomStory(text, instructions, customTitle) {
  const paragraphs = splitStoryParagraphs(text);
  const title = buildTitleFromInstructions(instructions, customTitle);
  return {
    id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title,
    audience: state.audience,
    source: "custom",
    createdAt: Date.now(),
    paragraphs
  };
}
async function requestGeneratedStory(instructions) {
  if (!navigator.onLine) {
    console.warn("[hasipur] offline, falling back to local story");
    return null;
  }

  const payload = `קהל יעד: ${state.audience}.\n${String(instructions || "").trim()}`.slice(0, 1500);
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), STORY_API_TIMEOUT_MS);

  try {
    const res = await fetch("/api/story", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ instructions: payload }),
      signal: controller.signal
    });

    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }

    if (data?.model) console.info("[hasipur] model:", data.model);
    if (data?.debug) console.debug("[hasipur] debug:", data.debug);

    if (!res.ok || !data?.story) {
      if (data?.error) console.warn("[hasipur] error:", data.error);
      return null;
    }

    return data.story;
  } catch (err) {
    console.warn("[hasipur] request failed, falling back to local story:", err?.name || err);
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

async function generateStoryFromInstructions(instructions, customTitle = "") {
  const generatedText = await requestGeneratedStory(instructions);
  if (generatedText) {
    const customStory = buildCustomStory(generatedText, instructions, customTitle);
    if (customStory.paragraphs.length) {
      let savedRecord = customStory;
      try {
        const res = await window.StoryDB.save(customStory, { favorite: false, touchSavedAt: true });
        if (res) savedRecord = res;
        await refreshSaved();
      } catch {}
      selectStory(savedRecord, { resetPosition: true });
      els.status.textContent = "הסיפור החדש מוכן.";
      return savedRecord;
    }
  }

  const fallback = pickLocalFallbackStory();
  if (fallback) {
    selectStory(fallback, { resetPosition: true });
    els.status.textContent = "הסיפור מוכן.";
  }
  return fallback;
}

function isSaved(storyId) {
  return Boolean(state.saved.find((s) => s.id === storyId));
}

function isFavorite(storyId) {
  return Boolean(state.saved.find((s) => s.id === storyId)?.favorite);
}

function getHistoryTag(story) {
  if (story.source === "custom") return `${story.audience} · סיפור אישי`;
  return story.audience;
}

function renderStoryList() {
  const items = getFilteredStories();
  els.list.innerHTML = "";
  for (const story of items) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "story-item" + (state.current?.id === story.id ? " selected" : "");
    btn.textContent = story.title;
    btn.addEventListener("click", () => selectStory(story));
    els.list.appendChild(btn);
  }
}

function renderHistoryList() {
  const showFavs = state.historyTab === "favorites";
  const items = state.saved
    .filter((s) => Boolean(s.favorite) === showFavs)
    .sort((a, b) =>
      showFavs
        ? (b.favoritedAt || b.savedAt || 0) - (a.favoritedAt || a.savedAt || 0)
        : (b.savedAt || 0) - (a.savedAt || 0)
    );

  els.clearHistoryBtn.hidden = showFavs || items.length === 0;
  if (els.clearHistoryBtn.hidden) resetArmedClearAll();

  els.historyList.innerHTML = "";
  if (!items.length) {
    els.historyStatus.textContent = showFavs
      ? "אין עדיין סיפורים במועדפים."
      : "אין סיפורים ברשימת לא מועדפים.";
    return;
  }

  els.historyStatus.textContent = "";
  for (const story of items) {
    const row = document.createElement("div");
    row.className = "history-row";

    const openBtn = document.createElement("button");
    openBtn.type = "button";
    openBtn.className = "story-item" + (state.current?.id === story.id ? " selected" : "");

    const title = document.createElement("span");
    title.className = "history-title";
    title.textContent = story.title;

    const tag = document.createElement("small");
    tag.textContent = getHistoryTag(story);

    openBtn.append(title, tag);
    openBtn.addEventListener("click", () => selectStory(story));

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    const armed = state.armedDeleteId === story.id;
    delBtn.className = "btn small danger" + (armed ? " armed" : "");
    delBtn.textContent = armed ? "בטוח?" : "מחק";
    delBtn.addEventListener("click", async () => {
      if (state.armedDeleteId !== story.id) {
        resetArmedDelete();
        state.armedDeleteId = story.id;
        renderHistoryList();
        state.armedDeleteTimer = setTimeout(() => {
          resetArmedDelete();
          renderHistoryList();
        }, 3000);
        return;
      }

      resetArmedDelete();
      await window.StoryDB.remove(story.id);
      await refreshSaved();
    });

    row.append(openBtn, delBtn);
    els.historyList.appendChild(row);
  }
}

async function refreshSaved() {
  try {
    state.saved = await window.StoryDB.getAll();
  } catch {
    state.saved = [];
  }
  renderHistoryList();
  updatePlayerView();
}
function updatePlayerView() {
  if (!state.current) return;
  const total = state.current.paragraphs.length;
  const safeIdx = Math.max(0, Math.min(state.index, total - 1));
  state.index = safeIdx;

  const saved = isSaved(state.current.id);
  const fav = isFavorite(state.current.id);

  els.player.hidden = false;
  els.title.textContent = state.current.title;

  els.save.classList.toggle("fav-on", saved);
  els.save.setAttribute("aria-pressed", String(saved));
  els.save.textContent = saved ? "שמור ✓" : "שמור";

  els.fav.classList.toggle("fav-on", fav);
  els.fav.setAttribute("aria-pressed", String(fav));
  els.fav.textContent = fav ? "במועדפים" : "מועדף";

  els.progress.textContent = `${safeIdx + 1} / ${total}`;
  els.paragraph.textContent = state.current.paragraphs[safeIdx] || "";
  els.prev.disabled = safeIdx === 0;
  els.next.disabled = safeIdx >= total - 1;
  els.resume.hidden = safeIdx === 0 || state.playing;
}

function selectStory(story, { resetPosition = false } = {}) {
  clearPlayback();
  state.current = story;
  state.index = resetPosition ? 0 : Math.min(loadPosition(story.id), story.paragraphs.length - 1);
  if (resetPosition) savePosition();
  els.pause.disabled = true;
  els.pause.textContent = "השהה";
  els.status.textContent = state.index > 0 ? "נשמר מיקום קודם." : "";
  renderStoryList();
  renderHistoryList();
  updatePlayerView();
}

function jumpBy(delta) {
  if (!state.current) return;
  const total = state.current.paragraphs.length;
  const target = Math.max(0, Math.min(state.index + delta, total - 1));
  if (target === state.index) return;

  const wasPlaying = state.playing;
  state.index = target;
  savePosition();
  if (wasPlaying) speakFrom(target);
  else updatePlayerView();
}

function getSpokenText(story, idx) {
  return story.spokenParagraphs?.[idx] ?? story.paragraphs[idx] ?? "";
}

function speakFrom(startIndex) {
  if (!state.current) return;
  if (!("speechSynthesis" in window)) {
    els.status.textContent = "הדפדפן הזה לא תומך בהקראה קולית.";
    return;
  }

  clearPlayback();
  populateHebrewVoices();
  window.StoryDB.save(state.current).then(refreshSaved).catch(() => {});

  const myRun = state.runId;
  state.playing = true;
  state.index = Math.max(0, Math.min(startIndex, state.current.paragraphs.length - 1));
  els.pause.disabled = false;
  els.pause.textContent = "השהה";
  els.status.textContent = "";

  const next = () => {
    if (myRun !== state.runId || !state.current) return;
    if (state.index >= state.current.paragraphs.length) {
      state.playing = false;
      els.pause.disabled = true;
      els.status.textContent = "הסיפור הסתיים. לילה שקט.";
      state.index = 0;
      savePosition();
      updatePlayerView();
      return;
    }

    updatePlayerView();
    savePosition();

    const utter = new SpeechSynthesisUtterance(getSpokenText(state.current, state.index));
    utter.lang = "he-IL";
    utter.rate = state.rate;
    if (state.voice) utter.voice = state.voice;

    utter.onend = () => {
      if (myRun !== state.runId) return;
      state.index += 1;
      savePosition();
      state.timer = setTimeout(next, 500);
    };

    utter.onerror = () => {
      if (myRun !== state.runId) return;
      state.playing = false;
      els.pause.disabled = true;
      els.status.textContent = "ההקראה נעצרה. לחץ המשך מכאן.";
      updatePlayerView();
    };

    window.speechSynthesis.speak(utter);
  };

  next();
}

if (els.instructionsForm) {
  els.instructionsForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (state.generating) return;

    const instructions = (els.instructionsInput?.value || "").trim();
    if (!instructions) {
      els.instructionsInput?.focus();
      return;
    }

    state.generating = true;
    if (els.instructionsInput) els.instructionsInput.disabled = true;
    if (els.generateBtn) {
      els.generateBtn.disabled = true;
      els.generateBtn.textContent = "כותב סיפור...";
    }

    try {
      const result = await generateStoryFromInstructions(instructions);
      if (result?.source === "custom" && els.instructionsInput) {
        els.instructionsInput.value = "";
      }
    } finally {
      state.generating = false;
      if (els.instructionsInput) els.instructionsInput.disabled = false;
      if (els.generateBtn) {
        els.generateBtn.disabled = false;
        els.generateBtn.textContent = "צור סיפור";
      }
    }
  });
}

els.chips.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-audience]");
  if (!btn) return;
  state.audience = btn.dataset.audience;
  for (const el of els.chips.querySelectorAll(".chip")) {
    el.classList.toggle("active", el === btn);
  }
  const items = getFilteredStories();
  renderStoryList();
  if (items[0]) selectStory(items[0]);
});

els.historyTabs.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-history-tab]");
  if (!btn) return;
  state.historyTab = btn.dataset.historyTab;
  resetArmedDelete();
  resetArmedClearAll();
  for (const el of els.historyTabs.querySelectorAll(".chip")) {
    el.classList.toggle("active", el === btn);
  }
  renderHistoryList();
});

els.clearHistoryBtn.addEventListener("click", async () => {
  if (!state.armedClearAll) {
    state.armedClearAll = true;
    els.clearHistoryBtn.textContent = "בטוח?";
    els.clearHistoryBtn.classList.add("armed");
    state.armedClearTimer = setTimeout(resetArmedClearAll, 3000);
    return;
  }

  resetArmedClearAll();
  resetArmedDelete();
  await window.StoryDB.clearNonFavorites();
  await refreshSaved();
});

els.save.addEventListener("click", async () => {
  if (!state.current) return;
  if (isSaved(state.current.id)) {
    await window.StoryDB.remove(state.current.id);
  } else {
    await window.StoryDB.save(state.current, { favorite: false, touchSavedAt: true });
  }
  await refreshSaved();
});

els.fav.addEventListener("click", async () => {
  if (!state.current) return;
  await window.StoryDB.save(state.current, { favorite: !isFavorite(state.current.id) });
  await refreshSaved();
});

els.prev.addEventListener("click", () => jumpBy(-1));
els.next.addEventListener("click", () => jumpBy(1));
els.play.addEventListener("click", () => speakFrom(0));
els.resume.addEventListener("click", () => speakFrom(state.index));

els.pause.addEventListener("click", () => {
  if (!("speechSynthesis" in window)) return;
  if (!state.paused) {
    window.speechSynthesis.pause();
    state.paused = true;
    els.pause.textContent = "המשך";
    els.status.textContent = "מושהה.";
  } else {
    window.speechSynthesis.resume();
    state.paused = false;
    els.pause.textContent = "השהה";
    els.status.textContent = "";
  }
});

els.stop.addEventListener("click", () => {
  clearPlayback();
  els.pause.disabled = true;
  els.pause.textContent = "השהה";
  els.status.textContent = "נעצר.";
  updatePlayerView();
});

els.rateInput.value = String(state.rate);
els.rateValue.textContent = state.rate.toFixed(2);
els.rateInput.addEventListener("input", () => {
  state.rate = Number(els.rateInput.value);
  els.rateValue.textContent = state.rate.toFixed(2);
  localStorage.setItem(RATE_KEY, String(state.rate));
});

if (els.voiceSelect) {
  els.voiceSelect.addEventListener("change", () => {
    const uri = els.voiceSelect.value;
    localStorage.setItem(VOICE_KEY, uri);
    state.voice =
      window.speechSynthesis.getVoices().find((v) => v.voiceURI === uri) || null;
  });
}

window.HasipurAPI = {
  generateStoryFromInstructions
};

async function init() {
  populateHebrewVoices();
  if ("speechSynthesis" in window) {
    window.speechSynthesis.addEventListener("voiceschanged", populateHebrewVoices);
  }
  const res = await fetch("./stories.json");
  const raw = await res.json();
  state.stories = [...raw].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  await refreshSaved();
  const items = getFilteredStories();
  renderStoryList();
  if (items[0]) selectStory(items[0]);
}

init();
