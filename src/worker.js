const primaryModel = String(env.GEMINI_MODEL || "gemini-3.8-flash").trim();
const fallbackModel = String(
  env.GEMINI_FALLBACK_MODEL || "gemini-3.6-flash"
).trim();
const modelsToTry =
  fallbackModel && fallbackModel !== primaryModel
    ? [primaryModel, fallbackModel]
    : [primaryModel];

const requestPayload = JSON.stringify({
  system_instruction: {
    parts: [{ text: SYSTEM_RULES }]
  },
  contents: [
    {
      role: "user",
      parts: [{ text: "בקשת הסיפור:\n" + instructions }]
    }
  ]
});

let geminiRes = null;
let model = primaryModel;

for (const candidateModel of modelsToTry) {
  model = candidateModel;
  const endpoint = new URL("https://" + GEMINI_HOST);
  endpoint.pathname =
    "/v1beta/models/" + encodeURIComponent(model) + ":generateContent";

  try {
    geminiRes = await fetchGeminiWithRetry(endpoint.toString(), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": env.GEMINI_API_KEY
      },
      body: requestPayload
    });
  } catch (err) {
    return fail("upstream_unreachable", 502, {
      model,
      detail: String(err?.message ?? err)
    });
  }

  if (geminiRes.ok) break;
  if (geminiRes.status !== 503 && geminiRes.status !== 429) break;
}
