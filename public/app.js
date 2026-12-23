const POS_KEY = "hasipur_last_position_v1";

const state = {
  mode: navigator.onLine ? "online" : "library",
  stories: [],
  saved: [],
  historyTab: "favorites",
  armedDeleteId: null,
  armedDeleteTimer: null,
  armedClearAll: false,
  armedClearTimer: null,
  armedUnsaveId: null,
  armedUnsaveTimer: null,
  tabs: {
    online: { story: null, index: 0 },
    library: { story: null, index: 0 },
    saved_favorites: { story: null, index: 0 },
    saved_other: { story: null, index: 0 }
  },
  generating: false
};

const els = {
  modeTabs: document.getElementById("modeTabs"),
  onlinePanel: document.getElementById("onlinePanel"),
  libraryPanel: document.getElementById("libraryPanel"),
  savedPanel: document.getElementById("savedPanel"),
  list: document.getElementById("storyList"),
  libraryStatus: document.getElementById("libraryStatus"),
  instructionsForm: document.getElementById("instructionsForm"),
  instructionsInput: document.getElementById("instructionsInput"),
  generateBtn: document.getElementById("generateBtn"),
  generateStatus: document.getElementById("generateStatus"),
  player: document.getElementById("player"),
  title: document.getElementById("storyTitle"),
  save: document.getElementById("saveBtn"),
  fav: document.getElementById("favBtn"),
  unsaveWarning: document.getElementById("unsaveWarning"),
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
  clearAllWarning: document.getElementById("clearAllWarning"),
  historyList: document.getElementById("historyList"),
  historyStatus: document.getElementById("historyStatus"),
  toggleContactBtn: document.getElementById("toggleContactBtn"),
  contactPanel: document.getElementById("contactPanel"),
  contactForm: document.getElementById("contactForm"),
  contactName: document.getElementById("contactName"),
  contactReply: document.getElementById("contactReply"),
  contactWebsite: document.getElementById("contactWebsite"),
  contactMessage: document.getElementById("contactMessage"),
  contactSubmitBtn: document.getElementById("contactSubmitBtn"),
  continueBtn: document.getElementById("continueBtn"),
  contactStatus: document.getElementById("contactStatus")
};
function getActiveSlotKey() {
  if (state.mode === "saved") {
    return state.historyTab === "favorites" ? "saved_favorites" : "saved_other";
  }
  return state.mode;
}

function getActiveSlot() {
  return state.tabs[getActiveSlotKey()];
}

function getCurrentStory() {
  return getActiveSlot().story;
}

function getUnsavedLibraryStories() {
  const savedIds = new Set(state.saved.map((s) => s.id));
  return state.stories.filter((s) => !savedIds.has(s.id));
}

function getSavedBySubtab(subtab) {
  const showFavs = subtab === "favorites";
  return state.saved
    .filter((s) => Boolean(s.favorite) === showFavs)
    .sort((a, b) =>
      showFavs
        ? (b.favoritedAt || b.savedAt || 0) - (a.favoritedAt || a.savedAt || 0)
        : (b.savedAt || 0) - (a.savedAt || 0)
    );
}

function syncSavedSlots() {
  const favItems = getSavedBySubtab("favorites");
  const otherItems = getSavedBySubtab("other");

  if (!favItems.length) {
    state.tabs.saved_favorites.story = null;
    state.tabs.saved_favorites.index = 0;
  } else if (!state.tabs.saved_favorites.story || !favItems.some((s) => s.id === state.tabs.saved_favorites.story.id)) {
    state.tabs.saved_favorites.story = favItems[0];
    state.tabs.saved_favorites.index = Math.min(loadPosition(favItems[0].id), favItems[0].paragraphs.length - 1);
  }

  if (!otherItems.length) {
    state.tabs.saved_other.story = null;
    state.tabs.saved_other.index = 0;
  } else if (!state.tabs.saved_other.story || !otherItems.some((s) => s.id === state.tabs.saved_other.story.id)) {
    state.tabs.saved_other.story = otherItems[0];
    state.tabs.saved_other.index = Math.min(loadPosition(otherItems[0].id), otherItems[0].paragraphs.length - 1);
  }
}
function setMode(newMode) {
  window.SpeechController.clearPlayback();
  els.pause.disabled = true;
  els.pause.textContent = "השהה";

  state.mode = newMode;
  if (els.modeTabs) {
    for (const btn of els.modeTabs.querySelectorAll(".chip")) {
      btn.classList.toggle("active", btn.dataset.mode === newMode);
    }
  }
  if (els.onlinePanel) els.onlinePanel.hidden = newMode !== "online";
  if (els.libraryPanel) els.libraryPanel.hidden = newMode !== "library";
  if (els.savedPanel) els.savedPanel.hidden = newMode !== "saved";

  if (newMode === "library") {
    const unsaved = getUnsavedLibraryStories();
    if (!state.tabs.library.story && unsaved[0]) {
      selectStory(unsaved[0], { targetSlot: "library" });
      return;
    }
  }

  if (newMode === "saved") {
    syncSavedSlots();
  }

  const active = getCurrentStory();
  els.status.textContent = active && getActiveSlot().index > 0 ? "נשמר מיקום קודם." : "";
  renderStoryList();
  renderHistoryList();
  updatePlayerView();
}

