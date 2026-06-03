# Round 5 — 全链路稳定性与交互体验 (12 项)

**日期**: 2026-06-02
**状态**: ✅ 已修复

---

## 问题清单

### 1. 页面加载即崩溃 — layout-router 水合失败

**现象**: 浏览器白屏 + `invariant expected layout router to be mounted`。

**根因**: pnpm 的严格模块隔离（默认 hoisting=false）导致 Next.js 15.5 内部无法找到其子模块（如 `@prisma/client`、React 编译产物等），客户端水合时 `OuterLayoutRouter` 丢失 `LayoutRouterContext`。

**修复**:
- 新建 `.npmrc`：`node-linker=hoisted`
- `rm -rf node_modules && pnpm install` 重新安装依赖

**涉及文件**: `.npmrc`（新建）

---

### 2. /api/conversations 500 — Prisma Client 未生成

**现象**: 新建对话、点击模板均报 500。

**根因**: `pnpm install` 后 Prisma Client 未自动生成（`.prisma/client` 目录缺失），导致 `import { prisma }` 运行时报 `Cannot find module '.prisma/client/default'`。

**修复**: `npx prisma generate`

---

### 3. /api/conversations 401 — 模块级 eager fetch

**现象**: 页面加载控制台报 401。

**根因**: `stores/app.ts` 在模块顶层调用 `fetchConversationList()`，此时 NextAuth session 尚未就绪，API 返回 401（正确行为），但错误出现在控制台。

**修复**: 移除模块级 eager fetch；改为 `page.tsx` 中 `useEffect` 监听 `session.user` 后再拉取。

**涉及文件**: `stores/app.ts`、`app/page.tsx`

---

### 4. 外键约束违反 — 用户 ID 在数据库中不存在

**现象**: 所有 API 调用返回 500：`Foreign key constraint violated on the constraint: Conversation_userId_fkey`。

**根因**: dev 登录的 `authorize()` 在数据库不可用时降级到硬编码 UUID `00000000-0000-0000-0000-000000000001`，该 UUID 在 User 表中不存在 → 创建 Conversation 时 FK 约束违反。

**修复**:
- `lib/auth/auth.ts`：新增 `ensureUser()` 函数，每次登录确保用户在数据库中存在
- `app/api/conversations/route.ts`：POST 新增兜底——userId 不存在时自动创建用户

**涉及文件**: `lib/auth/auth.ts`、`app/api/conversations/route.ts`

---

### 5. DeepSeek 工具调用参数与 CopilotKit 不兼容 — 搜索完全不可用

**现象**: 服务端日志 `[CopilotKit] Failed to parse tool arguments, falling back to empty object`。Agent 收到空参数 → 搜索无结果 → 无法生成界面。同时 DeepSeek 响应慢（13 秒/次）。

**根因**: DeepSeek API 的 function calling 参数格式与 CopilotKit Runtime 期望的 OpenAI 格式不完全兼容，导致工具参数解析失败。

**修复**: 切换 LLM Provider 到阿里云百炼 `qwen-plus-latest`（非推理模型，响应快，工具调用稳定）。

**涉及文件**: `.env`（`LLM_PROVIDER=aliyun`、`ALIYUN_MODEL=qwen-plus-latest`）

---

### 6. 图片搜索不可用

**现象**: 搜索始终无图片返回，生成的界面缺少视觉素材。

**根因**: 前端使用 LoremFlickr（返回随机不相关图片），Pexels 未配置 API key。

**修复**:
- 配置 PEXELS_API_KEY（用户提供 `QvQA6k8tW8acBw28e3J2V6tFTA8Yuz2nt3EtsaCvHhqUFoHXIFFT20Bu`）
- 移除 LoremFlickr；Pexels 为主力 → 本地 Unsplash 分类图库为 fallback
- 新增 `lib/tools/imageGenSearch.ts`：通义万相 wanx-v1 AI 图片生成工具

