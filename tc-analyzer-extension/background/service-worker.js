// ============================================
// TC Shield - Background Service Worker
// Fix 1: JSON parse robust (response_format: json_object)
// Fix 2: Per-day site memory
// ============================================

const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";
const MODEL = "llama-3.3-70b-versatile";

// ---- KNOWN SITE SCORES (override AI for well-known sites) ----
const KNOWN_SITES = {
  "facebook.com": { score: 22, label: "Sells data to advertisers, tracks across web" },
  "www.facebook.com": { score: 22, label: "Sells data to advertisers, tracks across web" },
  "instagram.com": { score: 25, label: "Meta tracking, shares data with Facebook" },
  "www.instagram.com": { score: 25, label: "Shares data with Meta/Facebook advertisers" },
  "twitter.com": { score: 35, label: "Ad targeting, sells data to partners" },
  "x.com": { score: 35, label: "Ad targeting, sells data to partners" },
  "tiktok.com": { score: 18, label: "Extensive tracking, shares with ByteDance" },
  "www.tiktok.com": { score: 18, label: "Extensive tracking, shares with ByteDance" },
  "reddit.com": { score: 42, label: "Ad tracking, some third-party sharing" },
  "www.reddit.com": { score: 42, label: "Ad tracking, some third-party sharing" },
  "stackoverflow.com": { score: 68, label: "Standard analytics, no data selling" },
  "wikipedia.org": { score: 92, label: "Minimal data, no ads, no tracking" },
  "www.wikipedia.org": { score: 92, label: "Minimal data, no ads, no tracking" },
  "google.com": { score: 30, label: "Extensive tracking, ad profiling" },
  "youtube.com": { score: 28, label: "Google ad tracking, watch history profiling" },
  "amazon.com": { score: 38, label: "Purchase tracking, third-party seller data" },
  "booking.com": { score: 33, label: "Heavy tracking, shares with hotel partners" },
  "github.com": { score: 72, label: "Basic analytics, no data selling" },
};

// ---- MESSAGE HANDLER ----
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.action === "ANALYZE_TEXT") {
    handleAnalysis(msg.payload)
      .then((data) => sendResponse({ success: true, data }))
      .catch((err) => sendResponse({ success: false, error: err.message }));
    return true;
  }
  if (msg.action === "CHECK_SITE_SEEN") {
    checkSiteSeen(msg.domain)
      .then((seen) => sendResponse({ seen }))
      .catch(() => sendResponse({ seen: false }));
    return true;
  }
  if (msg.action === "MARK_SITE_SEEN") { markSiteSeen(msg.domain, msg.decision); return false; }
  if (msg.action === "TRACK_CANCEL") { updateStats(msg.score, true); return false; }
  if (msg.action === "TRACK_OK") { updateStats(msg.score, false); return false; }
});

