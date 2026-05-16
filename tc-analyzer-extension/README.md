# 🛡️ TC Shield - Terms & Cookie Analyzer

Every website la cookie banners and Terms & Conditions **automatically analyze** பண்ணி safety score காட்டும் Browser Extension.

---

## 🚀 Install பண்ற Steps

### Step 1 - Extension Load பண்ணு (Developer Mode)
1. Chrome open பண்ணி address bar-ல `chrome://extensions/` போ
2. Top right corner-ல **"Developer mode"** toggle ON பண்ணு
3. **"Load unpacked"** button click பண்ணு
4. இந்த `tc-analyzer-extension` folder select பண்ணு
5. Extension install ஆகிடும்! 🎉

### Step 2 - Free Groq API Key எடு
1. [console.groq.com/keys](https://console.groq.com/keys) போ
2. Sign up / Login பண்ணு (Google account போதும்)
3. **"Create API Key"** click பண்ணி copy பண்ணு
4. Key `gsk_` என்று start ஆகும்

### Step 3 - API Key Save பண்ணு
1. Browser toolbar-ல 🛡️ icon click பண்ணு
2. API key field-ல paste பண்ணு
3. **"Save API Key"** click பண்ணு
4. Status "Active" ஆகும் ✅

---

## 📁 File Structure

```
tc-analyzer-extension/
├── manifest.json              ← Extension config
├── icons/
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
├── background/
│   └── service-worker.js      ← Groq API calls handle பண்ணும்
├── content/
│   └── content-script.js      ← Every page la run ஆகும், banners detect பண்ணும்
├── popup/
│   ├── popup.html             ← Extension popup UI
│   ├── popup.js               ← Popup logic
│   └── onboarding.html        ← First install welcome page
└── styles/
    └── overlay.css            ← Page la inject ஆகும் styles
```

---

## ⚙️ How It Works

```
1. User website visit பண்றார்
       ↓
2. content-script.js run ஆகும்
       ↓
3. Cookie banner OR T&C page detect பண்ணும்
       ↓
4. Page text extract பண்ணி background-ku send பண்ணும்
       ↓
5. service-worker.js → Groq API call பண்ணும்
       ↓
6. AI analyze பண்ணி Safety Score + Reasons return பண்ணும்
       ↓
7. Overlay show ஆகும்:
   - Safety Score (0-100)
   - Reasons (Tamil + English)
   - OK / Cancel buttons
       ↓
8. OK → Original accept button click ஆகும்
   Cancel → Overlay close, T&C page-ல back navigation
```

---

## 🆓 Groq Free Limits

| Model | Requests/day | Speed |
|-------|-------------|-------|
| llama3-8b-8192 | 14,400 | ~100 tokens/sec |

Normal browsing-ku இது more than enough!

---

## 🔧 Customize பண்ண

### Different Model Use பண்ண
`background/service-worker.js` la `MODEL` variable change பண்ணு:
```js
const MODEL = "llama3-8b-8192";      // Fast, free (default)
const MODEL = "gemma2-9b-it";        // Better quality
const MODEL = "llama3-70b-8192";     // Best quality (slower)
```

### Score Threshold Change பண்ண
`content/content-script.js` la score colors adjust பண்ணலாம்.

---

## 🌐 Firefox-லயும் Use பண்ணலாம்

Firefox → `about:debugging` → "This Firefox" → "Load Temporary Add-on" → manifest.json select பண்ணு

---

## 📊 Privacy

- உன் browsing data எங்கயும் store ஆகாது
- Cookie/T&C text மட்டும் Groq API-ku போகும் (analyze பண்ண)
- API key உன் browser-ல மட்டும் save ஆகும்
- Groq's privacy policy: [groq.com/privacy](https://groq.com/privacy)
