# Paseo Quick Choices

Zero-token clickable decision buttons beneath Paseo agent replies, plus an optional custom reply box and blocking `ask_question` guard.

![Quick Choices card beneath an agent reply](assets/choices-card-en.png)

## Why Quick Choices?

- **Zero extra LLM tokens, zero MCP schema tax**: Pure local parsing on completed turns — no auxiliary model calls, no injected tool schemas.
- **One-tap decisions**: Automatically turns trailing `1/2/3` or `A/B/C` option lists (including bold headings, `Option A` / `选项 A`, and `(Recommended)` / `（推荐）` tags) into native clickable buttons right under the message.
- **Language-aware replies & bilingual UI**: Sends `Option 1: …` for English conversations and `选 1：…` for Chinese conversations automatically. The card and settings UI follow Paseo's locale (`auto`) or can be pinned to `English` / `简体中文`.
- **Inline custom reply**: Type a custom follow-up right inside the choice card whenever none of the presets fit.
- **Opt-in `ask_question` guard**: Disabled by default. Enable it in settings if you prefer agents to write their full analysis and choices directly in the visible message instead of popping up blocking `ask_question` dialogs.
- **Safe by design**: Ignores background helper agents, filenames, Windows paths, decimals, code blocks, and non-choice summary lists; persists selected state even across plugin reloads.

## Installation

```bash
paseo plugin add git:hibyezero/paseo-quick-choices
```

Requires Paseo `>=0.18.0`. Works across Windows, macOS, Linux, web, and mobile clients.

## Settings

Open **Settings → Plugins → Quick Choices**:

| Setting | Default | Description |
| :--- | :---: | :--- |
| `language` | `auto` | Interface language: `auto` (follow Paseo), `en`, or `zh-CN` |
| `enabled` | `true` | Enable choice parsing and buttons |
| `showCustomInput` | `true` | Show the inline custom reply input under the option buttons |
| `interceptAskQuestion` | `false` | Opt-in: intercept blocking `ask_question` dialogs and ask the agent to reply inline with numbered choices |

## Development

```bash
npm install
npm run typecheck
npm test
```

## License

MIT