// ---- PER-DAY SITE MEMORY ----
function getTodayKey() {
  const d = new Date();
  return `seen_${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

async function checkSiteSeen(domain) {
  const key = getTodayKey();
  const result = await chrome.storage.local.get(key);
  const todaySeen = result[key] || {};
  return !!todaySeen[domain];
}

async function markSiteSeen(domain, decision) {
  const key = getTodayKey();
  const result = await chrome.storage.local.get(key);
  const todaySeen = result[key] || {};
  todaySeen[domain] = decision;
  await chrome.storage.local.set({ [key]: todaySeen });
  // Cleanup old days
  const allKeys = await chrome.storage.local.get(null);
  const seenKeys = Object.keys(allKeys).filter(k => k.startsWith("seen_")).sort();
  if (seenKeys.length > 7) {
    await chrome.storage.local.remove(seenKeys.slice(0, seenKeys.length - 7));
  }
}

// ---- MAIN ANALYSIS ----
async function handleAnalysis({ text, type, url }) {
  const { groqApiKey } = await chrome.storage.sync.get("groqApiKey");
  if (!groqApiKey) throw new Error("API key not set. Please add Groq API key in extension settings.");

  // Known site fast-path - use preset score + AI for reasons only
  const domain = (() => { try { return new URL(url).hostname; } catch { return url; } })();
  const known = KNOWN_SITES[domain];

  const systemPrompt = known
    ? `You are TC Shield. Return ONLY valid JSON. The safetyScore for ${domain} must be ${known.score} - this is fixed. For Tamil fields write real Tamil words, not transliterated English.`
    : "You are TC Shield, a privacy analyst. Return ONLY a valid JSON object. No markdown, no text outside JSON. For Tamil fields (ta), write simple clear Tamil text - do not transliterate English, write actual meaningful Tamil words only.";

  const response = await fetch(GROQ_API_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${groqApiKey}` },
    body: JSON.stringify({
      model: MODEL,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: buildPrompt(text, type, url) },
      ],
      temperature: 0.1,
      max_tokens: 1000,
      response_format: { type: "json_object" },
    }),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.error?.message || `API error: ${response.status}`);
  }

  const data = await response.json();
  const rawContent = data.choices?.[0]?.message?.content || "";
  if (!rawContent) throw new Error("Empty response from API");
  return parseAnalysisResponse(rawContent);
}

// ---- PROMPT ----
function buildPrompt(text, type, url) {
  const domain = (() => { try { return new URL(url).hostname; } catch { return url; } })();
  const docType = type === "cookie" ? "cookie consent banner" : "terms & conditions or privacy policy";

  // Check known sites - use override score as baseline hint to AI
  const known = KNOWN_SITES[domain];
  const knownHint = known
    ? `NOTE: This is ${domain}. Based on their known practices, expected score is around ${known.score}. Adjust based on actual text.`
    : "";

  return `You must respond with a JSON object analyzing privacy practices.

SITE: ${domain}
DOCUMENT TYPE: ${docType}
${knownHint}

ACTUAL TEXT FROM PAGE:
"""
${text.slice(0, 3000)}
"""

IMPORTANT SCORING RULES - Be strict and realistic:
- Facebook, Instagram, TikTok = 15-30 (they sell data)
- Twitter/X, Reddit, Snapchat = 30-45 (heavy ad tracking)
- Google, YouTube, Amazon = 25-40 (extensive profiling)
- News sites with ads = 40-60 (ad networks)
- Developer tools, GitHub = 65-80 (standard analytics)
- Wikipedia, nonprofit = 85-100 (minimal data)

DEDUCT points for:
- "share with third parties for advertising" → -30
- "legitimate interest" as legal basis → -20
- "hundreds of advertising partners" or IAB TCF → -25
- No easy opt-out option → -20
- Cross-site tracking → -20
- Data sold to advertisers → -35

ADD points for:
- "we do not sell your data" → +25
- Easy one-click opt-out → +15
- Minimal/essential cookies only → +30
- Open source / nonprofit → +20

JSON response:
{
  "safetyScore": <integer 0-100, be accurate NOT generic>,
  "summary": {
    "en": "<2 specific sentences about THIS site's actual data practices>",
    "ta": "<same in Tamil>"
  },
  "reasons": [
    {
      "en": "<specific practice found, max 12 words>",
      "ta": "<same in Tamil>",
      "severity": "<high|medium|low>"
    }
  ]
}

Give 3-5 reasons. DO NOT give a generic score of 70. Analyze carefully.`;
}

