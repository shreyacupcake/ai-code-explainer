// Settings popup logic
const providerSelect = document.getElementById("provider");
const apiKeyInput = document.getElementById("api-key");
const toggleKeyBtn = document.getElementById("toggle-key");
const modelSelect = document.getElementById("model");
const depthSelect = document.getElementById("depth");
const explanationModeSelect = document.getElementById("explanation-mode");
const includeComplexityCheckbox = document.getElementById("include-complexity");
const includeSmellsCheckbox = document.getElementById("include-smells");
const autoDetectLanguageCheckbox = document.getElementById("auto-detect-language");
const analysisFocusSelect = document.getElementById("analysis-focus");
const settingsForm = document.getElementById("settings-form");
const saveBtn = document.getElementById("save-btn");
const statusEl = document.getElementById("status");
const badgeLabel = document.getElementById("badge-label");
const diffBeforeInput = document.getElementById("diff-before");
const diffAfterInput = document.getElementById("diff-after");
const explainDiffBtn = document.getElementById("explain-diff-btn");
const errorTextInput = document.getElementById("error-text");
const explainErrorBtn = document.getElementById("explain-error-btn");

const MODEL_GROUPS = {
  gemini: document.getElementById("gemini-models"),
  openai: document.getElementById("openai-models"),
  anthropic: document.getElementById("anthropic-models")
};

const DEFAULT_MODELS = {
  gemini: "gemini-2.5-flash",
  openai: "gpt-4o-mini",
  anthropic: "claude-3-5-haiku-20241022"
};

const PROVIDER_LABELS = {
  gemini: "Google Gemini",
  openai: "OpenAI",
  anthropic: "Anthropic Claude"
};

// Show/hide API key
toggleKeyBtn.addEventListener("click", () => {
  const isHidden = apiKeyInput.type === "password";
  apiKeyInput.type = isHidden ? "text" : "password";
  toggleKeyBtn.textContent = isHidden ? "🔒" : "👁";
});

// Show/hide model groups based on provider
providerSelect.addEventListener("change", () => {
  updateModelVisibility();
});

function updateModelVisibility(keepModel) {
  const provider = providerSelect.value;
  Object.entries(MODEL_GROUPS).forEach(([key, group]) => {
    group.style.display = key === provider ? "" : "none";
    // Disable options not in the current group so they can't be accidentally selected
    Array.from(group.options || []).forEach(opt => {
      opt.disabled = key !== provider;
    });
  });
  if (!keepModel) {
    modelSelect.value = DEFAULT_MODELS[provider];
  }
}

// Load saved settings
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
], (config) => {
  if (config.provider) providerSelect.value = config.provider;
  updateModelVisibility(true);
  if (config.model) modelSelect.value = config.model;
  depthSelect.value = config.depth || "intermediate";
  explanationModeSelect.value = config.explanationMode || "summary";
  includeComplexityCheckbox.checked = config.includeComplexity !== undefined ? config.includeComplexity : true;
  includeSmellsCheckbox.checked = config.includeSmells !== undefined ? config.includeSmells : true;
  autoDetectLanguageCheckbox.checked = config.autoDetectLanguage !== undefined ? config.autoDetectLanguage : true;
  analysisFocusSelect.value = config.analysisFocus || "general";
  if (config.apiKey) {
    apiKeyInput.value = config.apiKey;
    updateBadge(config.provider || "gemini", config.model || DEFAULT_MODELS[config.provider || "gemini"]);
  }
});

function updateBadge(provider, model) {
  badgeLabel.textContent = `Powered by ${PROVIDER_LABELS[provider] || provider} · ${model}`;
}

function saveSettings() {
  const apiKey = apiKeyInput.value.trim();
  const provider = providerSelect.value;
  const model = modelSelect.value;
  const depth = depthSelect.value;
  const explanationMode = explanationModeSelect.value;
  const includeComplexity = includeComplexityCheckbox.checked;
  const includeSmells = includeSmellsCheckbox.checked;
  const autoDetectLanguage = autoDetectLanguageCheckbox.checked;
  const analysisFocus = analysisFocusSelect.value;

  if (!apiKey) {
    showStatus("Please enter an API key.", "error");
    return;
  }

  if (provider === "openai" && !apiKey.startsWith("sk-")) {
    showStatus("OpenAI keys typically start with 'sk-'", "error");
    return;
  }

  chrome.storage.sync.set({
    apiKey,
    provider,
    model,
    depth,
    explanationMode,
    includeComplexity,
    includeSmells,
    autoDetectLanguage,
    analysisFocus
  }, () => {
    updateBadge(provider, model);
    showStatus("Settings saved! ✓", "success");
  });
}

// Save settings
saveBtn.addEventListener("click", saveSettings);
settingsForm?.addEventListener("submit", (event) => {
  event.preventDefault();
  saveSettings();
});

explainDiffBtn?.addEventListener("click", () => {
  const before = diffBeforeInput.value.trim();
  const after = diffAfterInput.value.trim();
  if (!before || !after) {
    showStatus("Paste both BEFORE and AFTER code blocks.", "error");
    return;
  }
  chrome.runtime.sendMessage({ action: "explain-diff", before, after });
  showStatus("Diff explanation requested. Select text on page to see popup result.", "success");
});

explainErrorBtn?.addEventListener("click", () => {
  const errorText = errorTextInput.value.trim();
  if (!errorText) {
    showStatus("Paste an error message or stack trace.", "error");
    return;
  }
  chrome.runtime.sendMessage({ action: "explain-error-text", errorText });
  showStatus("Error explanation requested. Select text on page to see popup result.", "success");
});

function showStatus(message, type) {
  statusEl.textContent = message;
  statusEl.className = `status ${type}`;
  setTimeout(() => {
    statusEl.style.display = "none";
    statusEl.className = "status";
  }, 3000);
}
