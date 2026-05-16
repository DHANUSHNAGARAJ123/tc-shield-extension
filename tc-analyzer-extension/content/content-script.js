// ============================================
// TC Shield - Content Script
// Every page load la run aagum, cookie banners detect pannும்
// ============================================

(function () {
  "use strict";

  // Already injected check
  if (window.__tcShieldInjected) return;
  window.__tcShieldInjected = true;

  // ---- CONFIGURATION ----
  const CONFIG = {
    scanDelay: 1500, // Page load aana appuram wait (ms)
    rescanInterval: 3000, // Dynamic pages ku re-scan
    maxTextLength: 4000, // API ku max chars
  };

  // ---- COOKIE BANNER SELECTORS ----
  // Most common cookie banner patterns
  const COOKIE_SELECTORS = [
    // IDs
    "#cookie-banner", "#cookie-consent", "#cookieBanner", "#cookieConsent",
    "#cookie-notice", "#cookieNotice", "#gdpr-banner", "#gdprBanner",
    "#cookie-popup", "#cookiePopup", "#cookie-bar", "#cookieBar",
    "#consent-banner", "#consentBanner", "#privacy-banner",
    "#onetrust-banner-sdk", "#CybotCookiebotDialog",
    "#cookie-law-info-bar", "#cookiescript_injected",
    "#cookie_notice", "#cookies-eu-banner",

    // Classes
    ".cookie-banner", ".cookie-consent", ".cookie-notice", ".cookie-popup",
    ".cookie-bar", ".gdpr-banner", ".gdpr-popup", ".consent-banner",
    ".cookie-policy", ".cookies-banner", ".cookie-overlay",
    ".cc-window", ".cc-banner", ".cc-popup",
    ".cookiebanner", ".cookie_banner", ".cookie-message",
    ".cookie-alert", ".cookie-notification",

    // Aria / data attributes
    "[data-cookie-consent]", "[data-gdpr]",
    "[aria-label*='cookie']", "[aria-label*='Cookie']",
    "[aria-label*='consent']", "[aria-label*='Consent']",

    // Common third-party widgets
    ".qc-cmp2-container", ".sp_choice_type_11",
    "#usercentrics-root", ".didomi-popup-container",
    "#truste-consent-track", ".evidon-banner",
  ];

  // ---- T&C PAGE DETECTION ----
  const TC_URL_PATTERNS = [
    /terms/i, /conditions/i, /privacy/i, /policy/i,
    /cookies/i, /legal/i, /eula/i, /agreement/i, /disclaimer/i,
  ];

  const TC_TITLE_PATTERNS = [
    /terms.*condition/i, /privacy.*policy/i, /cookie.*policy/i,
    /user.*agreement/i, /terms.*service/i, /terms.*use/i,
    /legal.*notice/i, /data.*protection/i,
  ];

  // ---- ACCEPT BUTTON SELECTORS ----
  const ACCEPT_SELECTORS = [
    // Text based
    "button", "a", "[role='button']", "input[type='button']",
  ];

  const ACCEPT_TEXT_PATTERNS = [
    /^accept all$/i, /^accept all cookies$/i, /^i accept$/i,
    /^agree$/i, /^agree all$/i, /^allow all$/i, /^allow cookies$/i,
    /^ok$/i, /^got it$/i, /^i understand$/i, /^continue$/i,
    /^accept$/i, /^confirm$/i, /^yes$/i, /^enable all$/i,
  ];

  // ---- STATE ----
  let overlayShown = false;
  let currentBanner = null;
  let currentAcceptBtn = null;
  let scanTimer = null;
  let lastScore = 50;
  let userDecided = false; // OK/Cancel pannina rescan block pannanum

  // ---- MAIN SCAN FUNCTION ----
  function scanPage() {
    if (overlayShown) return;
    if (userDecided) return;

    const domain = window.location.hostname;

    // Per-day check: already decided today? Skip
    chrome.runtime.sendMessage({ action: "CHECK_SITE_SEEN", domain }, (response) => {
      if (response && response.seen) {
        console.log("[TC Shield] Already decided for", domain, "today - skipping");
        return;
      }
      doScan(domain);
    });
  }

  function doScan(domain) {
    if (overlayShown) return;
    if (userDecided) return;

    // 1. Check for cookie banner
    const banner = findCookieBanner();
    if (banner) {
      console.log("[TC Shield] Cookie banner found:", banner);
      currentBanner = banner;
      currentAcceptBtn = findAcceptButton(banner);
      const text = extractText(banner);
      triggerAnalysis(text, "cookie", domain);
      return;
    }

    // 2. Check if this is a T&C / Privacy page
    if (isTCPage()) {
      const text = extractPageText();
      triggerAnalysis(text, "terms", domain);
      return;
    }
  }

  function findCookieBanner() {
    for (const selector of COOKIE_SELECTORS) {
      try {
        const el = document.querySelector(selector);
        if (el && isVisible(el)) return el;
      } catch (e) {}
    }

    // Fallback: scan all fixed/sticky elements
    const allEls = document.querySelectorAll(
      "div, section, aside, footer, header"
    );
    for (const el of allEls) {
      const style = window.getComputedStyle(el);
      const pos = style.position;
      if (
        (pos === "fixed" || pos === "sticky") &&
        isVisible(el) &&
        isCookieRelated(el)
      ) {
        return el;
      }
    }
    return null;
  }

  function isCookieRelated(el) {
    const text = (el.innerText || "").toLowerCase();
    const cookieKeywords = [
      "cookie", "cookies", "consent", "gdpr", "privacy",
      "tracking", "accept", "we use", "our site uses",
    ];
    const matchCount = cookieKeywords.filter((k) => text.includes(k)).length;
    return matchCount >= 2 && text.length < 3000;
  }

  function findAcceptButton(container) {
    const candidates = container.querySelectorAll(
      ACCEPT_SELECTORS.join(",")
    );
    for (const btn of candidates) {
      const text = (btn.innerText || btn.value || "").trim();
      if (ACCEPT_TEXT_PATTERNS.some((p) => p.test(text))) {
        return btn;
      }
    }
    // Fallback - first button in banner
    return container.querySelector("button");
  }

  function isTCPage() {
    const url = window.location.href;
    const title = document.title;

    if (TC_URL_PATTERNS.some((p) => p.test(url))) return true;
    if (TC_TITLE_PATTERNS.some((p) => p.test(title))) return true;

    // Check H1/H2 headings
    const headings = document.querySelectorAll("h1, h2");
    for (const h of headings) {
      const text = h.innerText || "";
      if (TC_TITLE_PATTERNS.some((p) => p.test(text))) return true;
    }
    return false;
  }

  function extractText(el) {
    return (el.innerText || el.textContent || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, CONFIG.maxTextLength);
  }

  function extractPageText() {
    // Get main content, skip nav/footer
    const skip = ["nav", "header", "footer", "script", "style", "noscript"];
    const main =
      document.querySelector("main, article, .content, #content, #main") ||
      document.body;

    let text = "";
    const walker = document.createTreeWalker(
      main,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode(node) {
          const tag = node.parentElement?.tagName?.toLowerCase();
          if (skip.includes(tag)) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        },
      }
    );

    while (walker.nextNode()) {
      text += walker.currentNode.textContent + " ";
      if (text.length > CONFIG.maxTextLength) break;
    }

    return text.replace(/\s+/g, " ").trim().slice(0, CONFIG.maxTextLength);
  }

  function isVisible(el) {
    const rect = el.getBoundingClientRect();
    const style = window.getComputedStyle(el);
    return (
      rect.width > 0 &&
      rect.height > 0 &&
      style.display !== "none" &&
      style.visibility !== "hidden" &&
      style.opacity !== "0"
    );
  }

  // ---- TRIGGER ANALYSIS ----
  let currentDomain = "";

  function triggerAnalysis(text, type, domain) {
    if (!text || text.length < 50) return;
    overlayShown = true;
    currentDomain = domain || window.location.hostname;

    showLoadingOverlay(type);

    chrome.runtime.sendMessage(
      {
        action: "ANALYZE_TEXT",
        payload: { text, type, url: window.location.href },
      },
      (response) => {
        if (chrome.runtime.lastError) {
          console.error("[TC Shield]", chrome.runtime.lastError);
          showErrorOverlay();
          return;
        }
        if (response && response.success) {
          showResultOverlay(response.data, type);
        } else {
          showErrorOverlay(response?.error);
        }
      }
    );
  }

  // ---- OVERLAY UI ----
  function showLoadingOverlay(type) {
    removeOverlay();
    const overlay = createOverlayBase();
    overlay.innerHTML = `
      <div class="tcs-card tcs-loading">
        <div class="tcs-logo">
          <span class="tcs-shield-icon">🛡️</span>
          <span class="tcs-brand">TC Shield</span>
        </div>
        <div class="tcs-loading-content">
          <div class="tcs-spinner"></div>
          <p class="tcs-loading-text">
            ${type === "cookie" ? "🍪 Cookie banner analyze பண்றேன்..." : "📄 Terms & Conditions படிக்கிறேன்..."}
          </p>
          <p class="tcs-loading-sub">Safety score கணக்கிடுகிறேன்</p>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
  }

  function showResultOverlay(data, type) {
    removeOverlay();
    lastScore = data.safetyScore;
    const overlay = createOverlayBase();

    const score = data.safetyScore; // 0-100
    const scoreColor = getScoreColor(score);
    const scoreLabel = getScoreLabel(score);
    const scoreEmoji = getScoreEmoji(score);

    const reasonsHTML = data.reasons
      .map(
        (r) => `
        <div class="tcs-reason-item tcs-${r.severity}">
          <span class="tcs-reason-icon">${getSeverityIcon(r.severity)}</span>
          <div class="tcs-reason-text">
            <span class="tcs-reason-en">${r.en}</span>
            <span class="tcs-reason-ta">${r.ta}</span>
          </div>
        </div>
      `
      )
      .join("");

    overlay.innerHTML = `
      <div class="tcs-card">
        <div class="tcs-header">
          <div class="tcs-logo">
            <span class="tcs-shield-icon">🛡️</span>
            <span class="tcs-brand">TC Shield</span>
          </div>
          <button class="tcs-close-btn" id="tcs-close">✕</button>
        </div>

        <div class="tcs-score-section">
          <div class="tcs-score-ring" style="--score-color: ${scoreColor}; --score: ${score}">
            <div class="tcs-score-inner">
              <span class="tcs-score-num">${score}</span>
              <span class="tcs-score-slash">/100</span>
            </div>
          </div>
          <div class="tcs-score-info">
            <div class="tcs-score-label" style="color: ${scoreColor}">
              ${scoreEmoji} ${scoreLabel.en}
            </div>
            <div class="tcs-score-label-ta">${scoreLabel.ta}</div>
            <div class="tcs-type-badge">
              ${type === "cookie" ? "🍪 Cookie Consent" : "📄 Terms & Conditions"}
            </div>
          </div>
        </div>

        <div class="tcs-reasons-section">
          <div class="tcs-reasons-title">⚠️ காரணங்கள் / Reasons</div>
          <div class="tcs-reasons-list">
            ${reasonsHTML}
          </div>
        </div>

        <div class="tcs-summary">
          <p class="tcs-summary-en">${data.summary.en}</p>
          <p class="tcs-summary-ta">${data.summary.ta}</p>
        </div>

        <div class="tcs-actions">
          <button class="tcs-btn tcs-btn-cancel" id="tcs-cancel">
            ✕ Cancel / வேண்டாம்
          </button>
          <button class="tcs-btn tcs-btn-ok" id="tcs-ok">
            ✓ OK / சரி, ஏற்கிறேன்
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);

    // Button handlers
    document.getElementById("tcs-ok").addEventListener("click", () => {
      handleAccept();
    });

    document.getElementById("tcs-cancel").addEventListener("click", () => {
      handleCancel();
    });

    document.getElementById("tcs-close").addEventListener("click", () => {
      handleCancel();
    });
  }

  function showErrorOverlay(error) {
    removeOverlay();
    const overlay = createOverlayBase();
    overlay.innerHTML = `
      <div class="tcs-card tcs-error-card">
        <div class="tcs-header">
          <div class="tcs-logo">
            <span class="tcs-shield-icon">🛡️</span>
            <span class="tcs-brand">TC Shield</span>
          </div>
          <button class="tcs-close-btn" id="tcs-close">✕</button>
        </div>
        <div class="tcs-error-content">
          <div class="tcs-error-icon">⚠️</div>
          <p class="tcs-error-en">Could not analyze this page. API key check pannunga.</p>
          <p class="tcs-error-ta">இந்த page analyze பண்ண முடியல. Settings-ல API key சேர்க்கவும்.</p>
          ${error ? `<p class="tcs-error-detail">${error}</p>` : ""}
        </div>
        <div class="tcs-actions">
          <button class="tcs-btn tcs-btn-cancel" id="tcs-cancel">Close</button>
          <button class="tcs-btn tcs-btn-ok" id="tcs-ok">Accept Anyway</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    document.getElementById("tcs-ok").addEventListener("click", handleAccept);
    document.getElementById("tcs-cancel").addEventListener("click", handleCancel);
    document.getElementById("tcs-close").addEventListener("click", handleCancel);
  }

  function createOverlayBase() {
    const overlay = document.createElement("div");
    overlay.id = "tc-shield-overlay";
    overlay.className = "tcs-overlay";
    return overlay;
  }

  function removeOverlay() {
    const existing = document.getElementById("tc-shield-overlay");
    if (existing) existing.remove();
  }

  // ---- ACCEPT / CANCEL HANDLERS ----
  function handleAccept() {
    userDecided = true;
    overlayShown = true;
    removeOverlay();
    chrome.runtime.sendMessage({ action: "TRACK_OK", score: lastScore });
    // Mark site as decided today - won't show again today
    chrome.runtime.sendMessage({ action: "MARK_SITE_SEEN", domain: currentDomain, decision: "ok" });
    if (currentAcceptBtn) {
      setTimeout(() => {
        currentAcceptBtn.click();
        console.log("[TC Shield] Accept button clicked");
        setTimeout(() => {
          currentBanner = null;
          currentAcceptBtn = null;
          overlayShown = false;
          userDecided = false;
        }, 3000);
      }, 100);
    } else {
      setTimeout(() => {
        overlayShown = false;
        userDecided = false;
        currentBanner = null;
      }, 3000);
    }
  }

  function handleCancel() {
    userDecided = true;
    overlayShown = true;
    removeOverlay();
    chrome.runtime.sendMessage({ action: "TRACK_CANCEL", score: lastScore });
    // Mark this site as decided for today - won't show again today
    chrome.runtime.sendMessage({ action: "MARK_SITE_SEEN", domain: currentDomain, decision: "cancel" });
    if (!currentBanner) {
      history.back();
    }
    setTimeout(() => {
      overlayShown = false;
      userDecided = false;
      currentBanner = null;
      currentAcceptBtn = null;
    }, 5000);
  }

  // ---- HELPERS ----
  function getScoreColor(score) {
    if (score >= 70) return "#22c55e";
    if (score >= 40) return "#f59e0b";
    return "#ef4444";
  }

  function getScoreLabel(score) {
    if (score >= 70) return { en: "Safe to Accept", ta: "ஏற்கலாம்" };
    if (score >= 40) return { en: "Moderate Risk", ta: "கொஞ்சம் யோசி" };
    return { en: "High Risk!", ta: "ஆபத்தானது!" };
  }

  function getScoreEmoji(score) {
    if (score >= 70) return "✅";
    if (score >= 40) return "⚠️";
    return "🚨";
  }

  function getSeverityIcon(severity) {
    if (severity === "high") return "🔴";
    if (severity === "medium") return "🟡";
    return "🟢";
  }

  // ---- DYNAMIC PAGE SUPPORT (SPAs) ----
  let lastUrl = location.href;
  new MutationObserver(() => {
    // User already decided - rescan pannama iru
    if (userDecided) return;

    const url = location.href;
    if (url !== lastUrl) {
      lastUrl = url;
      overlayShown = false;
      currentBanner = null;
      currentAcceptBtn = null;
      clearTimeout(scanTimer);
      scanTimer = setTimeout(scanPage, CONFIG.scanDelay);
    } else {
      // New cookie banner appeared check - only if overlay not shown
      if (!overlayShown) {
        clearTimeout(scanTimer);
        scanTimer = setTimeout(scanPage, 800);
      }
    }
  }).observe(document, { subtree: true, childList: true });

  // ---- INITIAL SCAN ----
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      setTimeout(scanPage, CONFIG.scanDelay);
    });
  } else {
    setTimeout(scanPage, CONFIG.scanDelay);
  }

  // Listen for messages from popup
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.action === "MANUAL_SCAN") {
      overlayShown = false;
      scanPage();
    }
  });
})();