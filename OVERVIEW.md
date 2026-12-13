# Quick Choices

Quick Choices parses numbered (`1/2/3`) or lettered (`A/B/C`) decision options at the end of a completed Paseo agent reply and renders native clickable buttons directly beneath that message, with zero extra LLM calls and zero MCP tool schema overhead.

## How it works

Quick Choices runs a timeline renderer and settings screen inside the Paseo app, paired with a lightweight lifecycle handler in the Paseo daemon.

- **Zero-token local option parsing**: On `agent.turn.after` for completed non-background turns, the daemon fetches the latest turn from the agent timeline and checks whether the assistant reply ends with a clean sequential 2–6 item list (`1/2/3` or `A/B/C`) accompanied by explicit selection intent (such as a question, selection phrasing, or a `(Recommended)` / `（推荐）` marker). Filenames, code blocks, decimals, and Windows paths are ignored to prevent false positives.
- **Native clickable buttons + optional custom reply box**: When options are detected, Quick Choices appends a `quick-choices` plugin timeline item right below the assistant reply. Clicking any option sends the formatted selection (`Option 1: …` for English replies or `选 1：…` for Chinese replies) back to the same agent and locks the card to show which option was picked. An optional inline input box below the buttons lets you send a freeform reply instead.
- **Optional blocking `ask_question` guard**: Disabled by default (`interceptAskQuestion: false`). When enabled in settings, Quick Choices listens on `agent.permission.before` for blocking `ask_question` / `ask_user_question` dialogs (never touching `plan`, `mode`, or regular tool permissions), denies the dialog with instructions to put the full analysis and numbered choices in the visible reply instead, and applies per-agent deduplication and rate limiting so an agent can never loop.

## Setup

- **Paseo version**: Requires Paseo `>=0.18.0`.
- **Operating systems**: Works on macOS, Linux, Windows, web, and mobile clients.
- **Providers and accounts**: Works with any provider configured in Paseo. No extra API keys or auxiliary models are required.
- **Settings**: Open **Settings → Plugins → Quick Choices** to set the interface language (`auto`, `en`, or `zh-CN`), toggle the plugin or inline custom reply box, or opt in to intercepting blocking `ask_question` prompts.

## Capabilities, settings, data access, permissions, and limitations

### Capabilities

- Timeline renderer (`quick-choices`, version 1) displaying clickable option cards, recommended badges, selection lock state, and an optional inline custom reply input.
- Settings screen (**Settings → Plugins → Quick Choices**) with automatic or pinned English / Simplified Chinese UI.
- Daemon `agent.turn.after` hook for local option detection and `agent.permission.before` hook for optional `ask_question` interception.
- Plugin RPCs (`quick-choices.mark-selected`, `quick-choices.get-settings`) to persist button selection state on the timeline even after plugin reloads.

### Settings

- `language` (`auto`, `en`, or `zh-CN`, default `auto`): Interface language. Follows Paseo's locale in `auto` mode, or pins English or Simplified Chinese.
- `enabled` (default `true`): Master switch for choice parsing and optional prompt guarding.
- `showCustomInput` (default `true`): Show a freeform reply input box beneath the choice buttons.
- `interceptAskQuestion` (default `false`): Opt-in guard that denies blocking `ask_question` dialogs so the agent writes its full explanation and numbered choices in the visible reply.

### Data access and where data is sent

- **Local reads**: Reads only the latest completed turn of interactive, non-background agent timelines via the local Paseo daemon API.
- **Local writes**: Appends `quick-choices` timeline items to the active agent's Paseo timeline and stores host-scoped plugin settings via Paseo's settings API. Does not create files in your workspace.
- **Outbound transmissions**: Quick Choices makes no external network calls and invokes no extra LLMs. Clicking a button sends your selected reply text directly to the active Paseo agent you are already chatting with.

### Permissions and limitations

- Paseo plugins run as trusted, unsandboxed code with access to the Paseo daemon API.
- Only sequential lists of 2 to 6 items at the end of a reply with clear selection intent are converted into buttons; mid-message lists and plain summaries are left untouched.
- If `interceptAskQuestion` is enabled, rate limiting allows at most 2 interceptions per 2-minute window per agent before passing prompts straight through to the user.
