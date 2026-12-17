---
name: campus-autofill
description: "校招网申自动填充：把简历里的个人信息、教育经历、实习/工作经历、项目经历、校园经历、获奖、技能与开放题答案整理成一份本地资料 JSON，用本机浏览器扩展在招聘网申页一键填充重复字段。支持多行经历按行对应、自定义字段映射、字段扫描诊断，永不自动提交。"
whenToUse: "用户提到校招/秋招/春招网申、招聘系统反复填个人信息、一键填表、简历自动填入网页、把简历整理成网申资料、北森/Moka/用友大易/智联/前程无忧/猎聘等网申表单自动填充时使用。"
---

# 校招网申自动填充（campus-autofill）

工具本体是一个本地浏览器扩展（Edge/Chrome Manifest V3）＋资料 JSON，资料只存在浏览器本地 `chrome.storage.local`，不联网、不自动提交。

## 1. 定位项目

技能随仓库提供。项目根是包含 `extension/manifest.json` 的目录；若当前工作区里有 `<workspace>/campus-autofill/extension/manifest.json`，项目根就是 `<workspace>/campus-autofill`，否则用 glob 搜索 `**/campus-autofill/extension/manifest.json`，项目根 = `extension/` 的上级目录。下称 `<PROJECT>`。

扩展目录：`<PROJECT>/extension`（加载已解压扩展时选它）。

## 2. 场景 A：用户要把简历变成网申资料

1. 读取用户指定或工作区里最匹配目标岗位的简历（PDF/docx/md 等）。只看简历里的事实：
   - 不编造 GPA、排名、日期、奖项、证件号；没有的字段留空字符串 `""`。
   - 教育经历按「最高/最高在读学历在前」排，其余按时间倒序；`startDate`/`endDate` 用 `YYYY-MM`，出生日期用 `YYYY-MM-DD`。简历只给出年份/届别时只写年份，不编月份。
   - 实习、项目、校园、获奖的数组顺序 = 目标网申页面第 1 行、第 2 行……的顺序（页面通常按时间倒序）。用户没说就用时间倒序。
   - 描述写得可复用：项目/实习经历 1–3 句，突出职责、技术、结果；不要照抄整页简历。
   - 多版本简历时，优先用目标岗位最匹配的一份，并在回复里说明用了哪份；不要跨简历拼凑互相矛盾的信息。
2. 按 `references/profile-schema.md` 生成 `<workspace>/campus-autofill-profile.json`。
3. 校验：`node "<PROJECT>/scripts/validate-profile.mjs" <workspace>/campus-autofill-profile.json`，修掉「错误」级别的项。
   可选：把同一 JSON 复制为 `<PROJECT>/extension/profile.local.json` 作为扩展首次安装/启动时的种子资料（该文件已被 `.gitignore` 忽略，不要提交或外发；已有本地资料不会被覆盖，需在资料管理页导入新 JSON）。
4. 告诉用户导入步骤（三行以内）：
   - 浏览器扩展已加载后，点工具栏「校招网申自动填充」→「资料管理」→「导入 JSON」→ 选 `campus-autofill-profile.json`（或在管理页导入）。
   - 扩展尚未加载时，先按场景 C 安装。
   - 刷新网申页面 → 点「一键填充当前页面」或页面右下角「网申填充」。
5. 资料 JSON 含个人信息：只写本地工作区，不提交 git、不外发。

## 3. 场景 B：用户要在某个网申页面填充

1. 指导用户：在网申页面点扩展图标 →「一键填充当前页面」；或页面右下角「网申填充」。
2. 默认跳过已有内容；要重写时勾选弹窗里的「覆盖页面里已有内容的字段」。
3. 重复经历（教育/实习/项目/校园/获奖）：先让用户在页面上用「添加一条/+ 新增」把行数点够，再点填充；第 N 行取资料数组第 N 条。多步表单每步点一次。
4. 填不上时：点「扫描当前页字段」/页面内「扫描字段」，把未识别标签写入「资料管理 → 自定义字段」（label 填页面标签原文，value 填值）；或让用户把诊断列表贴回来，由你直接改资料 JSON 的 `custom`。
5. 提醒检查后由用户在招聘系统里手动提交；附件上传、授权/承诺勾选、验证码、只读日期/级联控件按扩展提示手动处理。

## 4. 场景 C：安装 / 重装扩展

1. Edge：`edge://extensions/` → 打开「开发人员模式」→「加载解压缩的扩展」→ 选 `<PROJECT>/extension`。Chrome 同理用 `chrome://extensions/`。
2. 固定扩展图标；**刷新已打开的网申页面**。
3. 扩展权限为 `storage` 与 `activeTab`；内容脚本注入所有网站用于页面填充，后台 service worker 只负责从本地 `profile.local.json` 写入初始资料（无网络请求、无远程服务器）。

## 5. 场景 D：扩展对某个招聘系统识别不好

1. 优先在资料「自定义字段」补 `{label, value}`；标签匹配为「等于或包含（≥2 字）」。
2. 批量规则：编辑 `<PROJECT>/extension/matcher.js` 的 `DEFS`（每项 `{key, exact, contains, exclude}`，`contains` 支持 `re:` 前缀正则；`key` 以 `@` 开头的上下文模板交给 `content.js` 解析，别乱改）。可参考已有项的模式。
3. 改完在扩展管理页点刷新按钮 → 刷新网申页面。
4. 回归测试（在 `<PROJECT>` 下）：
   - `node test/match-cases.mjs`
   - `node test/run-test.mjs`（无头 Edge/Chrome；可用 `EDGE_PATH` 指定浏览器路径）
   - 改了资料结构/示例：`node scripts/validate-profile.mjs extension/profile.example.json`
5. 结构性变更（新增字段）要同时改 `extension/profile-schema.js`、`extension/matcher.js`（如有新标签）、`extension/profile.example.json` 和本文的 `references/profile-schema.md`。

## 6. 边界

- 扩展和本 Skill 都不自动点击提交按钮，不绕过登录/验证码。
- 授权、承诺、声明、「我已阅读并同意」类复选框不会被自动勾选；附件不被自动上传。
- 修改浏览器已有资料/站点数据时保持最小改动；不要删除用户的资料 JSON 或导出的备份。
