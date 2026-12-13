(() => {
  const RATE_KEY = "hasipur_rate_v1";
  const VOICE_KEY = "hasipur_voice_uri_v1";

  let voice = null;
  let rate = Number(localStorage.getItem(RATE_KEY)) || 0.88;
  let runId = 0;
  let playing = false;
  let paused = false;
  let timer = null;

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
    clearTimeout(timer);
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

    const next = () => {
      if (myRun !== runId) return;
      if (currentIdx >= story.paragraphs.length) {
        playing = false;
        if (onComplete) onComplete();
        return;
      }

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

      utter.onerror = () => {
        if (myRun !== runId) return;
        playing = false;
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
    } else {
      window.speechSynthesis.resume();
      paused = false;
    }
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