**涉及文件**: `.env`、`lib/tools/webSearch.ts`、`lib/tools/imageGenSearch.ts`（新建）、`lib/tools/index.ts`

**搜索引擎最终架构**:
| 能力 | 来源 | 状态 |
|------|------|------|
| 文本搜索 | Tavily（联网）+ Qwen（知识补充）| ✅ |
| 图片搜索 | Pexels（真实图库）+ Unsplash fallback | ✅ |
| AI 图片生成 | wanx-v1（DashScope）| ✅ |
| 文本知识 | Qwen 训练数据 | ✅ |

---

### 7. antd React 19 兼容警告

**现象**: `[antd: compatible] antd v5 support React is 16 ~ 18`。

**修复**: 安装 `@ant-design/v5-patch-for-react-19`，在 `app/layout.tsx` 首行引入。

**涉及文件**: `app/layout.tsx`、`package.json`

---

### 8. 模板 prompt 替用户设定场景

**现象**: 点击模板后，Agent 收到「我想要一个数据仪表盘」→ 直接搜索"数据仪表盘"生成界面，跳过了询问用户的环节。

**根因**: 模板 prompt 以第一人称「我想要...」开头，让 Agent 认为用户已经明确表达了需求。

**修复**: 12 个模板 prompt 全部改写为中性功能描述：
- ❌ "我想要一个数据仪表盘，用来监控关键业务指标"
- ✅ "数据仪表盘 — 展示KPI指标卡片、趋势图和数据表格的看板页面"

Agent 看到的是用户浏览了某个模板，而不是用户已经决定了要什么。

**涉及文件**: `lib/a2ui/templates.ts`（12 个 prompt + 12 个 description 全部重写）

---

### 9. 模板卡片视觉效果单调

**现象**: 模板图标、文字说明缺乏个性。

**修复**:
- 12 个描述文案全部重写为有画面感的短句（如「一眼看懂业务全貌，KPI、趋势、明细三合一」）
- 图标尺寸升级（48px + 渐变底色 + 微阴影）
- 分类标签改为渐变背景 + 蓝色边框

**涉及文件**: `lib/a2ui/templates.ts`、`components/welcome/TemplateCard.tsx`

---

### 10. 风格选择完全不生效

**现象**: 用户选择「深色专业风」后，生成的界面仍是默认蓝色。

**根因**: system prompt 只有抽象的文字描述（「深色专业风 = #0f172a」），Agent 无法将描述转换为每个组件的实际属性。

**修复**: system prompt 新增完整 JSON 示例对比——同一页面在两种风格下的所有组件属性差异。8 个关键属性（Column bg、Text color、Card bg/border、Statistic/Chart、Table header、Button、Tag）每种风格都有明确色值映射表。

**涉及文件**: `lib/a2ui/prompts/system.ts`

---

### 11. 生成区操作按钮重复 + 无效

**现象**: 生成的界面中有 QuickActionRow [满意, 修改配色...]，底部又有一组相同的按钮。且部分按钮点击无反应。

**根因**: system prompt 要求 Agent 嵌入按钮 → Agent 在 A2UI 中生成了按钮 → CenterPanel 又渲染了一组 → 两套按钮。按钮回调中 agent 引用可能已失效。

**修复**:
- 删除 system prompt 中的「生成后嵌入操作」规则
- CenterPanel 按钮仅在 `!isAgentThinking` 时显示
- 新增 `agentRef` / `copilotkitRef` 缓存 + loading 状态防重复点击
- 按钮回调加 `agent` 不可用时的错误提示

**涉及文件**: `lib/a2ui/prompts/system.ts`、`components/layout/CenterPanel.tsx`

---

### 12. 用户消息无响应 + 缺少错误可见性

**现象**: 用户发消息后没有任何回复，不知道发生了什么。

