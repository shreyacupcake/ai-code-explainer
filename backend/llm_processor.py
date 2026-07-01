"""LLM processing module.

This module centralizes prompt construction and provider API calls for:
- code explanation
- diff explanation
- error explanation

It is intentionally standalone so it can be reused by a future backend service.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Dict, List, Optional
import json
import urllib.request


@dataclass
class LLMSettings:
    api_key: str
    provider: str = "gemini"  # gemini | openai | anthropic
    model: str = "gemini-2.5-flash"
    max_tokens: int = 800
    temperature: float = 0.3
    depth: str = "intermediate"  # eli5 | intermediate | expert
    explanation_mode: str = "summary"  # summary | line-by-line
    include_complexity: bool = True
    include_smells: bool = True
    language: Optional[str] = None
    frameworks: List[str] = field(default_factory=list)
    analysis_focus: str = "general"  # general | ml_dl | llm_prompt


@dataclass
class LLMPayload:
    task: str  # code | diff | error
    code: str = ""
    before: str = ""
    after: str = ""
    raw_diff: str = ""
    error_text: str = ""


class LLMProcessor:
    def __init__(self, settings: LLMSettings) -> None:
        if not settings.api_key:
            raise ValueError("API key is required")
        self.settings = settings

    def get_explanation(self, payload: LLMPayload) -> str:
        prompt = self._build_prompt(payload)
        provider = self.settings.provider.lower()

        if provider == "openai":
            return self._call_openai(prompt)
        if provider == "anthropic":
            return self._call_anthropic(prompt)
        return self._call_gemini(prompt)

    def _depth_instruction(self) -> str:
        if self.settings.depth == "eli5":
            return "Use simple language and define jargon in plain words."
        if self.settings.depth == "expert":
            return "Use precise technical language and include nuanced tradeoffs."
        return "Use practical language with moderate technical detail."

    def _focus_instruction(self) -> str:
        if self.settings.analysis_focus == "ml_dl":
            return (
                "Focus Area: Machine Learning & Deep Learning (PyTorch, TensorFlow, JAX, NumPy, etc.)\n"
                "- Explain the mathematical/computational purpose of the code (loss functions, layers, optimizers, learning rates).\n"
                "- Track and explain tensor dimensions, shape transformations (e.g., reshapes, transpose, dimensions), and data flow.\n"
                "- Audit the code for common ML bugs: CPU/GPU device mismatches, gradients leakages (e.g., missing torch.no_grad() or model.eval() during inference), improper loss accumulation (e.g., not using .item()), learning rate issues, or shape assumptions. Highlight these in an 'ML/DL Best Practices & Pitfall Check' section."
            )
        if self.settings.analysis_focus == "llm_prompt":
            return (
                "Focus Area: LLM Orchestration, Prompt Engineering & RAG (LangChain, LlamaIndex, OpenAI/Gemini/Anthropic APIs, Vector DBs)\n"
                "- Explain the LLM system instructions, prompt templates, few-shot examples, and prompt engineering techniques used.\n"
                "- Analyze AI pipeline architectures: RAG steps, vector indexing, retrievers, document chunking, tool/function calling, and multi-agent workflows.\n"
                "- Explain configuration parameters (temperature, max tokens, top_p, structured output schemas) and token efficiency.\n"
                "- Audit the prompt and code for injection vulnerabilities, lack of validation, fragile JSON parsing, rate limit handling, and conversation state management. Highlight these in an 'LLM Security & Robustness Check' section."
            )
        return "Focus Area: General Software Engineering & Algorithmic Code."

    def _base_context(self) -> str:
        language = self.settings.language or "unknown"
        frameworks = ", ".join(self.settings.frameworks) if self.settings.frameworks else "none"
        mode = (
            "Use a line-by-line breakdown where practical, grouped by logical blocks."
            if self.settings.explanation_mode == "line-by-line"
            else "Start with a concise summary, then key details."
        )
        return (
            f"Language: {language}.\n"
            f"Framework hints: {frameworks}.\n"
            f"Depth mode: {self.settings.depth}. {self._depth_instruction()}\n"
            f"{self._focus_instruction()}\n"
            f"{mode}"
        )

    def _build_prompt(self, payload: LLMPayload) -> str:
        context = self._base_context()

        if payload.task == "diff":
            if payload.raw_diff:
                return (
                    "You are an expert code reviewer and explainer.\n"
                    f"{context}\n\n"
                    "Analyze this diff/patch. Explain what changed, why it likely changed, "
                    "behavior impact, and risk areas.\n\n"
                    "DIFF:\n```\n"
                    f"{payload.raw_diff}\n"
                    "```"
                )
            return (
                "You are an expert code reviewer and explainer.\n"
                f"{context}\n\n"
                "Explain what changed between BEFORE and AFTER code, why the changes might "
                "have been made, and possible regressions.\n\n"
                "BEFORE:\n```\n"
                f"{payload.before}\n"
                "```\n\n"
                "AFTER:\n```\n"
                f"{payload.after}\n"
                "```"
            )

        if payload.task == "error":
            return (
                "You are an expert debugging assistant.\n"
                f"{context}\n\n"
                "Explain this error/stack trace in plain English, rank likely root causes, "
                "and provide concrete fixes with verification steps.\n\n"
                "ERROR:\n```\n"
                f"{payload.error_text}\n"
                "```"
            )

        extras: List[str] = []
        if self.settings.include_complexity:
            extras.append("Estimate time and space complexity when meaningful.")
        if self.settings.include_smells:
            extras.append(
                "Flag potential bugs, anti-patterns, and security concerns with confidence levels."
            )

        extras_block = "\n".join(f"- {line}" for line in extras)

        return (
            "You are an expert code explainer.\n"
            f"{context}\n\n"
            "Explain the following code snippet:\n"
            "- Describe purpose and behavior.\n"
            "- Explain important logic and edge cases.\n"
            f"{extras_block}\n\n"
            "CODE:\n```\n"
            f"{payload.code}\n"
            "```"
        )

    def _call_gemini(self, prompt: str) -> str:
        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/"
            f"{self.settings.model}:generateContent?key={self.settings.api_key}"
        )
        body = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {
                "temperature": self.settings.temperature,
                "maxOutputTokens": self.settings.max_tokens,
            },
        }
        data = self._post_json(url, body, {"Content-Type": "application/json"})
        return data["candidates"][0]["content"]["parts"][0]["text"]

    def _call_openai(self, prompt: str) -> str:
        url = "https://api.openai.com/v1/chat/completions"
        body = {
            "model": self.settings.model,
            "messages": [{"role": "user", "content": prompt}],
            "max_tokens": self.settings.max_tokens,
            "temperature": self.settings.temperature,
        }
        data = self._post_json(
            url,
            body,
            {
                "Content-Type": "application/json",
                "Authorization": f"Bearer {self.settings.api_key}",
            },
        )
        return data["choices"][0]["message"]["content"]

    def _call_anthropic(self, prompt: str) -> str:
        url = "https://api.anthropic.com/v1/messages"
        body = {
            "model": self.settings.model,
            "max_tokens": self.settings.max_tokens,
            "messages": [{"role": "user", "content": prompt}],
        }
        data = self._post_json(
            url,
            body,
            {
                "Content-Type": "application/json",
                "x-api-key": self.settings.api_key,
                "anthropic-version": "2023-06-01",
            },
        )
        return data["content"][0]["text"]

    @staticmethod
    def _post_json(url: str, body: Dict, headers: Dict[str, str]) -> Dict:
        payload = json.dumps(body).encode("utf-8")
        req = urllib.request.Request(url=url, data=payload, headers=headers, method="POST")
        with urllib.request.urlopen(req, timeout=45) as response:
            raw = response.read().decode("utf-8")
            return json.loads(raw)
