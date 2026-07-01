// API Configuration defaults (API key is stored in chrome.storage.sync or optional local secrets file)
const CONFIG = {
  MODEL: "gemini-2.5-flash",
  BASE_URL: "https://generativelanguage.googleapis.com/v1beta/models",
  MAX_TOKENS: 800,
  TEMPERATURE: 0.3,
  DEPTH: "intermediate",
  EXPLANATION_MODE: "summary",
  INCLUDE_COMPLEXITY: true,
  INCLUDE_SMELLS: true,
  AUTO_DETECT_LANGUAGE: true,
  ANALYSIS_FOCUS: "general"
};

function getLocalSecretApiKey() {
  if (typeof self !== "undefined" && self.__LOCAL_SECRETS__?.apiKey) {
    return String(self.__LOCAL_SECRETS__.apiKey).trim();
  }
  return "";
}

async function loadConfig() {
  return new Promise((resolve) => {
    chrome.storage.sync.get([
      "apiKey",
      "provider",
      "model",
      "depth",
      "explanationMode",
      "includeComplexity",
      "includeSmells",
      "autoDetectLanguage",
      "analysisFocus"
    ], (stored) => {
      const localApiKey = getLocalSecretApiKey();
      resolve({
        apiKey: (stored.apiKey || localApiKey || "").trim(),
        provider: stored.provider || "gemini",
        model: stored.model || CONFIG.MODEL,
        maxTokens: CONFIG.MAX_TOKENS,
        temperature: CONFIG.TEMPERATURE,
        depth: stored.depth || CONFIG.DEPTH,
        explanationMode: stored.explanationMode || CONFIG.EXPLANATION_MODE,
        includeComplexity: stored.includeComplexity !== undefined ? stored.includeComplexity : CONFIG.INCLUDE_COMPLEXITY,
        includeSmells: stored.includeSmells !== undefined ? stored.includeSmells : CONFIG.INCLUDE_SMELLS,
        autoDetectLanguage: stored.autoDetectLanguage !== undefined ? stored.autoDetectLanguage : CONFIG.AUTO_DETECT_LANGUAGE,
        analysisFocus: stored.analysisFocus || CONFIG.ANALYSIS_FOCUS
      });
    });
  });
}
