(() => {
  let state = { data: null, otpStep: false };
  const $ = (id) => document.getElementById(id);

  async function api(path, options = {}) {
    const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
    const res = await fetch(path, { ...options, headers, credentials: "same-origin" });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && path !== "/api/admin/login") {
      showLogin();
      throw new Error("פג תוקף ההתחברות");
    }
    if (!res.ok) throw new Error(data.error || `שגיאה ${res.status}`);
    return data;
  }

  function resetLoginForm() {
    state.otpStep = false;
    $("loginPassword").value = "";
    $("loginPassword").readOnly = false;
    $("loginOtpInput").value = "";
    $("loginOtpInput").hidden = true;
    $("loginOtpInput").required = false;
    $("resetLoginBtn").hidden = true;
    $("loginBtn").textContent = "כניסה";
    $("loginStatus").textContent = "";
  }

  function showLogin() {
    resetLoginForm();
    $("adminApp").hidden = true;
    $("logoutBtn").hidden = true;
    $("loginPanel").hidden = false;
  }

  async function logout() {
    await api("/api/admin/logout", { method: "POST" }).catch(() => {});
    showLogin();
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderStats(logs) {
    const total = logs.length;
    const okCount = logs.filter((l) => l.status === "ok").length;
    const errCount = total - okCount;
    const latencies = logs.filter((l) => l.status === "ok" && l.latency_ms).map((l) => l.latency_ms);
    const avgSec = latencies.length
      ? (latencies.reduce((a, b) => a + b, 0) / latencies.length / 1000).toFixed(1) + " שנ׳"
      : "-";

    $("kpiGrid").innerHTML = `
      <div class="stat-card"><small>סה״כ שאילתות (30 יום)</small><strong>${total}</strong></div>
      <div class="stat-card"><small>הצליחו</small><strong style="color:#6ee7b7;">${okCount}</strong></div>
      <div class="stat-card"><small>נחסמו / שגיאות</small><strong style="color:var(--danger);">${errCount}</strong></div>
      <div class="stat-card"><small>זמן תגובה ממוצע</small><strong>${avgSec}</strong></div>
    `;

    const modelCounts = {};
    for (const l of logs) {
      if (l.model) modelCounts[l.model] = (modelCounts[l.model] || 0) + 1;
    }

    const rows = Object.entries(modelCounts).map(([label, val]) => ({ label, val, err: false }));
    const maxVal = Math.max(1, ...rows.map((r) => r.val));

    $("chartsContainer").innerHTML = rows.length
      ? rows.map((r) => `
          <div class="bar-row">
            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(r.label)}</span>
            <div class="bar-track"><div class="bar-fill ${r.err ? "err" : ""}" style="width:${Math.round((r.val / maxVal) * 100)}%"></div></div>
            <strong>${r.val}</strong>
          </div>
        `).join("")
      : `<p class="status">אין עדיין מספיק נתונים לגרפים.</p>`;
  }
  function renderLogs(logs) {
    const tbody = $("logsTableBody");
    if (!logs.length) {
      tbody.innerHTML = `<tr><td colspan="5" style="color:var(--muted);">אין עדיין רשומות ביומן.</td></tr>`;
      return;
    }

    tbody.innerHTML = logs.map((l) => {
      const dateStr = new Date(l.created_at).toLocaleString("he-IL", {
        day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit"
      });
      const loc = [l.country, l.city].filter(Boolean).join(", ");
      const statusBadge = l.status === "ok"
        ? `<span class="badge ok">הצלחה</span>`
        : `<span class="badge ${escapeHtml(l.status)}">${escapeHtml(l.error_code || l.status)}</span>`;
      const sec = l.latency_ms ? `${(l.latency_ms / 1000).toFixed(1)}s` : "-";
      const debugLine = l.debug_detail ? `<div class="mono">${escapeHtml(l.debug_detail)}</div>` : "";

      return `
        <tr>
          <td style="white-space:nowrap;">${escapeHtml(dateStr)}</td>
          <td><div>${escapeHtml(loc)}</div><div class="mono">${escapeHtml(l.masked_ip)}</div></td>
          <td style="max-width:260px;">${escapeHtml(l.prompt || "-")}${debugLine}</td>
          <td>${statusBadge}<div class="mono">${escapeHtml(l.model || "")}</div></td>
          <td>${sec}</td>
        </tr>
      `;
    }).join("");
  }

  function renderStories(stories) {
    const container = $("adminStoriesList");
    if (!stories.length) {
      container.innerHTML = `<p class="status">אין עדיין סיפורים במסד הנתונים (D1). לחץ על "ייבא סיפורי ברירת מחדל (JSON)" כדי להעביר את כל הסיפורים לכאן.</p>`;
      return;
    }

    container.innerHTML = stories.map((s) => `
      <div class="history-row">
        <div class="story-item" style="cursor:default;">
          <span class="history-title">${escapeHtml(s.title)}</span>
          <small>${s.paragraphs.length} פסקאות</small>
        </div>
        <button type="button" class="btn small" data-edit="${escapeHtml(s.id)}">ערוך</button>
        <button type="button" class="btn small danger" data-del="${escapeHtml(s.id)}">מחק</button>
      </div>
    `).join("");

    container.querySelectorAll("[data-edit]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const story = stories.find((item) => item.id === btn.dataset.edit);
        if (!story) return;
        $("editStoryId").value = story.id;
        $("storyTitleInput").value = story.title;
        $("storyBodyInput").value = story.paragraphs.join("\n\n");
        $("cancelEditBtn").hidden = false;
        $("storyTitleInput").focus();
      });
    });

    container.querySelectorAll("[data-del]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!confirm("למחוק את הסיפור מהספרייה הציבורית?")) return;
        await api("/api/admin/stories", {
          method: "DELETE",
          body: JSON.stringify({ id: btn.dataset.del })
        });
        await loadOverview();
      });
    });
  }
  function renderInbox(emails) {
    const container = $("inboxList");
    if (!container) return;
    if (!emails.length) {
      container.innerHTML = `<p class="status">אין עדיין הודעות נכנסות.</p>`;
      return;
    }

    container.innerHTML = emails.map((m) => {
      const dateStr = new Date(m.created_at).toLocaleString("he-IL", {
        day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit"
      });
      return `
        <div class="stat-card" style="display:grid;gap:8px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
            <strong style="font-size:1rem;">${escapeHtml(m.subject)}</strong>
            <span class="mono">${escapeHtml(dateStr)}</span>
          </div>
          <div class="mono">מאת: ${escapeHtml(m.from_addr)} · אל: ${escapeHtml(m.to_addr)}</div>
          <div style="white-space:pre-wrap;font-size:0.92rem;color:var(--text);background:#121722;padding:10px;border-radius:8px;border:1px solid var(--line);">${escapeHtml(m.body_text)}</div>
          <div style="display:flex;justify-content:flex-end;">
            <button type="button" class="btn small danger" data-del-email="${escapeHtml(m.id)}">מחק הודעה</button>
          </div>
        </div>
      `;
    }).join("");

    container.querySelectorAll("[data-del-email]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!confirm("למחוק הודעה זו מהתצוגה באדמין?")) return;
        await api("/api/admin/emails", {
          method: "DELETE",
          body: JSON.stringify({ id: btn.dataset.delEmail })
        });
        await loadOverview();
      });
    });
  }

  function fillSettings(settings) {
    $("setAiEnabled").checked = settings.ai_enabled !== "false";
    if ($("setDailyLimit")) $("setDailyLimit").value = settings.daily_limit || "150";
    $("setPrimaryModel").value = settings.primary_model || "gemini-3.8-flash";
    $("setFallbackModel").value = settings.fallback_model || "gemini-3.5-flash-lite";
    $("setSystemRules").value = settings.system_rules || "";
    $("setBlockedWords").value = settings.blocked_words || "";
  }

  async function loadOverview() {
    const data = await api("/api/admin/overview");
    state.data = data;
    renderStats(data.logs || []);
    renderLogs(data.logs || []);
    renderStories(data.stories || []);
    renderInbox(data.emails || []);
    fillSettings(data.settings || {});
  }
  $("resetLoginBtn").addEventListener("click", resetLoginForm);

  $("loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    $("loginBtn").disabled = true;
    $("loginStatus").textContent = state.otpStep ? "מאמת קוד..." : "בודק פרטים...";

    try {
      const res = await api("/api/admin/login", {
        method: "POST",
        body: JSON.stringify({
          password: $("loginPassword").value,
          otp: state.otpStep ? $("loginOtpInput").value.trim() : ""
        })
      });

      if (res.otpRequired) {
        state.otpStep = true;
        $("loginPassword").readOnly = true;
        $("loginOtpInput").hidden = false;
        $("loginOtpInput").required = true;
        $("resetLoginBtn").hidden = false;
        $("loginBtn").textContent = "אמת קוד והיכנס";
        $("loginStatus").textContent = res.message || "קוד אימות נשלח למייל שלך.";
        $("loginOtpInput").focus();
        return;
      }

      resetLoginForm();
      $("loginPanel").hidden = true;
      $("adminApp").hidden = false;
      $("logoutBtn").hidden = false;
      await loadOverview();
    } catch (err) {
      $("loginStatus").textContent = err.message;
    } finally {
      $("loginBtn").disabled = false;
    }
  });

  $("logoutBtn").addEventListener("click", logout);
  $("refreshBtn").addEventListener("click", () => loadOverview().catch(alert));
  
  if ($("refreshInboxBtn")) {
    $("refreshInboxBtn").addEventListener("click", async () => {
      const btn = $("refreshInboxBtn");
      const statusEl = $("inboxRefreshStatus");
      btn.disabled = true;
      btn.textContent = "מרענן...";
      if (statusEl) statusEl.textContent = "";
      try {
        await loadOverview();
        if (statusEl) {
          statusEl.textContent = "עודכן כעת ✓";
          setTimeout(() => { statusEl.textContent = ""; }, 2500);
        }
      } catch (err) {
        if (statusEl) statusEl.textContent = "שגיאה: " + err.message;
      } finally {
        btn.disabled = false;
        btn.textContent = "רענן הודעות";
      }
    });
  }


  $("adminTabs").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-tab]");
    if (!btn) return;
    const target = btn.dataset.tab;
    $("adminTabs").querySelectorAll(".chip").forEach((c) => c.classList.toggle("active", c === btn));
    ["stats", "inbox", "library", "settings"].forEach((t) => {
      $(`tab-${t}`).hidden = t !== target;
    });
  });

  $("clearLogsBtn").addEventListener("click", async () => {
    if (!confirm("למחוק את כל היסטוריית הלוגים?")) return;
    await api("/api/admin/logs", { method: "DELETE" });
    await loadOverview();
  });

  $("exportBtn").addEventListener("click", () => {
    if (!state.data) return;
    const blob = new Blob([JSON.stringify(state.data.logs || [], null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `hasipur-logs-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  });
  $("aiFillBtn").addEventListener("click", async () => {
    const prompt = $("storyPromptAi").value.trim();
    if (!prompt) return $("storyPromptAi").focus();
    $("aiFillBtn").disabled = true;
    $("aiFillStatus").textContent = "מייצר טיוטה...";
    try {
      const res = await api("/api/admin/generate", {
        method: "POST",
        body: JSON.stringify({ instructions: prompt })
      });
      const parts = String(res.story || "").split(/\n\s*\n+/).map((p) => p.trim()).filter(Boolean);
      if (parts.length > 1 && parts[0].length <= 65) {
        $("storyTitleInput").value = parts[0].replace(/^#+\s*|[*_"״']/g, "").trim();
        $("storyBodyInput").value = parts.slice(1).join("\n\n");
      } else {
        $("storyBodyInput").value = parts.join("\n\n");
      }
      $("aiFillStatus").textContent = `הטיוטה מוכנה (${res.model})`;
    } catch (err) {
      $("aiFillStatus").textContent = err.message;
    } finally {
      $("aiFillBtn").disabled = false;
    }
  });

  $("cancelEditBtn").addEventListener("click", () => {
    $("editStoryId").value = "";
    $("storyTitleInput").value = "";
    $("storyBodyInput").value = "";
    $("cancelEditBtn").hidden = true;
  });

  $("storyForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    $("storyFormStatus").textContent = "שומר...";
    try {
      await api("/api/admin/stories", {
        method: "POST",
        body: JSON.stringify({
          id: $("editStoryId").value || undefined,
          audience: "מבוגר",
          title: $("storyTitleInput").value,
          text: $("storyBodyInput").value
        })
      });
      $("editStoryId").value = "";
      $("storyTitleInput").value = "";
      $("storyBodyInput").value = "";
      $("cancelEditBtn").hidden = true;
      $("storyFormStatus").textContent = "נשמר בהצלחה לספרייה!";
      await loadOverview();
    } catch (err) {
      $("storyFormStatus").textContent = err.message;
    }
  });

  $("importJsonBtn").addEventListener("click", async () => {
    $("importJsonBtn").disabled = true;
    $("importStatus").textContent = "מייבא סיפורים מתוך stories.json...";
    try {
      const localRes = await fetch("./stories.json");
      const stories = await localRes.json();
      const res = await api("/api/admin/import-stories", {
        method: "POST",
        body: JSON.stringify({ stories })
      });
      $("importStatus").textContent = `הייבוא הושלם! סונכרנו ${res.imported} סיפורים.`;
      await loadOverview();
    } catch (err) {
      $("importStatus").textContent = "שגיאה בייבוא: " + err.message;
    } finally {
      $("importJsonBtn").disabled = false;
    }
  });

  if ($("uploadJsonBtn") && $("uploadJsonInput")) {
    $("uploadJsonBtn").addEventListener("click", () => {
      $("uploadJsonInput").value = "";
      $("uploadJsonInput").click();
    });

    $("uploadJsonInput").addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (!confirm("פעולה זו תמחק את כל סיפורי הספרייה הקיימים ותחליף אותם בסיפורים שבקובץ. להמשיך?")) return;

      $("uploadJsonBtn").disabled = true;
      $("importStatus").textContent = "קורא ומעלה את הקובץ החדש...";
      try {
        const parsed = JSON.parse(await file.text());
        const stories = Array.isArray(parsed) ? parsed : parsed?.library_stories;
        if (!Array.isArray(stories) || !stories.length) throw new Error("הקובץ אינו מכיל מערך סיפורים תקין");

        const res = await api("/api/admin/replace-stories", {
          method: "POST",
          body: JSON.stringify({ stories })
        });
        $("importStatus").textContent = `הספרייה הוחלפה בהצלחה! נטענו ${res.count} סיפורים מהקובץ.`;
        await loadOverview();
      } catch (err) {
        $("importStatus").textContent = "שגיאה בהעלאה: " + err.message;
      } finally {
        $("uploadJsonBtn").disabled = false;
      }
    });
  }

  $("downloadStoriesJsonBtn").addEventListener("click", () => {
    const list = (state.data?.stories || []).map((s) => ({
      id: s.id,
      source: "library",
      audience: s.audience || "מבוגר",
      title: s.title,
      paragraphs: s.paragraphs,
      createdAt: s.created_at
    }));
    const blob = new Blob([JSON.stringify(list, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "stories.json";
    a.click();
  });

  $("settingsForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    $("settingsStatus").textContent = "שומר הגדרות...";
    try {
      await api("/api/admin/settings", {
        method: "POST",
        body: JSON.stringify({
          ai_enabled: $("setAiEnabled").checked ? "true" : "false",
          daily_limit: $("setDailyLimit") ? $("setDailyLimit").value.trim() : "150",
          primary_model: $("setPrimaryModel").value.trim(),
          fallback_model: $("setFallbackModel").value.trim(),
          system_rules: $("setSystemRules").value.trim(),
          blocked_words: $("setBlockedWords").value.trim()
        })
      });
      $("settingsStatus").textContent = "ההגדרות נשמרו ונכנסו לתוקף מיד.";
    } catch (err) {
      $("settingsStatus").textContent = err.message;
    }
  });

  $("passwordForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    $("passwordStatus").textContent = "מעדכן סיסמה...";
    try {
      await api("/api/admin/password", {
        method: "POST",
        body: JSON.stringify({
          currentPassword: $("curPassInput").value,
          newPassword: $("newPassInput").value
        })
      });
      $("curPassInput").value = "";
      $("newPassInput").value = "";
      $("passwordStatus").textContent = "הסיסמה עודכנה בהצלחה!";
    } catch (err) {
      $("passwordStatus").textContent = err.message;
    }
  });

  if ($("exportFullDbBtn")) {
    $("exportFullDbBtn").addEventListener("click", async () => {
      $("exportFullDbBtn").disabled = true;
      $("exportFullStatus").textContent = "מכין קובץ ייצוא מלא...";
      try {
        const fullData = await api("/api/admin/export-all");
        const blob = new Blob([JSON.stringify(fullData, null, 2)], { type: "application/json" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = `hasipur-full-db-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        $("exportFullStatus").textContent = `הקובץ ירד בהצלחה (${fullData.library_stories.length} סיפורים, ${fullData.query_logs.length} לוגים).`;
      } catch (err) {
        $("exportFullStatus").textContent = "שגיאה בייצוא: " + err.message;
      } finally {
        $("exportFullDbBtn").disabled = false;
      }
    });
  }

  loadOverview()
    .then(() => {
      $("loginPanel").hidden = true;
      $("adminApp").hidden = false;
      $("logoutBtn").hidden = false;
    })
    .catch(showLogin);
})();