function savePosition() {
  const slot = getActiveSlot();
  if (!slot.story) return;
  localStorage.setItem(POS_KEY, JSON.stringify({ id: slot.story.id, index: slot.index }));
}

function loadPosition(storyId) {
  try {
    const raw = JSON.parse(localStorage.getItem(POS_KEY) || "null");
    if (raw && raw.id === storyId && Number.isInteger(raw.index)) return raw.index;
  } catch {}
  return 0;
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
  if (els.clearAllWarning) {
    els.clearAllWarning.hidden = true;
    els.clearAllWarning.textContent = "";
  }
}
async function generateStoryFromInstructions(instructions, customTitle = "") {
  const trimmed = String(instructions || "").trim().slice(0, 300);
  const { story: generatedText, errorCode } = await window.StoryService.requestGeneratedStory(
    trimmed,
    "מבוגר"
  );

  if (generatedText) {
    const customStory = window.StoryService.buildCustomStory(
      generatedText,
      trimmed,
      "מבוגר",
      customTitle
    );
    if (customStory.paragraphs.length) {
      let savedRecord = customStory;
      try {
        const res = await window.StoryDB.save(customStory, { favorite: false, touchSavedAt: true });
        if (res) savedRecord = res;
        await refreshSaved();
      } catch {}
      selectStory(savedRecord, { resetPosition: true, targetSlot: "online" });
      els.status.textContent = "הסיפור החדש מוכן.";
      return savedRecord;
    }
  }

  els.status.textContent = window.StoryService.getFriendlyErrorMessage(errorCode);
  if (els.generateStatus) {
    els.generateStatus.textContent = window.StoryService.getFriendlyErrorMessage(errorCode);
  }
  return null;
}

function isSaved(storyId) {
  return Boolean(state.saved.find((s) => s.id === storyId));
}

function isFavorite(storyId) {
  return Boolean(state.saved.find((s) => s.id === storyId)?.favorite);
}

function getHistoryTag(story) {
  return story.source === "custom" ? "סיפור אישי" : "ספרייה";
}