**修复**:
- `LeftPanel.tsx` 加 2 分钟超时保护，超时后显示错误 + 写入 `agentError`
- antd `message.xxx()` 静态方法改为 `App.useApp()` hook 方式
- DebugPanel 新增「CopilotKit 状态」tab：LLM Provider、Frontend Tools、Backend Tools、Search APIs 状态一目了然
- `save_user_info` 前端工具：Agent 检测到用户个人信息（城市、风格、职位等）时自动保存到个人中心

**涉及文件**: `components/layout/LeftPanel.tsx`、`components/debug/DebugPanel.tsx`、`components/chat/FrontendToolsProvider.tsx`

---

## 新增功能

### 个人中心 `/profile`
- 点击右上角头像 → 「个人中心」进入
- 17 个预设字段（姓名、职位、公司、教育、技能等）+ 自定义字段
- Agent 通过 `save_user_info` 工具自动保存对话中检测到的用户信息
- 数据存在 localStorage，不上传服务器

**涉及文件**: `app/profile/page.tsx`（新建）、`components/common/AppHeader.tsx`、`hooks/useUserPreferences.ts`

---

## 解决方案汇总

| # | 问题 | 根因 | 修复方式 | 涉及文件 |
|---|------|------|---------|---------|
| 1 | layout-router 崩溃 | pnpm 严格隔离 | node-linker=hoisted | `.npmrc` |
| 2 | API 500 | Prisma Client 未生成 | prisma generate | — |
| 3 | 控制台 401 | 模块级 eager fetch | useEffect 中 session-gated fetch | stores/app.ts, page.tsx |
| 4 | FK 约束违反 | 用户不存在于 DB | ensureUser() + API 兜底创建 | auth.ts, route.ts |
| 5 | 搜索不可用 | DeepSeek 工具调用不兼容 | 切换到 qwen-plus-latest | .env |
| 6 | 图片不可用 | Pexels 未配置 | 配置 key + 移除 LoremFlickr | .env, webSearch.ts |
| 7 | antd 警告 | React 19 不兼容 | @ant-design/v5-patch-for-react-19 | layout.tsx |
| 8 | 模板设场景 | prompt 以"我想要"开头 | 改为中性功能描述 | templates.ts |
| 9 | 卡片单调 | 描述公式化 | 12 个描述 + 图标升级 | templates.ts, TemplateCard.tsx |
| 10 | 风格不生效 | 抽象描述 → 无法映射组件属性 | JSON 示例 + 色值映射表 | system.ts |
| 11 | 按钮重复/无效 | Agent 生成 + 系统渲染 | 删除 Agent 按钮 + 缓存 agent 引用 | system.ts, CenterPanel.tsx |
| 12 | 消息无响应 | 无超时/无错误展示 | 2min 超时 + 错误可见 + CK 状态面板 | LeftPanel.tsx, DebugPanel.tsx |

---

## 关键架构决策

1. **LLM 选型**：非推理模型（qwen-plus-latest）> 推理模型（qwen3.7-plus），原因是响应速度和工具调用稳定性
2. **图片搜索**：Pexels 免费 API > AI 生成（速度）> LoremFlickr（质量差，已弃用）
3. **模板设计**：中性功能描述 > 第一人称需求表达，Agent 负责追问而非直接生成
4. **用户数据**：需要用户信息的页面（简历/主页）→ Agent 追问，不搜索；需要外部数据的页面（仪表盘/产品页）→ 搜索
5. **记忆**：仅存储非敏感偏好（风格/城市），不存储 PII（个人身份信息）

---

## 从 Round 1 到 Round 5 的趋势

```
Round 1: 基础功能（搜索能否跑通、按钮能否点击）
    ↓
Round 2: 网络诊断（搜索为什么不通？中国网络限制）
    ↓
Round 3: 交互逻辑（切换对话、错误处理、超时反馈）
    ↓
Round 4: 内容质量（信息密度、布局规范、色彩多样性）
    ↓
Round 5: 全链路稳定性 + 用户体验（pnpm 隔离、LLM 兼容、模板设计、风格生效、错误可见）
```

Round 5 的特点是：不是新增功能，而是修复基础设施层面的问题——让已有的功能真正可用。