// ---- TAMIL TRANSLATION MAP ----
// AI Tamil generate panna fail aaguthu - so we map English keywords to Tamil
const TAMIL_REASONS = [
  { keys: ["sell", "sells", "sold", "selling data"], ta: "உங்கள் தரவை விளம்பரதாரர்களுக்கு விற்கிறார்கள்", sev: "high" },
  { keys: ["third part", "third-part"], ta: "மூன்றாம் தரப்பினரிடம் தரவு பகிர்கிறார்கள்", sev: "high" },
  { keys: ["advertis"], ta: "விளம்பர நோக்கில் தரவு சேகரிக்கிறார்கள்", sev: "high" },
  { keys: ["track", "tracking"], ta: "பயனரின் நடவடிக்கைகளை கண்காணிக்கிறார்கள்", sev: "high" },
  { keys: ["cross-site", "cross site"], ta: "வெவ்வேறு தளங்களில் உங்களை கண்காணிக்கிறார்கள்", sev: "high" },
  { keys: ["legitimate interest"], ta: "'நியாயமான நலன்' என்ற சாக்கில் தரவு எடுக்கிறார்கள்", sev: "high" },
  { keys: ["no opt-out", "cannot opt", "can't opt"], ta: "வெளியேற வழி இல்லை", sev: "high" },
  { keys: ["hundreds of partner", "many partner"], ta: "நூற்றுக்கணக்கான நிறுவனங்களிடம் தரவு செல்கிறது", sev: "high" },
  { keys: ["location", "gps"], ta: "உங்கள் இருப்பிடத்தை அணுகுகிறார்கள்", sev: "high" },
  { keys: ["biometric", "facial"], ta: "உயிரியல் தரவு சேகரிக்கிறார்கள்", sev: "high" },
  { keys: ["share with partner", "share with affiliate"], ta: "கூட்டாளி நிறுவனங்களிடம் தரவு பகிர்கிறார்கள்", sev: "medium" },
  { keys: ["analytics", "google analytics"], ta: "பயன்பாட்டு பகுப்பாய்வுக்கு தரவு சேகரிக்கிறார்கள்", sev: "medium" },
  { keys: ["cookie", "cookies"], ta: "குக்கீகள் மூலம் தரவு சேகரிக்கிறார்கள்", sev: "medium" },
  { keys: ["retain", "retention", "store for"], ta: "நீண்ட காலம் தரவை சேமித்து வைக்கிறார்கள்", sev: "medium" },
  { keys: ["email market", "marketing email"], ta: "மின்னஞ்சல் விளம்பரங்கள் அனுப்புகிறார்கள்", sev: "medium" },
  { keys: ["profile", "profiling"], ta: "உங்கள் பயன்பாட்டு சுயவிவரம் உருவாக்கிறார்கள்", sev: "medium" },
  { keys: ["opt-out available", "you can opt", "right to opt"], ta: "விளம்பர குக்கீகளை நிராகரிக்கலாம்", sev: "low" },
  { keys: ["necessary only", "essential only", "strictly necessary"], ta: "அவசியமான குக்கீகள் மட்டுமே பயன்படுத்துகிறார்கள்", sev: "low" },
  { keys: ["do not sell", "don't sell", "we never sell"], ta: "தரவை விற்பதில்லை என்று உறுதியளிக்கிறார்கள்", sev: "low" },
  { keys: ["nonprofit", "non-profit", "open source"], ta: "இலாப நோக்கற்ற தளம் - குறைந்த தரவு சேகரிப்பு", sev: "low" },
  { keys: ["customization", "preference"], ta: "குக்கீ விருப்பங்களை தனிப்பயனாக்கலாம்", sev: "low" },
  { keys: ["disclose"], ta: "தரவு வெளியீட்டை வெளிப்படையாக தெரிவிக்கிறார்கள்", sev: "medium" },
];

function getTamilForReason(enText) {
  const lower = enText.toLowerCase();
  for (const item of TAMIL_REASONS) {
    if (item.keys.some(k => lower.includes(k))) {
      return item.ta;
    }
  }
  // Generic fallbacks
  if (lower.includes("high risk") || lower.includes("danger")) return "அதிக தனியுரிமை ஆபத்து உள்ளது";
  if (lower.includes("safe") || lower.includes("good") || lower.includes("minimal")) return "தனியுரிமை பாதுகாப்பானது";
  return "தனியுரிமை கவலை உள்ளது - கவனமாக படியுங்கள்";
}

