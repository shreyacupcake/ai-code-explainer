// Multi-provider API handler (Gemini, OpenAI, Anthropic)

function getDepthInstruction(depth) {
  switch (depth) {
    case "eli5":
      return "Use simple language and define jargon in plain words.";
    case "expert":
      return "Use precise technical language and include nuanced tradeoffs.";
    default:
      return "Use practical language with moderate technical detail.";
  }
}

function getFocusInstruction(focus) {
  switch (focus) {
    case "ml_dl":
      return `Focus Area: Machine Learning & Deep Learning (PyTorch, TensorFlow, JAX, NumPy, etc.)
- Explain the mathematical/computational purpose of the code (loss functions, layers, optimizers, learning rates).
- Track and explain tensor dimensions, shape transformations (e.g., reshapes, transpose, dimensions), and data flow.
- Audit the code for common ML bugs: CPU/GPU device mismatches, gradients leakages (e.g., missing torch.no_grad() or model.eval() during inference), improper loss accumulation (e.g., not using .item()), learning rate issues, or shape assumptions. Highlight these in an 'ML/DL Best Practices & Pitfall Check' section.`;
    case "llm_prompt":
      return `Focus Area: LLM Orchestration, Prompt Engineering & RAG (LangChain, LlamaIndex, OpenAI/Gemini/Anthropic APIs, Vector DBs)
- Explain the LLM system instructions, prompt templates, few-shot examples, and prompt engineering techniques used.
- Analyze AI pipeline architectures: RAG steps, vector indexing, retrievers, document chunking, tool/function calling, and multi-agent workflows.
- Explain configuration parameters (temperature, max tokens, top_p, structured output schemas) and token efficiency.
- Audit the prompt and code for injection vulnerabilities, lack of validation, fragile JSON parsing, rate limit handling, and conversation state management. Highlight these in an 'LLM Security & Robustness Check' section.`;
    default:
      return "Focus Area: General Software Engineering & Algorithmic Code.";
  }
}

function buildPrompt(payload, cfg) {
  const languageHint = cfg.language ? `Language: ${cfg.language}.` : "Language: unknown.";
  const frameworkHint = cfg.frameworks?.length ? `Framework hints: ${cfg.frameworks.join(", ")}.` : "Framework hints: none.";
  const depthHint = getDepthInstruction(cfg.depth);
  const focusHint = getFocusInstruction(cfg.analysisFocus);
  const modeHint = cfg.explanationMode === "line-by-line"
    ? "Use a line-by-line breakdown where practical, grouped by logical blocks."
    : "Start with a concise summary, then key details.";

  if (payload.task === "diff") {
    if (payload.rawDiff) {
      return `You are an expert code reviewer and explainer.
${languageHint}
${frameworkHint}
Depth mode: ${cfg.depth}. ${depthHint}
${focusHint}

Analyze this diff/patch. Explain what changed, why it likely changed, any behavior impact, and risk areas.
Call out potential regressions and suggest focused tests.

DIFF:
\`\`\`
${payload.rawDiff}
\`\`\``;
    }

    return `You are an expert code reviewer and explainer.
${languageHint}
${frameworkHint}
Depth mode: ${cfg.depth}. ${depthHint}
${focusHint}

Explain what changed between BEFORE and AFTER code, why those changes might have been made, possible regressions, and impact on behavior/performance/security.
Use clear bullet points and include a short migration checklist if relevant.

BEFORE:
\`\`\`
${payload.before}
\`\`\`

AFTER:
\`\`\`
${payload.after}
\`\`\``;
  }

  if (payload.task === "error") {
    return `You are an expert debugging assistant.
${languageHint}
${frameworkHint}
Depth mode: ${cfg.depth}. ${depthHint}
${focusHint}

Explain this error message or stack trace in plain English, identify likely root causes (ranked), and suggest concrete fixes with quick verification steps.

Error text:
\`\`\`
${payload.errorText}
\`\`\``;
  }

  const extraChecks = [
    cfg.includeComplexity ? "Estimate time and space complexity when meaningful." : "",
    cfg.includeSmells ? "Flag potential bugs, anti-patterns, and security concerns with confidence levels." : ""
  ].filter(Boolean).join("\n");

  return `You are an expert code explainer.
${languageHint}
${frameworkHint}
Depth mode: ${cfg.depth}. ${depthHint}
${focusHint}
${modeHint}

Explain the following code snippet.
- Describe purpose and behavior.
- Explain important logic and edge cases.
${extraChecks}

Keep the response structured with section headings and bullets.

Code:
\`\`\`
${payload.code}
\`\`\``;
}

async function getExplanation(payload, cfgOverride) {
  const loadedCfg = cfgOverride || await loadConfig();

  if (!loadedCfg.apiKey) {
    throw new Error("No API key configured. Set one in popup settings or secrets.local.js.");
  }

  let history;
  if (payload.history && payload.history.length > 0) {
    history = payload.history;
  } else {
    const prompt = buildPrompt(payload, loadedCfg);
    history = [{ role: "user", content: prompt }];
  }

  switch (loadedCfg.provider) {
    case "openai":
      return callOpenAI(history, loadedCfg);
    case "anthropic":
      return callAnthropic(history, loadedCfg);
    default:
      return callGemini(history, loadedCfg);
  }
}

async function callGemini(history, cfg) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${cfg.model}:generateContent?key=${cfg.apiKey}`;
  const contents = history.map(h => ({
    role: h.role === "assistant" ? "model" : "user",
    parts: [{ text: h.content }]
  }));

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: contents,
      generationConfig: {
        temperature: cfg.temperature,
        maxOutputTokens: cfg.maxTokens
      }
    })
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.error?.message || `Gemini API error: ${response.status}`);
  }

  const data = await response.json();
  return data.candidates[0].content.parts[0].text;
}

async function callOpenAI(history, cfg) {
  const messages = history.map(h => ({
    role: h.role === "assistant" ? "assistant" : "user",
    content: h.content
  }));

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${cfg.apiKey}`
    },
    body: JSON.stringify({
      model: cfg.model,
      messages: messages,
      max_tokens: cfg.maxTokens,
      temperature: cfg.temperature
    })
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.error?.message || `OpenAI API error: ${response.status}`);
  }

  const data = await response.json();
  return data.choices[0].message.content;
}

async function callAnthropic(history, cfg) {
  const messages = history.map(h => ({
    role: h.role === "assistant" ? "assistant" : "user",
    content: h.content
  }));

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": cfg.apiKey,
      "anthropic-version": "2023-06-01"
    },
    body: JSON.stringify({
      model: cfg.model,
      max_tokens: cfg.maxTokens,
      messages: messages
    })
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.error?.message || `Anthropic API error: ${response.status}`);
  }

  const data = await response.json();
  return data.content[0].text;
}
