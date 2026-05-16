// ============================================
// TC Shield - Popup JS
// Settings save, stats show, manual scan
// ============================================

// ---- DOM REFS ----
const apiKeyInput = document.getElementById("apiKeyInput");
const saveBtn = document.getElementById("saveBtn");
const scanBtn = document.getElementById("scanBtn");
const toggleVisibility = document.getElementById("toggleVisibility");
const statusDot = document.getElementById("statusDot");
const statusTitle = document.getElementById("statusTitle");
const statusSub = document.getElementById("statusSub");
const toast = document.getElementById("toast");

// ---- INIT ----
document.addEventListener("DOMContentLoaded", async () => {
  await loadSettings();
  await loadStats();
});

// ---- LOAD SETTINGS ----
async function loadSettings() {
  const { groqApiKey } = await chrome.storage.sync.get("groqApiKey");

  if (groqApiKey) {
    apiKeyInput.value = groqApiKey;
    setStatus(true);
  } else {
    setStatus(false);
  }
}

// ---- LOAD STATS ----
async function loadStats() {
  const { stats } = await chrome.storage.local.get("stats");
  const s = stats || { totalScans: 0, blocked: 0, scores: [] };

  document.getElementById("totalScans").textContent = s.totalScans;
  document.getElementById("blocked").textContent = s.blocked;

  if (s.scores && s.scores.length > 0) {
    const avg = Math.round(s.scores.reduce((a, b) => a + b, 0) / s.scores.length);
    document.getElementById("avgScore").textContent = avg;
  }
}

// ---- SET STATUS ----
function setStatus(active) {
  if (active) {
    statusDot.classList.remove("inactive");
    statusTitle.textContent = "Active - Ready to scan";
    statusSub.textContent = "All websites la protect பண்றேன்";
  } else {
    statusDot.classList.add("inactive");
    statusTitle.textContent = "API Key இல்ல";
    statusSub.textContent = "Groq API key enter பண்ணுங்க";
  }
}

// ---- SAVE API KEY ----
saveBtn.addEventListener("click", async () => {
  const key = apiKeyInput.value.trim();

  if (!key) {
    showToast("API key enter பண்ணுங்க!", "error");
    return;
  }

  if (!key.startsWith("gsk_")) {
    showToast("Valid Groq key இல்ல (gsk_ से start ஆகணும்)", "error");
    return;
  }

  await chrome.storage.sync.set({ groqApiKey: key });
  setStatus(true);
  showToast("✅ API Key saved!");
});

// ---- TOGGLE PASSWORD VISIBILITY ----
let visible = false;
toggleVisibility.addEventListener("click", () => {
  visible = !visible;
  apiKeyInput.type = visible ? "text" : "password";
  toggleVisibility.textContent = visible ? "🙈" : "👁️";
});

// ---- MANUAL SCAN ----
scanBtn.addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  if (!tab) return;

  // Check API key first
  const { groqApiKey } = await chrome.storage.sync.get("groqApiKey");
  if (!groqApiKey) {
    showToast("API key முதல்ல save பண்ணுங்க!", "error");
    return;
  }

  scanBtn.textContent = "⏳ Scanning...";
  scanBtn.disabled = true;

  try {
    await chrome.tabs.sendMessage(tab.id, { action: "MANUAL_SCAN" });
    showToast("🔍 Scan started!");
    window.close(); // Close popup, overlay will show on page
  } catch (e) {
    showToast("Page reload பண்ணி try பண்ணுங்க", "error");
  } finally {
    scanBtn.textContent = "🔍 இந்த page scan பண்ணு / Scan This Page";
    scanBtn.disabled = false;
  }
});

// ---- TOAST ----
function showToast(msg, type = "success") {
  toast.textContent = msg;
  toast.className = "toast show" + (type === "error" ? " error" : "");
  setTimeout(() => {
    toast.className = "toast";
  }, 2500);
}
