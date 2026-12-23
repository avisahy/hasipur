(() => {
  const RATE_KEY = "hasipur_rate_v1";
  const VOICE_KEY = "hasipur_voice_uri_v1";

  let voice = null;
  let rate = Number(localStorage.getItem(RATE_KEY)) || 0.88;
  let runId = 0;
  let playing = false;
  let paused = false;
  let timer = null;
  let wakeLock = null;
  let activeSession = null;

  async function requestWakeLock() {
    if (!("wakeLock" in navigator) || wakeLock) return;
    try {
      wakeLock = await navigator.wakeLock.request("screen");
      wakeLock.addEventListener("release", () => {
        wakeLock = null;
      });
    } catch {}
  }

  async function releaseWakeLock() {
    if (!wakeLock) return;
    try {
      await wakeLock.release();
    } catch {}
    wakeLock = null;
  }

  function updateMediaSession(story) {
    if (!("mediaSession" in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: story?.title || "הסיפור שלי",
        artist: "הסיפור שלי · סיפור ללילה",
        artwork: [
          { src: "./icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "./icons/icon-512.png", sizes: "512x512", type: "image/png" }
        ]
      });
      navigator.mediaSession.playbackState = playing && !paused ? "playing" : "paused";
      navigator.mediaSession.setActionHandler("play", () => {
        if (paused) togglePause();
      });
      navigator.mediaSession.setActionHandler("pause", () => {
        if (playing && !paused) togglePause();
      });
      navigator.mediaSession.setActionHandler("stop", () => {
        clearPlayback();
      });
    } catch {}
  }

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && playing && !paused) {
      requestWakeLock();
      if ("speechSynthesis" in window && !window.speechSynthesis.speaking && activeSession) {
        const s = activeSession;
        speakStory({ ...s, startIndex: s.currentIdx });
      }
    }
  });

  function populateHebrewVoices(voiceSelectEl) {
    if (!("speechSynthesis" in window)) return;
    const heVoices = window.speechSynthesis
      .getVoices()
      .filter((v) => v.lang.toLowerCase().startsWith("he"));

    const savedUri = localStorage.getItem(VOICE_KEY) || "";
    if (!heVoices.length) {
      voice = null;
      if (voiceSelectEl) voiceSelectEl.innerHTML = `<option value="">קול ברירת מחדל</option>`;
      return;
    }

    const chosen = heVoices.find((v) => v.voiceURI === savedUri) || heVoices[0];
    voice = chosen;

    if (!voiceSelectEl) return;
    voiceSelectEl.innerHTML = "";
    for (const v of heVoices) {
      const opt = document.createElement("option");
      opt.value = v.voiceURI;
      opt.textContent = v.name;
      voiceSelectEl.appendChild(opt);
    }
    voiceSelectEl.value = chosen.voiceURI;
  }

  function clearPlayback() {
    runId += 1;
    playing = false;
    paused = false;
    activeSession = null;
    clearTimeout(timer);
    releaseWakeLock();
    if ("mediaSession" in navigator) {
      try {
        navigator.mediaSession.playbackState = "none";
      } catch {}
    }
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  }

  function getSpokenText(story, idx) {
    return story.spokenParagraphs?.[idx] ?? story.paragraphs[idx] ?? "";
  }

  function speakStory({ story, startIndex, voiceSelectEl, onParagraph, onComplete, onError, onUnsupported }) {
    if (!story) return;
    if (!("speechSynthesis" in window)) {
      if (onUnsupported) onUnsupported();
      return;
    }

    clearPlayback();
    populateHebrewVoices(voiceSelectEl);

    const myRun = runId;
    playing = true;
    let currentIdx = Math.max(0, Math.min(startIndex, story.paragraphs.length - 1));
    activeSession = { story, currentIdx, voiceSelectEl, onParagraph, onComplete, onError, onUnsupported };

    requestWakeLock();
    updateMediaSession(story);

    const next = () => {
      if (myRun !== runId) return;
      if (currentIdx >= story.paragraphs.length) {
        playing = false;
        activeSession = null;
        releaseWakeLock();
        if ("mediaSession" in navigator) {
          try {
            navigator.mediaSession.playbackState = "none";
          } catch {}
        }
        if (onComplete) onComplete();
        return;
      }

      if (activeSession) activeSession.currentIdx = currentIdx;
      if (onParagraph) onParagraph(currentIdx);

      const utter = new SpeechSynthesisUtterance(getSpokenText(story, currentIdx));
      utter.lang = "he-IL";
      utter.rate = rate;
      if (voice) utter.voice = voice;

      utter.onend = () => {
        if (myRun !== runId) return;
        currentIdx += 1;
        timer = setTimeout(next, 500);
      };

      utter.onerror = (ev) => {
        if (myRun !== runId) return;
        if (ev?.error === "interrupted" || ev?.error === "canceled") return;
        playing = false;
        activeSession = null;
        releaseWakeLock();
        if (onError) onError();
      };

      window.speechSynthesis.speak(utter);
    };

    next();
  }

  function togglePause() {
    if (!("speechSynthesis" in window)) return paused;
    if (!paused) {
      window.speechSynthesis.pause();
      paused = true;
      releaseWakeLock();
    } else {
      window.speechSynthesis.resume();
      paused = false;
      requestWakeLock();
    }
    if (activeSession) updateMediaSession(activeSession.story);
    return paused;
  }

  function setRate(newRate) {
    rate = Number(newRate);
    localStorage.setItem(RATE_KEY, String(rate));
    return rate;
  }

  function setVoiceByUri(uri) {
    localStorage.setItem(VOICE_KEY, uri);
    if ("speechSynthesis" in window) {
      voice = window.speechSynthesis.getVoices().find((v) => v.voiceURI === uri) || null;
    }
  }

  window.SpeechController = {
    populateHebrewVoices,
    clearPlayback,
    speakStory,
    togglePause,
    setRate,
    setVoiceByUri,
    getRate: () => rate,
    isPlaying: () => playing
  };
})();
