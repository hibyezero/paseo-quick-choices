# Quick Choices 快捷选项

Quick Choices 自动识别 Paseo 对话回复末尾的编号（`1/2/3`）或字母（`A/B/C`）选项，并在该条消息下方渲染原生可点按钮，**零额外模型调用、零 MCP Token 底座税**。

## 工作原理

Quick Choices 由 Paseo 客户端渲染卡片、设置页和后台轻量钩子组成。

- **零 Token 本地解析**：每次普通前台会话完成回复（`agent.turn.after`）后，后台仅拉取最新一轮回复文本，在本地判断末尾是否包含 2–6 项连续编号/字母列表且具备明确选择意图（含问句、选择提示词或 `（推荐）`/`(Recommended)` 标记）。自动忽略代码块、文件名、小数与本地路径，避免误触发。
- **原生一键按钮 + 自定义回复框**：命中后在回复正下方追加 `quick-choices` 卡片。点击按钮会根据回复语言自动发送对应格式的选项（中文发 `选 1：…`，英文发 `Option 1: …`）并锁定选中状态；按钮下方还附带可选的输入框，方便直接发送其他补充指令。
- **可选阻塞式 `ask_question` 拦截**：默认关闭（`interceptAskQuestion: false`）。开启后会在 `agent.permission.before` 中仅针对阻塞式问答卡片进行拦截（绝不触碰 `plan`、`mode` 或常规工具权限），引导模型先把完整分析与编号选项输出到正文，再由本插件渲染底部按钮，并内置去重与每 2 分钟最多 2 次的限流保护防循环。

## 配置说明

- **Paseo 版本**：需要 Paseo `>=0.18.0`。
- **支持平台**：支持 Windows、macOS、Linux 桌面端、Web 与移动端。
- **模型与账号**：适配 Paseo 中所有已配置模型，无需额外 API Key 或辅助模型。
- **设置入口**：在 **设置 → 插件 → Quick Choices** 中可切换界面语言（自动跟随 Paseo / English / 简体中文）、控制是否显示自定义输入框，以及按需开启 `ask_question` 拦截。

## 能力、设置、数据访问与限制

### 能力

- 时间线卡片渲染器（`quick-choices` v1）：展示选项按钮、推荐角标、选中锁定态与可选自定义输入框。
- 插件设置页（支持中英双语即时切换）。
- 后台 `agent.turn.after` 本地解析钩子与可选 `agent.permission.before` 问答拦截钩子。
- 内部 RPC（`quick-choices.mark-selected`、`quick-choices.get-settings`），插件重载后依然能可靠记录选中态。

### 设置项

- `language`（`auto` / `en` / `zh-CN`，默认 `auto`）：界面语言。
- `enabled`（默认 `true`）：总开关。
- `showCustomInput`（默认 `true`）：在选项按钮下方显示自定义回复输入框。
- `interceptAskQuestion`（默认 `false`）：按需开启阻塞式 `ask_question` 拦截。

### 数据访问与去向

- **本地读取**：仅通过本地 Paseo Daemon API 读取非后台会话最新一轮的回复文本。
- **本地写入**：仅向当前会话时间线写入 `quick-choices` 卡片，并通过 Paseo 原生设置接口保存配置，不在工作区创建任何文件。
- **外部传输**：不请求任何第三方网络服务，也不调用任何额外大模型。点击按钮仅把对应选项文本发送给当前正在对话的 Agent。

### 权限与限制

- Paseo 插件运行在受信任的非沙箱环境中，拥有访问 Paseo Daemon API 的权限。
- 仅当回复末尾出现 2–6 项连续选项且有选择意图时才渲染按钮，避免正文普通列表误触发。
- 开启 `interceptAskQuestion` 后，同一会话在 2 分钟内最多拦截 2 次，超过后自动放行给用户，避免死循环。