function getTamilSummary(enText, score) {
  if (!enText) {
    if (score >= 80) return "இந்த தளம் குறைந்த அளவே தரவு சேகரிக்கிறது. பயன்படுத்துவது பாதுகாப்பானது.";
    if (score >= 60) return "இந்த தளம் சாதாரண தரவு சேகரிப்பு பயன்படுத்துகிறது. கவலைப்படாமல் தொடரலாம்.";
    if (score >= 40) return "இந்த தளம் விளம்பர நோக்கில் தரவு சேகரிக்கிறது. கவனமாக இருங்கள்.";
    return "இந்த தளம் அதிக அளவு தரவு சேகரித்து மூன்றாம் தரப்பினரிடம் பகிர்கிறது. மிகவும் கவனமாக இருங்கள்.";
  }
  
  const lower = enText.toLowerCase();
  // Build Tamil from English meaning
  let parts = [];
  if (lower.includes("sell") || lower.includes("advertis")) parts.push("விளம்பரதாரர்களுக்கு உங்கள் தரவை விற்கிறார்கள்");
  if (lower.includes("track")) parts.push("உங்கள் நடவடிக்கைகளை கண்காணிக்கிறார்கள்");
  if (lower.includes("third part")) parts.push("மூன்றாம் தரப்பினரிடம் தரவை பகிர்கிறார்கள்");
  if (lower.includes("analytics")) parts.push("பகுப்பாய்வுக்கு தரவு சேகரிக்கிறார்கள்");
  if (lower.includes("necessary") || lower.includes("essential")) parts.push("அவசியமான குக்கீகள் மட்டுமே பயன்படுத்துகிறார்கள்");
  if (lower.includes("do not sell") || lower.includes("don't sell")) parts.push("தரவை விற்பதில்லை");

  if (parts.length === 0) {
    return getTamilSummary(null, score);
  }
  return parts.join(". ") + ".";
}

// ---- PARSER ----
function parseAnalysisResponse(raw) {
  let cleaned = raw.trim()
    .replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/\s*```$/i, "").trim();

  let parsed = null;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (!match) throw new Error(`No JSON found. Got: "${cleaned.slice(0, 150)}"`);
    try { parsed = JSON.parse(match[0]); }
    catch (e) { throw new Error(`JSON parse failed: ${e.message}`); }
  }

  let score = Number(parsed.safetyScore);
  if (isNaN(score) || score < 0 || score > 100) {
    const m = String(parsed.safetyScore || "").match(/(\d+)/);
    score = m ? Math.min(100, Math.max(0, parseInt(m[1]))) : 50;
  }
  score = Math.round(score);

  // Build reasons with proper Tamil (not AI-generated garbage)
  const rawReasons = Array.isArray(parsed.reasons) && parsed.reasons.length > 0
    ? parsed.reasons.slice(0, 5)
    : [{ en: "Standard data collection practices", severity: "medium" }];

  const reasons = rawReasons.map((r) => {
    const en = String(r.en || "Privacy concern found");
    const ta = getTamilForReason(en); // Use our mapping, not AI Tamil
    const severity = ["high", "medium", "low"].includes(r.severity) ? r.severity : "medium";
    return { en, ta, severity };
  });

  // Summary Tamil - use our generator, not AI Tamil
  const enSummary = parsed.summary?.en || "";
  const taSummary = getTamilSummary(enSummary, score);

  return {
    safetyScore: score,
    summary: {
      en: enSummary || (score >= 70 ? "This site uses standard data practices." : "This site collects and shares user data with third parties."),
      ta: taSummary,
    },
    reasons,
  };
}

// ---- STATS ----
async function updateStats(score, cancelled = false) {
  const { stats } = await chrome.storage.local.get("stats");
  const s = stats || { totalScans: 0, blocked: 0, scores: [] };
  s.totalScans += 1;
  if (cancelled) s.blocked += 1;
  s.scores = [...(s.scores || []).slice(-49), score];
  await chrome.storage.local.set({ stats: s });
}

// ---- INSTALL ----
chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === "install") chrome.tabs.create({ url: "popup/onboarding.html" });
});