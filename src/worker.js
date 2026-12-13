<!doctype html>
<html lang="he" dir="rtl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="theme-color" content="#0b0e14" />
  <title>הסיפור שלי</title>
  <link rel="manifest" href="./manifest.webmanifest" />
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <main class="wrap">
    <header class="top">
      <h1>הסיפור שלי</h1>
      <p class="sub">סיפור אחד שקט ללילה · 5 דקות</p>
    </header>

    <section class="panel" aria-label="בחירת קהל">
      <div class="chips" id="audienceChips">
        <button type="button" class="chip active" data-audience="מבוגר">מבוגר</button>
        <button type="button" class="chip" data-audience="נוער">נוער</button>
        <button type="button" class="chip" data-audience="ילד">ילד</button>
      </div>
      <div class="story-list" id="storyList"></div>
    </section>

    <section class="panel" aria-label="סיפור חדש">
      <form id="instructionsForm">
        <label class="rate-row" for="instructionsInput">
          <span>רעיון לסיפור חדש</span>
          <textarea id="instructionsInput" rows="3" maxlength="1500" placeholder="למשל: רכבת לילה שקטה בגשם, בלי מתח"></textarea>
        </label>
        <div class="controls">
          <button type="submit" class="btn primary" id="generateBtn">צור סיפור</button>
        </div>
      </form>
    </section>

    <section class="panel player" id="player" hidden>
      <div class="player-head">
        <h2 id="storyTitle"></h2>
        <div class="head-actions">
          <button type="button" class="btn small" id="saveBtn" aria-pressed="false">שמור</button>
          <button type="button" class="btn small" id="favBtn" aria-pressed="false">מועדף</button>
          <span class="progress" id="progressText"></span>
        </div>
      </div>

      <p class="current-line" id="currentParagraph"></p>

      <div class="nav-row">
        <button type="button" class="btn" id="prevBtn">הקודם</button>
        <button type="button" class="btn" id="nextBtn">הבא</button>
      </div>

      <div class="controls">
        <button type="button" class="btn primary" id="playBtn">השמע</button>
        <button type="button" class="btn" id="pauseBtn" disabled>השהה</button>
        <button type="button" class="btn" id="resumeBtn" hidden>המשך מכאן</button>
        <button type="button" class="btn" id="stopBtn">עצור</button>
      </div>

      <label class="rate-row">
        <span>קצב הקראה: <strong id="rateValue">0.88</strong></span>
        <input type="range" id="rateInput" min="0.75" max="1.05" step="0.01" value="0.88" />
      </label>

      <label class="rate-row">
        <span>קול הקראה</span>
        <select id="voiceSelect" class="select-input"></select>
      </label>

      <p class="status" id="statusText"></p>
    </section>

    <section class="panel" aria-label="שמורים במכשיר">
      <div class="history-head">
        <h2 class="section-title">שמורים במכשיר</h2>
        <button type="button" class="btn small danger" id="clearHistoryBtn" hidden>מחק הכל</button>
      </div>

      <div class="chips" id="historyTabs">
        <button type="button" class="chip active" data-history-tab="favorites">מועדפים</button>
        <button type="button" class="chip" data-history-tab="other">לא מועדפים</button>
      </div>

      <div class="story-list" id="historyList"></div>
      <p class="status" id="historyStatus"></p>
    </section>

    <p class="privacy">הסיפורים נשמרים רק במכשיר שלך. כשמבקשים סיפור חדש, רק הרעיון נשלח כדי לכתוב אותו.</p>
  </main>

  <script src="./db.js"></script>
  <script src="./story-api.js"></script>
  <script src="./speech.js"></script>
  <script src="./app.js"></script>
  <script>
    if ("serviceWorker" in navigator) {
      window.addEventListener("load", () => {
        navigator.serviceWorker.register("./sw.js").catch((err) => {
          console.warn("[hasipur] SW registration failed:", err);
        });
      });
    }
  </script>
</body>
</html>
