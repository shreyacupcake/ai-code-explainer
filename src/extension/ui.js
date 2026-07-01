// UI — popup rendering, positioning, event handling, and drag support

let popupElement = null;
let lastErrorContext = null;

// Listen for messages from background script
chrome.runtime.onMessage.addListener((message) => {
  switch (message.action) {
    case "show-loading":
      showPopup(createLoadingContent(), message);
      break;
    case "show-explanation":
      showPopup(renderChatInterface(message.explanation), message);
      break;
    case "show-error":
      const payload = message.payload || {};
      lastErrorContext = {
        task: message.task || payload.task || "code",
        code: payload.code || message.code,
        errorText: payload.errorText,
        before: payload.before,
        after: payload.after,
        rawDiff: payload.rawDiff,
        language: message.language,
        frameworks: message.frameworks || []
      };
      showPopup(createErrorContent(message.error), message);
      break;
    case "show-chat-loading":
      setChatLoading(true);
      break;
    case "show-chat-reply":
      setChatLoading(false);
      appendChatReply(message.reply, message.history);
      break;
    case "show-chat-error":
      setChatLoading(false);
      showChatError(message.error);
      break;
  }
});

function getTaskTitle(task) {
  if (task === "diff") return "Diff Explanation";
  if (task === "error") return "Error Explanation";
  return "Code Explanation";
}

function showPopup(content, meta = {}) {
  removePopup();

  const language = meta.language;
  const frameworks = meta.frameworks || [];
  const task = meta.task || "code";
  const fwLabel = frameworks.length ? `<span class="ace-fw-badge">${escapeHtml(frameworks.join(", "))}</span>` : "";

  popupElement = document.createElement("div");
  popupElement.id = "ai-code-explainer-popup";
  popupElement.innerHTML = `
    <div class="ace-header">
      <div class="ace-title-row">
        <span class="ace-title">✨ ${getTaskTitle(task)}</span>
        ${language ? `<span class="ace-lang-badge">${escapeHtml(language)}</span>` : ""}
        ${fwLabel}
      </div>
      <button class="ace-close" aria-label="Close">&times;</button>
    </div>
    <div class="ace-body">${content}</div>
  `;

  document.body.appendChild(popupElement);
  positionPopup();
  makeDraggable(popupElement);

  popupElement.querySelector(".ace-close").addEventListener("click", removePopup);
  document.addEventListener("keydown", handleEscape);
  setTimeout(() => document.addEventListener("click", handleClickOutside), 100);

  // Auto-scroll chat log if we just opened it
  const chatLog = document.getElementById("ace-chat-log");
  if (chatLog) chatLog.scrollTop = chatLog.scrollHeight;
}

function positionPopup() {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
    popupElement.style.top = `${window.scrollY + 20}px`;
    popupElement.style.left = `${window.scrollX + Math.max(10, window.innerWidth - 440)}px`;
    return;
  }

  const range = selection.getRangeAt(0);
  const rect = range.getBoundingClientRect();

  let top = rect.bottom + window.scrollY + 10;
  let left = rect.left + window.scrollX;

  const popupWidth = 440;
  const popupMaxHeight = 480;

  if (left + popupWidth > window.innerWidth + window.scrollX) {
    left = window.innerWidth + window.scrollX - popupWidth - 20;
  }
  if (left < window.scrollX + 10) {
    left = window.scrollX + 10;
  }
  if (top + popupMaxHeight > window.innerHeight + window.scrollY) {
    top = rect.top + window.scrollY - popupMaxHeight - 10;
    if (top < window.scrollY + 10) top = window.scrollY + 10;
  }

  popupElement.style.top = `${top}px`;
  popupElement.style.left = `${left}px`;
}

function makeDraggable(el) {
  const header = el.querySelector(".ace-header");
  let startX, startY, startLeft, startTop, dragging = false;

  header.style.cursor = "grab";

  header.addEventListener("mousedown", (e) => {
    if (e.target.classList.contains("ace-close")) return;
    dragging = true;
    startX = e.clientX;
    startY = e.clientY;
    startLeft = parseInt(el.style.left, 10) || 0;
    startTop = parseInt(el.style.top, 10) || 0;
    header.style.cursor = "grabbing";
    e.preventDefault();
  });

  document.addEventListener("mousemove", (e) => {
    if (!dragging) return;
    el.style.left = `${startLeft + e.clientX - startX}px`;
    el.style.top = `${startTop + e.clientY - startY}px`;
  });

  document.addEventListener("mouseup", () => {
    if (dragging) {
      dragging = false;
      header.style.cursor = "grab";
    }
  });
}

function removePopup() {
  if (popupElement) {
    popupElement.remove();
    popupElement = null;
  }
  document.removeEventListener("keydown", handleEscape);
  document.removeEventListener("click", handleClickOutside);
}

function handleEscape(e) {
  if (e.key === "Escape" && document.activeElement?.id !== "ace-chat-input") {
    removePopup();
  }
}

function handleClickOutside(e) {
  if (popupElement && !popupElement.contains(e.target)) removePopup();
}

// Token count helper
function estimateTokens(text) {
  if (!text) return 0;
  return Math.ceil(text.length / 3.4);
}

// Content templates
function createLoadingContent() {
  return `
    <div class="ace-loading">
      <div class="ace-spinner"></div>
      <span>Analyzing code<span class="ace-dots"></span></span>
    </div>`;
}

