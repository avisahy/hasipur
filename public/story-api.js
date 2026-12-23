(() => {
  const STORY_API_TIMEOUT_MS = 60000;

  const ERROR_MESSAGES = {
    bot_blocked: "אימות האבטחה לא הושלם — המתן שנייה ונסה ללחוץ שוב על צור סיפור.",
    offline: "אין חיבור לרשת — נבחר סיפור מהמאגר המקומי.",
    timeout: "יצירת הסיפור התעכבה — נבחר סיפור מהמאגר המקומי.",
    rate_limited: "הגעת למגבלת היצירה הזמנית — נבחר סיפור מהמאגר המקומי.",
    provider_overloaded: "השירות עמוס כרגע — נבחר סיפור מהמאגר המקומי.",
    blocked_or_empty: "לא ניתן ליצור סיפור מההוראות האלה — נבחר סיפור מהמאגר המקומי.",
    default: "לא הצלחנו ליצור סיפור חדש כרגע — נבחר סיפור מהמאגר המקומי."
  };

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

  function cleanTitle(rawTitle) {
    return String(rawTitle || "")
      .replace(/^#+\s*/, "")
      .replace(/^כותרת\s*:\s*/i, "")
      .replace(/[*_"״']/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function buildFallbackTitle(instructions) {
    const clean = String(instructions || "").replace(/\s+/g, " ").trim();
    if (!clean) return "סיפור אישי";
    if (clean.length <= 42) return clean;
    const cut = clean.slice(0, 42);
    const lastSpace = cut.lastIndexOf(" ");
    return `${(lastSpace > 15 ? cut.slice(0, lastSpace) : cut).trim()}…`;
  }

  function buildCustomStory(text, instructions, audience, customTitle) {
    const allParagraphs = splitStoryParagraphs(text);
    const explicit = cleanTitle(customTitle);

    let title = explicit;
    let paragraphs = allParagraphs;

    if (!title && allParagraphs.length > 1 && allParagraphs[0].length <= 65) {
      title = cleanTitle(allParagraphs[0]);
      paragraphs = allParagraphs.slice(1);
    }

    if (!title) {
      title = buildFallbackTitle(instructions);
    }

    return {
      id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title,
      audience,
      source: "custom",
      createdAt: Date.now(),
      paragraphs
    };
  }

  function getFriendlyErrorMessage(errorCode) {
    return ERROR_MESSAGES[errorCode] || ERROR_MESSAGES.default;
  }

      async function requestGeneratedStory(instructions, audience, previousContext = "") {
    if (!navigator.onLine) {
      console.warn("[hasipur] offline, falling back to local story");
      return { story: null, errorCode: "offline" };
    }

    const turnstileToken =
      window.turnstile?.getResponse?.() ||
      document.querySelector('[name="cf-turnstile-response"]')?.value ||
      "";

    const payload = `קהל יעד: ${audience}.\n${String(instructions || "").trim()}`.slice(0, 1500);
    const contextText = String(previousContext || "").trim().slice(0, 1200);
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), STORY_API_TIMEOUT_MS);

    try {
      const res = await fetch("/api/story", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          instructions: payload,
          previousContext: contextText,
          turnstileToken
        }),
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
        return { story: null, errorCode: data?.error || "default" };
      }

      return { story: data.story, errorCode: null };
    } catch (err) {
      const isTimeout = err?.name === "AbortError";
      console.warn("[hasipur] request failed, falling back to local story:", err?.name || err);
      return { story: null, errorCode: isTimeout ? "timeout" : "default" };
    } finally {
      clearTimeout(timeoutId);
      try {
        window.turnstile?.reset?.();
        window.onTurnstileReset?.();
      } catch {}
    }
  }


  window.onTurnstileSuccess = function () {
    const badge = document.getElementById("securityBadge");
    if (badge) {
      badge.classList.add("verified");
      badge.textContent = "Cloudflare מוגן אוטומטית מפני בוטים";
    }
    const btn = document.getElementById("generateBtn");
    if (btn) {
      btn.disabled = false;
      btn.textContent = "צור סיפור";
    }
  };

  window.onTurnstileReset = function () {
    const badge = document.getElementById("securityBadge");
    if (badge) {
      badge.classList.remove("verified");
      badge.textContent = "מאמת הגנת בוטים...";
    }
    const btn = document.getElementById("generateBtn");
    if (btn && navigator.onLine) {
      btn.disabled = true;
      btn.textContent = "מאמת אבטחה...";
    }
  };

  if (
    !navigator.onLine ||
    window.turnstile?.getResponse?.() ||
    document.querySelector('[name="cf-turnstile-response"]')?.value
  ) {
    window.onTurnstileSuccess();
  }
    


  window.StoryService = {
    requestGeneratedStory,
    buildCustomStory,
    getFriendlyErrorMessage
  };
})();