function renderStoryList() {
  const libraryStoryId = state.tabs.library.story?.id;
  const items = getUnsavedLibraryStories();
  els.list.innerHTML = "";

  if (!items.length) {
    if (els.libraryStatus) {
      els.libraryStatus.textContent = "כל סיפורי הספרייה כבר שמורים אצלך במכשיר.";
    }
    return;
  }

  if (els.libraryStatus) els.libraryStatus.textContent = "";

  for (const story of items) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "story-item" + (libraryStoryId === story.id ? " selected" : "");
    btn.textContent = story.title;
    btn.addEventListener("click", () => selectStory(story, { targetSlot: "library" }));
    els.list.appendChild(btn);
  }
}
function renderHistoryList() {
  const showFavs = state.historyTab === "favorites";
  const slotKey = showFavs ? "saved_favorites" : "saved_other";
  const activeSavedId = state.tabs[slotKey].story?.id;
  const items = getSavedBySubtab(state.historyTab);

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
    openBtn.className = "story-item" + (activeSavedId === story.id ? " selected" : "");

    const title = document.createElement("span");
    title.className = "history-title";
    title.textContent = story.title;

    const tag = document.createElement("small");
    tag.textContent = getHistoryTag(story);

    openBtn.append(title, tag);
    openBtn.addEventListener("click", () => selectStory(story, { targetSlot: slotKey }));

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    const armed = state.armedDeleteId === story.id;
    delBtn.className = "btn small danger" + (armed ? " armed" : "");
    delBtn.textContent = armed ? "בטוח?" : "מחק";
    delBtn.addEventListener("click", async () => {
      if (state.armedDeleteId !== story.id) {
        resetArmedDelete();
        resetArmedClearAll();
        state.armedDeleteId = story.id;
        renderHistoryList();
        state.armedDeleteTimer = setTimeout(() => {
          resetArmedDelete();
          renderHistoryList();
        }, 5000);
        return;
      }

      resetArmedDelete();
      await window.StoryDB.remove(story.id);
      await refreshSaved();
    });

    row.append(openBtn, delBtn);
    els.historyList.appendChild(row);

    if (armed) {
      const warnBox = document.createElement("p");
      warnBox.style.cssText =
        "margin:2px 0 4px;padding:8px 10px;border-radius:10px;background:rgba(229,140,140,0.14);border:1px solid var(--danger);color:var(--danger);font-size:0.84rem;line-height:1.4;";
      warnBox.textContent =
        story.source === "custom"
          ? "⚠️ שים לב: סיפור זה נוצר ב-AI ויימחק לצמיתות ללא אפשרות שחזור. לחץ שוב על 'בטוח?' לאישור."
          : "⚠️ הסיפור יוסר מרשימת השמורים ויחזור לספרייה. לחץ שוב על 'בטוח?' לאישור.";
      els.historyList.appendChild(warnBox);
    }
  }
}

async function refreshSaved() {
  try {
    state.saved = await window.StoryDB.getAll();
  } catch {
    state.saved = [];
  }
  syncSavedSlots();
  renderStoryList();
  renderHistoryList();
  updatePlayerView();
}
function updatePlayerView() {
  const slot = getActiveSlot();
  if (!slot.story) {
    els.player.hidden = true;
    return;
  }

  const total = slot.story.paragraphs.length;
  const safeIdx = Math.max(0, Math.min(slot.index, total - 1));
  slot.index = safeIdx;

  const saved = isSaved(slot.story.id);
  const fav = isFavorite(slot.story.id);

  els.player.hidden = false;
  els.title.textContent = slot.story.title;

  if (els.continueBtn) {
    els.continueBtn.hidden = !navigator.onLine;
    els.continueBtn.disabled = state.generating;
  }

  els.save.classList.toggle("fav-on", saved);
  els.save.setAttribute("aria-pressed", String(saved));
  els.save.textContent = saved ? "שמור ✓" : "שמור";

  els.fav.classList.toggle("fav-on", fav);
  els.fav.setAttribute("aria-pressed", String(fav));
  els.fav.textContent = fav ? "במועדפים" : "מועדף";

  els.progress.textContent = `${safeIdx + 1} / ${total}`;
  els.paragraph.textContent = slot.story.paragraphs[safeIdx] || "";
  els.prev.disabled = safeIdx === 0;
  els.next.disabled = safeIdx >= total - 1;
  els.resume.hidden = safeIdx === 0 || window.SpeechController.isPlaying();
}


function selectStory(story, { resetPosition = false, targetSlot = getActiveSlotKey() } = {}) {
  window.SpeechController.clearPlayback();
  const slot = state.tabs[targetSlot];
  slot.story = story;
  slot.index = resetPosition ? 0 : Math.min(loadPosition(story.id), story.paragraphs.length - 1);

  if (targetSlot === getActiveSlotKey()) {
    if (resetPosition) savePosition();
    els.pause.disabled = true;
    els.pause.textContent = "השהה";
    els.status.textContent = slot.index > 0 ? "נשמר מיקום קודם." : "";
    renderStoryList();
    renderHistoryList();
    updatePlayerView();
  }
}

function jumpBy(delta) {
  const slot = getActiveSlot();
  if (!slot.story) return;
  const total = slot.story.paragraphs.length;
  const target = Math.max(0, Math.min(slot.index + delta, total - 1));
  if (target === slot.index) return;

  const wasPlaying = window.SpeechController.isPlaying();
  slot.index = target;
  savePosition();
  if (wasPlaying) startPlayback(target);
  else updatePlayerView();
}

