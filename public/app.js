const POS_KEY = "hasipur_last_position_v1";
const RATE_KEY = "hasipur_rate_v1";
const VOICE_KEY = "hasipur_voice_uri_v1";

const state = {
  stories: [],
  audience: "מבוגר",
  current: null,
  index: 0,
  runId: 0,
  paused: false,
  timer: null,
  voice: null,
  rate: Number(localStorage.getItem(RATE_KEY)) || 0.88
};

const els = {
  chips: document.getElementById("audienceChips"),
  list: document.getElementById("storyList"),
  player: document.getElementById("player"),
  title: document.getElementById("storyTitle"),
  progress: document.getElementById("progressText"),
  paragraph: document.getElementById("currentParagraph"),
  play: document.getElementById("playBtn"),
  pause: document.getElementById("pauseBtn"),
  resume: document.getElementById("resumeBtn"),
  stop: document.getElementById("stopBtn"),
  rateInput: document.getElementById("rateInput"),
  rateValue: document.getElementById("rateValue"),
  voiceSelect: document.getElementById("voiceSelect"),
  status: document.getElementById("statusText")
};

function populateHebrewVoices() {
  if (!("speechSynthesis" in window)) return;
  const heVoices = window.speechSynthesis
    .getVoices()
    .filter((v) => v.lang.toLowerCase().startsWith("he"));

  const savedUri = localStorage.getItem(VOICE_KEY) || "";

  if (!heVoices.length) {
    state.voice = null;
    if (els.voiceSelect) {
      els.voiceSelect.innerHTML = `<option value="">קול ברירת מחדל</option>`;
    }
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
  state.paused = false;
  clearTimeout(state.timer);
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
}

function renderStoryList() {
  const filtered = state.stories.filter((s) => s.audience === state.audience);
  const items = filtered.length ? filtered : state.stories;

  els.list.innerHTML = "";
  for (const story of items) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "story-item" + (state.current?.id === story.id ? " selected" : "");
    btn.innerHTML = `<span>${story.title}</span><small>${story.tone}</small>`;
    btn.addEventListener("click", () => selectStory(story));
    els.list.appendChild(btn);
  }
}

function updatePlayerView() {
  if (!state.current) return;
  const total = state.current.paragraphs.length;
  const safeIdx = Math.min(state.index, Math.max(0, total - 1));
  els.player.hidden = false;
  els.title.textContent = state.current.title;
  els.progress.textContent = `${safeIdx + 1} / ${total}`;
  els.paragraph.textContent = state.current.paragraphs[safeIdx] || "";
  els.resume.hidden = safeIdx === 0;
}
function selectStory(story) {
  clearPlayback();
  state.current = story;
  state.index = Math.min(loadPosition(story.id), story.paragraphs.length - 1);
  els.pause.disabled = true;
  els.pause.textContent = "השהה";
  els.status.textContent = state.index > 0 ? "נשמר מיקום קודם." : "";
  renderStoryList();
  updatePlayerView();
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

  const myRun = state.runId;
  state.index = Math.max(0, Math.min(startIndex, state.current.paragraphs.length - 1));
  els.pause.disabled = false;
  els.pause.textContent = "השהה";
  els.resume.hidden = true;
  els.status.textContent = "";

  const next = () => {
    if (myRun !== state.runId || !state.current) return;
    if (state.index >= state.current.paragraphs.length) {
      els.pause.disabled = true;
      els.resume.hidden = true;
      els.status.textContent = "הסיפור הסתיים. לילה שקט.";
      state.index = 0;
      savePosition();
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
      els.pause.disabled = true;
      els.resume.hidden = false;
      els.status.textContent = "ההקראה נעצרה. לחץ המשך מכאן.";
    };

    window.speechSynthesis.speak(utter);
  };

  next();
}

els.chips.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-audience]");
  if (!btn) return;
  state.audience = btn.dataset.audience;
  for (const el of els.chips.querySelectorAll(".chip")) {
    el.classList.toggle("active", el === btn);
  }
  renderStoryList();
});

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
  els.resume.hidden = state.index === 0;
  els.status.textContent = "נעצר.";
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

async function init() {
  populateHebrewVoices();
  if ("speechSynthesis" in window) {
    window.speechSynthesis.addEventListener("voiceschanged", populateHebrewVoices);
  }
  const res = await fetch("./stories.json");
  state.stories = await res.json();
  renderStoryList();
  if (state.stories[0]) selectStory(state.stories[0]);
}

init();
