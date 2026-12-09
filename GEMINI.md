# GEMINI.md - Project Agent Guidelines

本文件为 Antigravity / Gemini Agent 专用约束入口，完整规则继承并执行 [AGENTS.md](./AGENTS.md)。

---

## 关键指令摘要 (Quick Reference)

1. **干活时边做边说**：动手前一句话说要做什么；之后不用每步都说，有新发现、换方向、卡住，或者连着干了四五步时再说一句，沉默不行。
2. **四端开发优先级（强制顺序）**：所有功能、修复与调整默认按 **① Web 端优先 (`src/` & `shared/`) → ② 同步 Mod (`oni-mod/`) → ③ 同步小程序手机端 (`src/components/mobile/` + `MiniApp.tsx` mobile) → ④ 同步小程序 PC 端 (`MiniApp.tsx` desktop)** 依次推进并完成对应构建/测试门禁。
3. **单一数据源（SSOT）**：修改配方/实体/图标后统一运行 `npm run export:catalog` 同步全端，禁止手改下游同步产物，禁止在 `heybox-miniapp/` 使用符号链接。
4. **收尾汇报**：交付时按四端列出改动与验证状态；如有架构、契约或命令变更，同步更新相关说明文档。

> 详细规范、改动对照表与标准操作规程 (SOP) 见 [AGENTS.md](./AGENTS.md)。