function startPlayback(startIndex) {
  const slot = getActiveSlot();
  if (!slot.story) return;
  window.StoryDB.save(slot.story).then(refreshSaved).catch(() => {});

  els.pause.disabled = false;
  els.pause.textContent = "השהה";
  els.status.textContent = "";

  window.SpeechController.speakStory({
    story: slot.story,
    startIndex,
    voiceSelectEl: els.voiceSelect,
    onUnsupported: () => {
      els.pause.disabled = true;
      els.status.textContent = "הדפדפן הזה לא תומך בהקראה קולית.";
    },
    onParagraph: (idx) => {
      slot.index = idx;
      updatePlayerView();
      savePosition();
    },
    onComplete: () => {
      els.pause.disabled = true;
      els.status.textContent = "הסיפור הסתיים. לילה שקט.";
      slot.index = 0;
      savePosition();
      updatePlayerView();
    },
    onError: () => {
      els.pause.disabled = true;
      els.status.textContent = "ההקראה נעצרה. לחץ המשך מכאן.";
      updatePlayerView();
    }
  });
}
if (els.modeTabs) {
  els.modeTabs.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-mode]");
    if (!btn) return;
    setMode(btn.dataset.mode);
  });
}

window.addEventListener("offline", () => {
  window.onTurnstileSuccess?.();
  if (state.mode === "online") {
    setMode(state.saved.length ? "saved" : "library");
  }
  updatePlayerView();
});

window.addEventListener("online", () => {
  updatePlayerView();
});


if (els.instructionsForm) {
  els.instructionsForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (state.generating) return;

    const instructions = (els.instructionsInput?.value || "").trim().slice(0, 300);
    if (!instructions) {
      els.instructionsInput?.focus();
      return;
    }

    state.generating = true;
    if (els.instructionsInput) els.instructionsInput.disabled = true;
    if (els.generateBtn) {
      els.generateBtn.disabled = true;
      els.generateBtn.textContent = "מכין סיפור...";
    }
    if (els.generateStatus) {
      els.generateStatus.textContent = "הסיפור שלך עכשיו בהכנה, זה יכול לקחת כמה שניות...";
    }

    const slowNoticeTimer = setTimeout(() => {
      if (state.generating && els.generateStatus) {
        els.generateStatus.textContent = "עדיין כותב את הסיפור, עוד רגע...";
      }
    }, 12000);

    let failed = false;
    try {
      const result = await generateStoryFromInstructions(instructions);
      if (result?.source === "custom" && els.instructionsInput) {
        els.instructionsInput.value = "";
      } else {
        failed = true;
      }
    } finally {
      clearTimeout(slowNoticeTimer);
      state.generating = false;
      if (els.instructionsInput) els.instructionsInput.disabled = false;
      if (!failed && els.generateStatus) {
        els.generateStatus.textContent = "";
      }
    }
  });
}

els.historyTabs.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-history-tab]");
  if (!btn) return;
  window.SpeechController.clearPlayback();
  els.pause.disabled = true;
  els.pause.textContent = "השהה";

  state.historyTab = btn.dataset.historyTab;
  resetArmedDelete();
  resetArmedClearAll();
  for (const el of els.historyTabs.querySelectorAll(".chip")) {
    el.classList.toggle("active", el === btn);
  }
  syncSavedSlots();
  const active = getCurrentStory();
  els.status.textContent = active && getActiveSlot().index > 0 ? "נשמר מיקום קודם." : "";
  renderHistoryList();
  updatePlayerView();
});

els.clearHistoryBtn.addEventListener("click", async () => {
  if (!state.armedClearAll) {
    state.armedClearAll = true;
    els.clearHistoryBtn.textContent = "מחק לצמיתות?";
    els.clearHistoryBtn.classList.add("armed");
    if (els.clearAllWarning) {
      els.clearAllWarning.textContent = "⚠️ שים לב: פעולה זו תמחק את כל הרשימה. סיפורים אישיים שנוצרו ב-AI יימחקו לצמיתות ללא אפשרות שחזור (סיפורי ספרייה יחזרו לספרייה). לחץ שוב לאישור.";
      els.clearAllWarning.hidden = false;
    }
    state.armedClearTimer = setTimeout(resetArmedClearAll, 5000);
    return;
  }

  resetArmedClearAll();
  resetArmedDelete();
  await window.StoryDB.clearNonFavorites();
  await refreshSaved();
});
function resetArmedUnsave() {
  clearTimeout(state.armedUnsaveTimer);
  state.armedUnsaveId = null;
  els.save.classList.remove("danger", "armed");
  if (els.unsaveWarning) {
    els.unsaveWarning.hidden = true;
    els.unsaveWarning.textContent = "";
  }
}

