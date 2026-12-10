const DB_NAME = "hasipur_db";
const DB_VERSION = 1;
const STORE = "stories";
const MAX_SAVED = 50;

function openStoryDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

function normalizeStory(raw) {
  if (!raw || typeof raw !== "object") return null;
  const id = String(raw.id || "").trim();
  const title = String(raw.title || "").trim();
  const paragraphs = Array.isArray(raw.paragraphs)
    ? raw.paragraphs.map((p) => String(p).trim()).filter(Boolean)
    : [];
  if (!id || !title || !paragraphs.length) return null;

  return {
    id,
    source: raw.source === "custom" ? "custom" : "library",
    audience: ["ילד", "נוער", "מבוגר"].includes(raw.audience) ? raw.audience : "מבוגר",
    title,
    paragraphs,
    createdAt: Number(raw.createdAt) || Date.now(),
    savedAt: Number(raw.savedAt) || Date.now(),
    favorite: Boolean(raw.favorite)
  };
}

window.StoryDB = {
  async getAll() {
    const db = await openStoryDb();
    return new Promise((resolve, reject) => {
      const req = db.transaction(STORE, "readonly").objectStore(STORE).getAll();
      req.onsuccess = () => {
        const list = (req.result || []).sort(
          (a, b) => Number(b.favorite) - Number(a.favorite) || (b.savedAt || 0) - (a.savedAt || 0)
        );
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  },

  async save(story, overrides = {}) {
    const db = await openStoryDb();
    const existing = await new Promise((resolve) => {
      const req = db.transaction(STORE, "readonly").objectStore(STORE).get(story.id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });

    const record = normalizeStory({
      ...existing,
      ...story,
      ...overrides,
      savedAt: Date.now(),
      favorite: overrides.favorite ?? existing?.favorite ?? story.favorite ?? false
    });
    if (!record) return null;

    const writeTx = db.transaction(STORE, "readwrite");
    writeTx.objectStore(STORE).put(record);
    await txDone(writeTx);

    await this.prune();
    return record;
  },

  async prune() {
    const all = await this.getAll();
    const nonFav = all
      .filter((s) => !s.favorite)
      .sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
    const favCount = all.length - nonFav.length;
    const allowedNonFav = Math.max(0, MAX_SAVED - favCount);
    const toDelete = nonFav.slice(allowedNonFav);
    if (!toDelete.length) return;

    const db = await openStoryDb();
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    for (const item of toDelete) store.delete(item.id);
    await txDone(tx);
  }
};
