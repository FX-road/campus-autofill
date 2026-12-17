# 参与贡献

欢迎提交 Issue 和 Pull Request：补充招聘系统字段规则、修复填充问题、完善文档都很有帮助。

## 开发环境

- Node.js 18+（测试脚本使用内置 `fetch` 和 `WebSocket`，建议 Node 22+）
- Edge 或 Chrome（端到端测试需要本机浏览器；`run-test.mjs` 默认找 Windows 版 Edge，可用环境变量 `EDGE_PATH` 指定浏览器路径）
- 无需构建步骤，扩展是原生 Manifest V3 静态文件

加载扩展：浏览器扩展管理页 → 开发者模式 → 加载已解压的扩展程序 → 选 `extension/`。

## 本地测试

```powershell
node test/match-cases.mjs
node test/run-test.mjs
node scripts/validate-profile.mjs extension/profile.example.json
```

- `match-cases.mjs`：字段词典回归，不需要浏览器
- `run-test.mjs`：用无头浏览器加载扩展，对 `test/fixture.html` 做三轮填充（首次填充 / 跳过已有内容 / 强制覆盖）

## 提交字段规则

1. 优先给一个真实的字段标签例子，说明它所在的招聘系统与页面（可脱敏）。
2. 新规则加到 `extension/matcher.js` 的 `DEFS`，并同步在 `test/match-cases.mjs` 里加一条用例。
3. 改完重跑上面三个命令，确认全部通过。
4. 更新 `skill/references/profile-schema.md`（若新增了资料字段，同时更新 `extension/profile-schema.js`、`extension/profile.example.json`）。

## 提交代码

- 不要提交个人资料：`extension/profile.local.json`、导出的资料 JSON、简历文件都已被 `.gitignore` 忽略，保持这样。
- 提交前检查 `git status` 和 `git diff --staged`，确认没有手机号、邮箱、真实姓名等个人信息。
- 一个 PR 聚焦一件事；描述里写清楚问题、改动和测试结果。

## 报告问题

请附上：

- 浏览器与扩展版本
- 招聘系统页面（可脱敏）
- 点「扫描当前页字段」后的未识别字段列表（去掉个人值）