els.save.addEventListener("click", async () => {
  const current = getCurrentStory();
  if (!current) return;

  if (isSaved(current.id)) {
    if (current.source === "custom" && state.armedUnsaveId !== current.id) {
      resetArmedUnsave();
      state.armedUnsaveId = current.id;
      els.save.classList.add("danger", "armed");
      els.save.textContent = "מחק לצמיתות?";
      if (els.unsaveWarning) {
        els.unsaveWarning.textContent = "⚠️ שים לב: הסרת השמירה תמחק את הסיפור האישי לצמיתות ללא אפשרות שחזור. לחץ שוב על 'מחק לצמיתות?' לאישור.";
        els.unsaveWarning.hidden = false;
      }
      state.armedUnsaveTimer = setTimeout(() => {
        resetArmedUnsave();
        updatePlayerView();
      }, 5000);
      return;
    }

    resetArmedUnsave();
    els.status.textContent = current.source === "custom"
      ? "הסיפור האישי נמחק לצמיתות."
      : "הוסר מהשמורים וחזר לספרייה.";
    await window.StoryDB.remove(current.id);
  } else {
    resetArmedUnsave();
    await window.StoryDB.save(current, { favorite: false, touchSavedAt: true });
    els.status.textContent = "הסיפור נשמר במכשיר.";
  }

  await refreshSaved();
});

els.fav.addEventListener("click", async () => {
  const current = getCurrentStory();
  if (!current) return;
  await window.StoryDB.save(current, { favorite: !isFavorite(current.id) });
  await refreshSaved();
});

if (els.continueBtn) {
  els.continueBtn.addEventListener("click", async () => {
    const current = getCurrentStory();
    if (!current || state.generating) return;

    if (!navigator.onLine) {
      els.status.textContent = "אין חיבור לרשת — לא ניתן ליצור פרק המשך כעת.";
      return;
    }

    state.generating = true;
    els.continueBtn.disabled = true;
    els.continueBtn.textContent = "כותב המשך...";
    els.status.textContent = "מכין פרק המשך לסיפור, זה יכול לקחת כמה שניות...";

    const tailParagraphs = current.paragraphs.slice(-4).join("\n\n");
    const openingParagraph = current.paragraphs[0] || "";
    const previousContext = `כותרת הפרק הקודם: ${current.title}\nתחילת הסיפור: ${openingParagraph}\nסיום הפרק הקודם:\n${tailParagraphs}`.slice(0, 1200);
    const instructions = `כתוב פרק המשך ישיר, רגוע ושלם לסיפור "${current.title}", תוך שמירה על אותן דמויות ואותה אווירה שלווה.`;

    try {
      const { story: generatedText, errorCode } = await window.StoryService.requestGeneratedStory(
        instructions,
        current.audience || "מבוגר",
        previousContext
      );

      if (generatedText) {
        const sequelStory = window.StoryService.buildCustomStory(
          generatedText,
          `${current.title} · המשך`,
          current.audience || "מבוגר"
        );

        if (sequelStory.paragraphs.length) {
          let savedRecord = sequelStory;
          try {
            const res = await window.StoryDB.save(sequelStory, { favorite: false, touchSavedAt: true });
            if (res) savedRecord = res;
            await refreshSaved();
          } catch {}

          setMode("saved");
          state.historyTab = "other";
          if (els.historyTabs) {
            for (const el of els.historyTabs.querySelectorAll(".chip")) {
              el.classList.toggle("active", el.dataset.historyTab === "other");
            }
          }
          selectStory(savedRecord, { resetPosition: true, targetSlot: "saved_other" });
          els.status.textContent = "פרק ההמשך מוכן!";
          return;
        }
      }

      els.status.textContent = window.StoryService.getFriendlyErrorMessage(errorCode);
    } finally {
      state.generating = false;
      els.continueBtn.disabled = false;
      els.continueBtn.textContent = "פרק המשך";
    }
  });
}

