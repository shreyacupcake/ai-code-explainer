// Service worker — context menu registration and message routing

importScripts("../core/config.js", "../core/api.js");
try {
  importScripts("../../secrets.local.js");
} catch (_) {
  // Optional local secrets file for development.
}

const MAX_CODE_LENGTH = 3000;

function detectLanguageAndFramework(code) {
  const frameworkHints = [];

  if (/React|useState\(|useEffect\(|jsx|tsx/.test(code)) frameworkHints.push("React");
  if (/Vue\.createApp|<template>|v-if|v-for/.test(code)) frameworkHints.push("Vue");
  if (/@Controller|@Injectable|NestFactory/.test(code)) frameworkHints.push("NestJS");
  if (/express\(|app\.get\(|app\.post\(/.test(code)) frameworkHints.push("Express");
  if (/Django|from\s+django\.|models\.Model/.test(code)) frameworkHints.push("Django");
  if (/FastAPI|from\s+fastapi\s+import/.test(code)) frameworkHints.push("FastAPI");
  if (/SpringBootApplication|@RestController/.test(code)) frameworkHints.push("Spring Boot");

  if (/^\s*<[a-zA-Z]/.test(code)) return { language: "HTML", frameworks: frameworkHints };
  if (/^\s*\{[\s\S]*\}$/.test(code) || /["']:\s/.test(code)) return { language: "JSON", frameworks: frameworkHints };
  if (/def\s+\w+\s*\(|import\s+\w+|print\s*\(/.test(code)) return { language: "Python", frameworks: frameworkHints };
  if (/func\s+\w+|:=|fmt\./.test(code)) return { language: "Go", frameworks: frameworkHints };
  if (/fn\s+\w+|let\s+mut\s|println!/.test(code)) return { language: "Rust", frameworks: frameworkHints };
  if (/\bpublic\b.*\bclass\b|\bSystem\.out\./.test(code)) return { language: "Java", frameworks: frameworkHints };
  if (/\busing\s+System|\bConsole\.Write/.test(code)) return { language: "C#", frameworks: frameworkHints };
  if (/<\?php|echo\s/.test(code)) return { language: "PHP", frameworks: frameworkHints };
  if (/^\s*(const|let|var)\s|=>|require\(|module\.exports/.test(code)) return { language: "JavaScript", frameworks: frameworkHints };
  if (/:\s*(string|number|boolean|void)\b|interface\s+\w+/.test(code)) return { language: "TypeScript", frameworks: frameworkHints };
  if (/\$\w+\s*=|\becho\b|\bfi\b/.test(code)) return { language: "Shell/Bash", frameworks: frameworkHints };
  if (/SELECT|INSERT|UPDATE|DELETE|FROM\s+\w+/i.test(code)) return { language: "SQL", frameworks: frameworkHints };
  return { language: null, frameworks: frameworkHints };
}

function sendLoading(tabId, language, frameworks, task) {
  chrome.tabs.sendMessage(tabId, {
    action: "show-loading",
    language,
    frameworks,
    task
  });
}

function sendResult(tabId, explanation, language, frameworks, task) {
  chrome.tabs.sendMessage(tabId, {
    action: "show-explanation",
    explanation,
    language,
    frameworks,
    task
  });
}

function sendError(tabId, error, payload, language, frameworks, task) {
  chrome.tabs.sendMessage(tabId, {
    action: "show-error",
    error: error.message,
    payload,
    code: payload?.code || payload?.errorText || payload?.rawDiff || "",
    language,
    frameworks,
    task
  });
}

function looksLikeDiff(text) {
  return /(^|\n)(\+\+\+|---|@@)/.test(text) || /(^|\n)[+-](?![+-]).+/.test(text);
}

async function resolveTabId(sender) {
  if (sender?.tab?.id) return sender.tab.id;
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  return tabs[0]?.id;
}

async function handleAnalysis(tabId, payload) {
  const cfg = await loadConfig();
  const text = payload.code || payload.errorText || `${payload.before || ""}\n${payload.after || ""}`;
  const detection = cfg.autoDetectLanguage ? detectLanguageAndFramework(text) : { language: null, frameworks: [] };
  const language = payload.language || detection.language;
  const frameworks = payload.frameworks || detection.frameworks;

  sendLoading(tabId, language, frameworks, payload.task);

  try {
    const explanation = await getExplanation(payload, { ...cfg, language, frameworks });
    
    // Save initial chat history
    const prompt = buildPrompt(payload, { ...cfg, language, frameworks });
    const initialHistory = [
      { role: "user", content: prompt },
      { role: "assistant", content: explanation }
    ];
    await chrome.storage.local.set({
      chatHistory: initialHistory,
      activePayload: payload,
      language: language,
      frameworks: frameworks,
      task: payload.task
    });

    sendResult(tabId, explanation, language, frameworks, payload.task);
  } catch (error) {
    sendError(tabId, error, payload, language, frameworks, payload.task);
  }
}

async function handleChatMessage(tabId, text) {
  try {
    const data = await chrome.storage.local.get(["chatHistory", "language", "frameworks", "task"]);
    const history = data.chatHistory || [];
    const language = data.language;
    const frameworks = data.frameworks;
    const task = data.task || "code";

    const updatedHistory = [...history, { role: "user", content: text }];
    const cfg = await loadConfig();

    const reply = await getExplanation({ history: updatedHistory }, { ...cfg, language, frameworks });
    const finalHistory = [...updatedHistory, { role: "assistant", content: reply }];

    await chrome.storage.local.set({ chatHistory: finalHistory });

    chrome.tabs.sendMessage(tabId, {
      action: "show-chat-reply",
      reply: reply,
      history: finalHistory,
      language: language,
      frameworks: frameworks,
      task: task
    });
  } catch (error) {
    chrome.tabs.sendMessage(tabId, {
      action: "show-chat-error",
      error: error.message
    });
  }
}

// Create context menu on install
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({ id: "explain-this", title: "Explain This Code", contexts: ["selection"] });
  chrome.contextMenus.create({ id: "explain-error", title: "Explain This Error", contexts: ["selection"] });
});

// Handle context menu click
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (!info.selectionText || !tab?.id) return;

  const text = info.selectionText.trim();

  if (text.length > MAX_CODE_LENGTH) {
    chrome.tabs.sendMessage(tab.id, {
      action: "show-error",
      error: `Selection is too long (${text.length} chars). Please select a smaller snippet (max ${MAX_CODE_LENGTH} chars).`
    });
    return;
  }

  if (info.menuItemId === "explain-error") {
    await handleAnalysis(tab.id, { task: "error", errorText: text });
    return;
  }

  if (looksLikeDiff(text)) {
    await handleAnalysis(tab.id, { task: "diff", rawDiff: text });
    return;
  }

  await handleAnalysis(tab.id, { task: "code", code: text });
});

// Handle retry and communication requests from content script
chrome.runtime.onMessage.addListener((message, sender) => {
  if (message.action === "retry-explain" && message.payload) {
    resolveTabId(sender).then((tabId) => {
      if (tabId) handleAnalysis(tabId, message.payload);
    });
    return;
  }

  if (message.action === "send-chat-message" && message.text) {
    resolveTabId(sender).then((tabId) => {
      if (tabId) handleChatMessage(tabId, message.text);
    });
    return;
  }

  if (message.action === "explain-diff") {
    resolveTabId(sender).then((tabId) => {
      if (!tabId) return;
      handleAnalysis(tabId, {
        task: "diff",
        before: message.before || "",
        after: message.after || ""
      });
    });
    return;
  }

  if (message.action === "explain-error-text") {
    resolveTabId(sender).then((tabId) => {
      if (!tabId) return;
      handleAnalysis(tabId, {
        task: "error",
        errorText: message.errorText || ""
      });
    });
  }
});

