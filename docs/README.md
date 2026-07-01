# ✨ AI Code Explainer

A Chrome extension that explains code snippets, diffs, and error traces in plain English. Select code on GitHub, documentation, or blog posts → right-click → **"Explain This Code"** (or **"Explain This Error"**) → get an instant, clear explanation powered by Gemini/OpenAI/Anthropic.

![Chrome Extension](https://img.shields.io/badge/Chrome-Extension-green?logo=googlechrome)
![Manifest V3](https://img.shields.io/badge/Manifest-V3-blue)
![Gemini AI](https://img.shields.io/badge/Gemini-2.0_Flash-blue?logo=google)

## Features

- **Multiple explanation depths** — ELI5, intermediate, or expert technical tone.
- **Language/framework auto-detection** — Tailors output for Python, JS/TS, Rust, and common frameworks.
- **Summary or line-by-line mode** — Choose quick overview or detailed walkthrough.
- **Complexity analysis** — Optional Big-O time/space discussion for algorithmic code.
- **Bug/smell detection** — Flags potential bugs, anti-patterns, and security concerns.
- **Explain the diff** — Paste before/after code and get behavior-level change analysis.
- **Explain error messages** — Right-click selected stack traces/errors or paste in popup.
- **Works everywhere** — GitHub, Stack Overflow, MDN, blog posts, any website.
- **Beautiful popup UI** — Dark-themed, non-intrusive explanation overlay.
- **Copy explanations** — Save explanations to clipboard with one click.
- **Keyboard friendly** — Press `Escape` to dismiss.

## Installation

### From source (Developer Mode)

1. Clone or download this repository
2. Open Chrome and navigate to `chrome://extensions/`
3. Enable **Developer mode** (toggle in top-right)
4. Click **"Load unpacked"**
5. Select the `ai code explainer` folder
6. The extension icon will appear in your toolbar!

## Usage

1. Open extension popup and save your provider, API key, and analysis preferences.
2. **Select** any code snippet (or error text) on a webpage.
3. **Right-click** and choose **"Explain This Code"** or **"Explain This Error"**.
4. Read the explanation in the page popup.
5. Optional: use popup tools to paste **before/after** diff or error text.

## AI Providers

| Provider | Common Models |
|----------|---------------|
| Google Gemini | Gemini 2.0 Flash, Gemini 1.5 Pro |
| OpenAI | GPT-4o Mini, GPT-4o |
| Anthropic | Claude 3.5 Haiku, Claude Sonnet |

## Tech Stack

- **Chrome Extension Manifest V3**
- **Vanilla JavaScript** (no framework dependencies)
- **Google Gemini API** (Generative Language)

## Project Structure

```
ai code explainer/
├── manifest.json                 # Extension configuration
├── .gitignore                    # Local ignore rules
├── secrets.example.js            # Template for local untracked secrets file
├── src/
│   ├── core/
│   │   ├── api.js                # Multi-provider prompt and API call logic
│   │   ├── config.js             # Runtime settings loader and defaults
│   │   └── formatter.js          # Markdown-to-HTML text formatting
│   └── extension/
│       ├── background.js         # Service worker (context menu + routing)
│       ├── popup.html            # Extension popup page
│       ├── popup.js              # Popup page logic
│       ├── styles.css            # In-page explanation popup styling
│       └── ui.js                 # Popup rendering, positioning & events
├── backend/
│   └── llm_processor.py          # Standalone Python LLM processing module
├── scripts/
│   └── generate-icons.js         # Icon generation script
├── docs/
│   └── README.md                 # Documentation
├── icons/
│   ├── icon.svg                  # Source icon
│   ├── icon16.png                # Toolbar icon
│   ├── icon48.png                # Extensions page
│   └── icon128.png               # Chrome Web Store
```

## Local Secrets (Optional)

If you do not want to type an API key in popup storage during development:

1. Copy `secrets.example.js` to `secrets.local.js`
2. Set `self.__LOCAL_SECRETS__.apiKey`
3. Keep using popup for provider/model/depth toggles

`secrets.local.js` is ignored by git via `.gitignore`.

## Privacy & Security

- API key is stored in Chrome sync storage or optional local secrets file
- Code snippets are sent directly to the provider you configure
- No data is collected, tracked, or sent to third parties
- No analytics or telemetry

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Submit a pull request

## License

MIT License — free to use, modify, and distribute.

---

**Built with ❤️ for developers who read unfamiliar codebases daily.**