function renderChatInterface(explanation) {
  return `
    <div class="ace-chat-container">
      <div class="ace-chat-log" id="ace-chat-log">
        <div class="ace-chat-bubble assistant">
          <div class="ace-chat-bubble-content">${formatExplanation(explanation)}</div>
          <div class="ace-chat-bubble-meta">
            <button class="ace-copy-bubble-btn" title="Copy this response">📋 Copy</button>
          </div>
        </div>
      </div>
      <div class="ace-chat-loading-bubble" id="ace-chat-loading-bubble" style="display: none;">
        <div class="ace-typing-indicator">
          <span></span><span></span><span></span>
        </div>
      </div>
      <div class="ace-chat-error" id="ace-chat-error" style="display: none;"></div>
      
      <div class="ace-chat-input-row">
        <input type="text" class="ace-chat-input" id="ace-chat-input" placeholder="Ask follow-up (e.g., 'rewrite in PyTorch')..." autocomplete="off" />
        <button class="ace-chat-send" id="ace-chat-send" title="Send message">Send</button>
      </div>
    </div>
    <div class="ace-footer">
      <span class="ace-token-count" id="ace-token-count">Tokens: ${estimateTokens(explanation)}</span>
    </div>
  `;
}

function createErrorContent(error) {
  return `
    <div class="ace-error">
      <span class="ace-error-icon">⚠️</span>
      <span>${escapeHtml(error)}</span>
    </div>
    <div class="ace-footer">
      <button class="ace-retry-btn">↩ Retry</button>
    </div>`;
}

function submitChatMessage() {
  const inputEl = document.getElementById("ace-chat-input");
  if (!inputEl) return;
  const text = inputEl.value.trim();
  if (!text) return;

  inputEl.value = "";

  const chatLog = document.getElementById("ace-chat-log");
  if (chatLog) {
    const userBubble = document.createElement("div");
    userBubble.className = "ace-chat-bubble user";
    userBubble.innerHTML = `<div class="ace-chat-bubble-content">${escapeHtml(text)}</div>`;
    chatLog.appendChild(userBubble);
    chatLog.scrollTop = chatLog.scrollHeight;
  }

  const errEl = document.getElementById("ace-chat-error");
  if (errEl) errEl.style.display = "none";

  chrome.runtime.sendMessage({
    action: "send-chat-message",
    text: text
  });
}

function setChatLoading(isLoading) {
  const loadingBubble = document.getElementById("ace-chat-loading-bubble");
  const inputEl = document.getElementById("ace-chat-input");
  const sendBtn = document.getElementById("ace-chat-send");

  if (loadingBubble) {
    loadingBubble.style.display = isLoading ? "block" : "none";
    const chatLog = document.getElementById("ace-chat-log");
    if (chatLog) chatLog.scrollTop = chatLog.scrollHeight;
  }
  if (inputEl) {
    inputEl.disabled = isLoading;
    if (!isLoading) {
      setTimeout(() => inputEl.focus(), 50);
    }
  }
  if (sendBtn) {
    sendBtn.disabled = isLoading;
  }
}

function appendChatReply(reply, history) {
  const chatLog = document.getElementById("ace-chat-log");
  if (!chatLog) return;

  const bubble = document.createElement("div");
  bubble.className = "ace-chat-bubble assistant";
  bubble.innerHTML = `
    <div class="ace-chat-bubble-content">${formatExplanation(reply)}</div>
    <div class="ace-chat-bubble-meta">
      <button class="ace-copy-bubble-btn" title="Copy this response">📋 Copy</button>
    </div>
  `;
  chatLog.appendChild(bubble);
  chatLog.scrollTop = chatLog.scrollHeight;

  let totalTokens = 0;
  if (history && history.length > 0) {
    history.forEach(msg => {
      totalTokens += estimateTokens(msg.content);
    });
  } else {
    totalTokens = estimateTokens(reply);
  }

  const tokenCountEl = document.getElementById("ace-token-count");
  if (tokenCountEl) {
    tokenCountEl.textContent = `Tokens: ${totalTokens}`;
  }
}

function showChatError(errText) {
  const errEl = document.getElementById("ace-chat-error");
  if (errEl) {
    errEl.textContent = `⚠️ Error: ${errText}`;
    errEl.style.display = "block";
    const chatLog = document.getElementById("ace-chat-log");
    if (chatLog) chatLog.scrollTop = chatLog.scrollHeight;
  }
}

// Global click event handlers (Delegation)
document.addEventListener("click", (e) => {
  // Chat send button click
  if (e.target.id === "ace-chat-send") {
    submitChatMessage();
    return;
  }

  // Copy specific chat bubble content
  if (e.target.classList.contains("ace-copy-bubble-btn")) {
    const bubble = e.target.closest(".ace-chat-bubble");
    const textContent = bubble?.querySelector(".ace-chat-bubble-content")?.textContent;
    if (textContent) {
      navigator.clipboard.writeText(textContent).then(() => {
        e.target.textContent = "✅ Copied!";
        setTimeout(() => { e.target.textContent = "📋 Copy"; }, 2000);
      });
    }
    return;
  }

  // Retry button handler
  if (e.target.classList.contains("ace-retry-btn") && lastErrorContext) {
    showPopup(createLoadingContent(), lastErrorContext);
    chrome.runtime.sendMessage({
      action: "retry-explain",
      payload: {
        task: lastErrorContext.task,
        code: lastErrorContext.code,
        errorText: lastErrorContext.errorText,
        before: lastErrorContext.before,
        after: lastErrorContext.after,
        rawDiff: lastErrorContext.rawDiff,
        language: lastErrorContext.language,
        frameworks: lastErrorContext.frameworks
      }
    });
  }
});

// Keydown handler for chat input Enter key
document.addEventListener("keydown", (e) => {
  if (e.target.id === "ace-chat-input" && e.key === "Enter") {
    submitChatMessage();
  }
});

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}