els.prev.addEventListener("click", () => jumpBy(-1));
els.next.addEventListener("click", () => jumpBy(1));
els.play.addEventListener("click", () => startPlayback(0));
els.resume.addEventListener("click", () => startPlayback(getActiveSlot().index));

els.pause.addEventListener("click", () => {
  const isPaused = window.SpeechController.togglePause();
  els.pause.textContent = isPaused ? "המשך" : "השהה";
  els.status.textContent = isPaused ? "מושהה." : "";
});

els.stop.addEventListener("click", () => {
  window.SpeechController.clearPlayback();
  els.pause.disabled = true;
  els.pause.textContent = "השהה";
  els.status.textContent = "נעצר.";
  updatePlayerView();
});

const initialRate = window.SpeechController.getRate();
els.rateInput.value = String(initialRate);
els.rateValue.textContent = initialRate.toFixed(2);
els.rateInput.addEventListener("input", () => {
  const updatedRate = window.SpeechController.setRate(els.rateInput.value);
  els.rateValue.textContent = updatedRate.toFixed(2);
});

if (els.voiceSelect) {
  els.voiceSelect.addEventListener("change", () => {
    window.SpeechController.setVoiceByUri(els.voiceSelect.value);
  });
}

if (els.toggleContactBtn && els.contactPanel) {
  els.toggleContactBtn.addEventListener("click", () => {
    els.contactPanel.hidden = !els.contactPanel.hidden;
    if (!els.contactPanel.hidden) els.contactMessage?.focus();
  });
}

if (els.contactForm) {
  els.contactForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!navigator.onLine) {
      els.contactStatus.textContent = "אין חיבור לרשת — לא ניתן לשלוח הודעה כעת.";
      return;
    }
    const message = (els.contactMessage?.value || "").trim();
    if (message.length < 3) return els.contactMessage?.focus();

    const turnstileToken =
      window.turnstile?.getResponse?.() ||
      document.querySelector('[name="cf-turnstile-response"]')?.value ||
      "";

    els.contactSubmitBtn.disabled = true;
    els.contactSubmitBtn.textContent = "שולח...";
    els.contactStatus.textContent = "";

    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: els.contactName?.value || "",
          replyTo: els.contactReply?.value || "",
          website: els.contactWebsite?.value || "",
          message,
          turnstileToken
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.error === "rate_limited") throw new Error("שלחת הודעה לאחרונה — המתן מספר דקות ונסה שוב.");
        if (data.error === "bot_blocked") throw new Error("אימות האבטחה לא הושלם — המתן שנייה ונסה שוב.");
        if (data.error === "blocked_word") throw new Error("ההודעה כוללת ביטוי אסור.");
        throw new Error("לא הצלחנו לשלוח כרגע, נסה שוב מאוחר יותר.");
      }

      els.contactName.value = "";
      els.contactReply.value = "";
      els.contactMessage.value = "";
      els.contactStatus.textContent = "תודה! ההודעה נשלחה ונשמרה במערכת ✓";
    } catch (err) {
      els.contactStatus.textContent = err.message;
    } finally {
      els.contactSubmitBtn.disabled = false;
      els.contactSubmitBtn.textContent = "שלח הודעה";
      try {
        window.turnstile?.reset?.();
        window.onTurnstileReset?.();
      } catch {}
    }
  });
}

window.HasipurAPI = {
  generateStoryFromInstructions
};

async function init() {
  window.SpeechController.populateHebrewVoices(els.voiceSelect);
  if ("speechSynthesis" in window) {
    window.speechSynthesis.addEventListener("voiceschanged", () => {
      window.SpeechController.populateHebrewVoices(els.voiceSelect);
    });
  }

  let activeStories = [];
  try {
    const remoteRes = await fetch("/api/stories");
    if (remoteRes.ok) {
      const data = await remoteRes.json();
      if (Array.isArray(data?.stories) && data.stories.length > 0) {
        activeStories = data.stories;
      }
    }
  } catch {}

  if (!activeStories.length) {
    try {
      const localRes = await fetch("./stories.json");
      const raw = await localRes.json();
      if (Array.isArray(raw)) activeStories = raw;
    } catch {}
  }

  state.stories = [...activeStories].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  await refreshSaved();

  if (navigator.onLine) {
    setMode("online");
  } else {
    setMode(state.saved.length ? "saved" : "library");
  }
}

init();
