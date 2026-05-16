# 🛡️ TC Shield - Real-time Terms & Cookie Analyzer

A Chrome Extension that **automatically analyzes** cookie banners and Terms & Conditions on every website you visit — giving you a privacy safety score before you accept anything.

> Built to solve a real problem: nobody reads T&C or cookie policies. TC Shield reads them for you and tells you if it's safe.

---

## 🎯 Features

- 🍪 **Auto-detects cookie banners** across 50+ CSS selectors and GDPR patterns
- 📄 **Detects T&C / Privacy Policy pages** by URL, title, and heading analysis
- 🔢 **Safety Score (0–100)** with color-coded risk indicator
- 🌐 **Bilingual output** — reasons shown in both English and Tamil
- ✅ **OK button** — clicks the original accept button on your behalf
- ❌ **Cancel button** — blocks the banner and navigates back
- 🧠 **Per-day memory** — analyzes each site only once per day, no repeated popups
- ⚡ **SPA support** — works on React, Vue, Angular sites via MutationObserver
- 📊 **Stats tracking** — total scans, cancellations, average score

---

## 🚀 Installation

### Step 1 — Load the Extension (Developer Mode)
1. Open Chrome and go to `chrome://extensions/`
2. Toggle **"Developer mode"** ON (top right)
3. Click **"Load unpacked"**
4. Select the `tc-analyzer-extension` folder
5. Extension is installed! 🎉

### Step 2 — Get a Free Groq API Key
1. Go to [console.groq.com/keys](https://console.groq.com/keys)
2. Sign up or log in with your Google account
3. Click **"Create API Key"** and copy it
4. The key starts with `gsk_`

### Step 3 — Save Your API Key
1. Click the 🛡️ icon in your Chrome toolbar
2. Paste your API key in the field
3. Click **"Save API Key"**
4. Status turns **Active** ✅

---

## ⚙️ How It Works

```
User visits a website
        ↓
content-script.js runs on every page
        ↓
Detects cookie banner OR T&C page
        ↓
Extracts text → sends to background service worker
        ↓
service-worker.js calls Groq LLM API
        ↓
AI analyzes and returns Safety Score + Reasons
        ↓
Overlay appears with:
  • Safety Score (0–100)
  • Risk reasons in English + Tamil
  • OK / Cancel buttons
        ↓
OK  → clicks the original accept button
Cancel → closes overlay / navigates back
```

---

## 📁 Project Structure

```
tc-analyzer-extension/
├── manifest.json              ← Chrome Extension config (Manifest V3)
├── icons/
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
├── background/
│   └── service-worker.js      ← Groq API calls, per-day memory, stats
├── content/
│   └── content-script.js      ← Runs on every page, detects banners
├── popup/
│   ├── popup.html             ← Extension popup UI
│   ├── popup.js               ← Settings, manual scan, stats display
│   └── onboarding.html        ← First-time install welcome screen
└── styles/
    └── overlay.css            ← Injected overlay styles
```

---

## 🔢 Safety Score Guide

| Score | Meaning | Examples |
|-------|---------|---------|
| 85–100 | ✅ Safe | Wikipedia, nonprofits |
| 65–84 | 🟡 Moderate | GitHub, StackOverflow |
| 45–64 | 🟠 Caution | News sites with ads |
| 25–44 | 🔴 Risky | Reddit, Amazon |
| 0–24 | 🚨 Dangerous | TikTok, data brokers |

---

## 🆓 Groq Free Tier Limits

| Model | Requests/day | Speed |
|-------|-------------|-------|
| llama-3.3-70b-versatile | 1,000 | High quality |
| llama-3.1-8b-instant | 14,400 | Ultra fast |

More than enough for everyday browsing.

---

## 🔧 Customization

### Change the AI Model
Edit `MODEL` in `background/service-worker.js`:
```js
const MODEL = "llama-3.3-70b-versatile"; // Best quality (default)
const MODEL = "llama-3.1-8b-instant";    // Faster, higher limits
const MODEL = "gemma2-9b-it";            // Alternative
```

### Add Known Sites
Edit `KNOWN_SITES` in `background/service-worker.js` to hardcode scores for specific domains:
```js
const KNOWN_SITES = {
  "example.com": { score: 45, label: "Moderate tracking" },
};
```

---

## 🌐 Firefox Support

1. Go to `about:debugging`
2. Click **"This Firefox"**
3. Click **"Load Temporary Add-on"**
4. Select `manifest.json`

---

## 🔒 Privacy

- Your browsing data is **never stored or transmitted**
- Only the cookie banner / T&C text is sent to Groq for analysis
- Your API key is stored **locally in your browser only**
- See [Groq's privacy policy](https://groq.com/privacy) for API data handling

---

## 🛠️ Tech Stack

- **JavaScript** — Vanilla JS, no frameworks
- **Chrome Extensions Manifest V3** — Service Workers, Content Scripts
- **Groq LLM API** — llama-3.3-70b-versatile model
- **Chrome Storage API** — sync (API key) + local (stats, memory)
- **MutationObserver** — SPA / dynamic page support
- **Prompt Engineering** — Structured JSON output, scoring rules

---

## 📌 Roadmap

- [ ] Publish to Chrome Web Store
- [ ] Firefox add-on support
- [ ] Crowdsourced score database for popular sites
- [ ] Export privacy report as PDF
- [ ] Dark/light theme toggle

---

## 👨‍💻 Author

**Dhanush Nagaraj**
[github.com/DHANUSHNAGARAJ123](https://github.com/DHANUSHNAGARAJ123)

---

## 📄 License

MIT License — free to use, modify, and distribute.
