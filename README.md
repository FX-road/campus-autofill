<p align="center">
  <img src="extension/icons/icon128.png" alt="图标" width="96">
</p>

# 校招网申自动填充

**把简历里反复要填的个人信息、教育经历、实习经历、项目经历、校园经历、奖项、技能与开放题答案保存成一份本地资料，在每个校招网申页面一键填充。只填写，不提交。**

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Manifest V3](https://img.shields.io/badge/Manifest-V3-4285F4)
![Edge / Chrome](https://img.shields.io/badge/browser-Edge%20%7C%20Chrome-36c5f0)
![No Server](https://img.shields.io/badge/server-none-16a34a)

## 特性

- **一次录入，处处复用**：一份本地资料 JSON 覆盖基本信息、教育、实习/工作、项目、校园、获奖、技能与开放题素材
- **只在本机**：资料保存在浏览器 `chrome.storage.local`，没有后端、没有账号、没有网络请求
- **通用表单控件**：文本框、数字框、文本域、日期框、原生下拉、单选框、复选框组、自定义下拉框（Ant Design / Element Plus / iView / Arco）
- **多行经历按行匹配**：页面第 N 行经历取资料数组第 N 条；动态新增行或 DOM 结构不一致时，按字段出现顺序兜底编号，不会把第 0 条重复填进每一行
- **字段诊断**：扫描当前页，列出未识别的字段标签；用「自定义字段」或词典规则补齐
- **默认只填空、不改已有内容**；可选「覆盖已有内容」
- **不自动提交**；附件上传、授权/承诺勾选、验证码留给用户手动处理
- **可选 AI 简历整理**：仓库自带 [DSH Skill](skill/SKILL.md)，可以把简历 PDF/Word 整理成资料包

## 快速开始

### 1. 安装扩展

**Edge**

1. 地址栏打开 `edge://extensions/`，打开「开发人员模式」。
2. 点「加载解压缩的扩展」，选择本项目的 `extension/` 目录。
3. 点工具栏扩展图标旁的固定按钮，固定「校招网申自动填充」。
4. **刷新已打开的网申页面**（内容脚本只对加载后打开的页面生效）。

**Chrome**：`chrome://extensions/` → 开发者模式 → 加载已解压的扩展程序 → 选 `extension/`。

### 2. 配置一次资料

- 点扩展图标 → **资料管理**，逐字段填写（自动保存）。
- 或点 **导入 JSON**，先导入 [`extension/profile.example.json`](extension/profile.example.json) 看效果，再改成自己的。
- 或在「资料管理 → 导出 JSON」备份，换电脑时导入。

> 可选：把资料 JSON 起名为 `extension/profile.local.json`（已在 `.gitignore` 中），扩展会在首次安装/重载且本地资料为空时自动载入它。**该文件含个人信息，不要提交或外发。**

字段结构见 [`extension/profile-schema.js`](extension/profile-schema.js)，核心分区：

| 分区 | 字段 |
|---|---|
| `basic` | name, gender, birthDate, phone, email, idCard, politicalStatus, ethnicity, nativePlace, studentOrigin, hukou, hukouType, address, currentCity, height, weight, wechat, qq, emergencyContact, emergencyPhone, emergencyRelation, maritalStatus, healthStatus, nationality |
| `job` | intention, expectedCity, expectedSalary, availableTime, internshipDuration, internDays, acceptAdjust, channel, referral, travel, relocate |
| `educations[]` | school, major, degree, startDate, endDate, gpa, rank, fullTime, city, courses |
| `internships[]` | company, department, position, companyType, industry, city, startDate, endDate, description |
| `projects[]` | name, role, tech, link, startDate, endDate, description |
| `campus[]` | organization, role, startDate, endDate, description |
| `awards[]` | name, date, level, description |
| `skills` | languages, certificates, skills, hobbies, selfIntro, careerPlan, motivation |
| `custom[]` | `{ label, value }`，页面字段标签 → 要填的值 |

日期统一写成 `2023-09` 或 `2003-05-01`；填充引擎会按控件类型与 placeholder 自动适配页面上的日期格式。只有年份（如 `2027`）时不会代填月份。

### 3. 在网申页面使用

在网申页面点扩展图标：

- **一键填充当前页面**：填充所有能识别且资料非空的字段。默认**跳过已有内容**；勾选「覆盖页面里已有内容」才重写。
- **扫描当前页字段**：列出未被词典识别的字段标签，以及「已识别但资料为空」的字段；照着往资料里补，或加到「自定义字段」。
- 页面右下角也有「网申填充」悬浮按钮，作用相同。

使用建议：

1. 多段经历（教育/实习/项目）：先在页面上把行数点够（「添加一条」「+ 新增」），再点一键填充。第 1 行取数组第 1 条，第 2 行取第 2 条。
2. 表单分多步/多页时，每切一步点一次。
3. 页面在 iframe 里也能填充；交叉来源的 iframe 各自生效，并在该框架内显示提示。
4. 填完请逐项检查，再用招聘系统自己的提交按钮提交。

## 自定义字段与词典规则

- **单个字段**：「资料管理 → 自定义字段」填 `label → value`。页面标签与 label 完全相等或包含它（≥2 字）即命中，优先级高于内置词典。
- **批量规则**：在 [`extension/matcher.js`](extension/matcher.js) 的 `DEFS` 追加 `{key, exact, contains, exclude}`，`contains` 支持 `re:` 前缀正则；`key` 以 `@` 开头的上下文模板由 [`extension/content.js`](extension/content.js) 按标签/区块标题/重复行解析。改完在扩展管理页刷新，再刷新网申页面。

## 可选：用 AI 把简历整理成资料 JSON

仓库自带 DSH Skill（[`skill/SKILL.md`](skill/SKILL.md)）：

```powershell
# 复制到 DSH 用户技能目录（Windows 为 %USERPROFILE%\.dsh\skills）
cp -r skill ~/.dsh/skills/campus-autofill
```

然后在对话里说：

> 用 campus-autofill，把我的简历整理成网申资料 JSON

Agent 会读取简历，生成 `campus-autofill-profile.json` 并用 [`scripts/validate-profile.mjs`](scripts/validate-profile.mjs) 校验；你在扩展「资料管理 → 导入 JSON」导入即可。资料只取自简历事实，缺失字段留空。

## 工作原理

- **标签匹配**：`matcher.js` 用 70 组中英文标签规则匹配字段（如 `手机号码 → basic.phone`、`紧急联系人电话 → basic.emergencyPhone`）；按标签文本、placeholder、name/id 依次兜底。
- **上下文解析**：`开始时间/结束时间/描述/角色/工作地点` 等通用标签，结合标签关键词、所在区块标题、重复行结构判定属于教育/实习/项目/校园/奖项。
- **行序号检测**：优先把拥有相同字段集合的兄弟节点视为多行经历，第 N 行对应资料数组第 N 条；若某一字段的结构化行号缺失/重复（例如动态添加的行、各卡片结构不一致），则对该字段按页面 DOM 顺序重新编号 0、1、2…，避免每行都取第 0 条。
- **事件兼容**：写入值使用原生 setter 并派发 `input` / `change` / `blur` / `focusout`，兼容 React、Vue 等受控组件；自定义下拉尝试点击选项。
- **不提交**：扩展代码里没有任何表单提交、登录、验证码相关逻辑。

## 目录结构

```
.
├── extension/                 # 浏览器扩展（加载这个目录）
│   ├── manifest.json
│   ├── background.js          # 首次安装/启动时把 profile.local.json 写入本地资料
│   ├── matcher.js             # 字段标签词典与匹配
│   ├── content.js             # 页面填充引擎 + 右下角悬浮按钮
│   ├── popup.html/.css/.js    # 扩展弹窗：一键填充 / 扫描
│   ├── options.html/.css/.js  # 资料管理页：编辑 / 导入 / 导出
│   ├── profile-schema.js      # 资料结构定义
│   ├── seed-client.js         # 扩展页面在资料为空时载入种子资料
│   ├── profile.example.json   # 示例资料，可直接导入试用
│   └── icons/
├── skill/                     # 可选 DSH Skill：简历 → 资料 JSON
│   ├── SKILL.md
│   └── references/profile-schema.md
├── scripts/
│   ├── validate-profile.mjs   # 校验资料 JSON
│   └── make-icons.py          # 重新生成图标（纯标准库）
├── test/
│   ├── fixture.html           # 模拟网申表单
│   ├── match-cases.mjs        # 字段词典回归（69 条）
│   └── run-test.mjs           # 无头浏览器端到端测试（首次填充 / 跳过已有 / 强制覆盖）
├── .github/workflows/test.yml
├── CONTRIBUTING.md
├── LICENSE
└── README.md
```

## 测试

```powershell
node test/match-cases.mjs
node test/run-test.mjs
node scripts/validate-profile.mjs extension/profile.example.json
```

- `match-cases.mjs`：字段词典回归，不需要浏览器。
- `run-test.mjs`：用无头 Edge 加载扩展，对 `test/fixture.html` 做三轮填充并校验结果；可用环境变量 `EDGE_PATH` 指定浏览器路径。若 `extension/profile.local.json` 存在，还会校验首次安装种子资料是否自动写入。
- 测试不访问外网，页面由本地临时 HTTP 服务提供。

## 权限与隐私

| 权限 | 用途 |
|---|---|
| `storage` | 只在本地保存 `caf_profile`（资料）与 `caf_settings`（是否覆盖） |
| `activeTab` | 点击扩展图标时读取当前标签页网址，判断是否可填充的网页 |
| 所有站点内容脚本 | 读取页面表单标签并写入本地资料；`chrome://` 等浏览器内置页无法注入 |

- 扩展没有对外 `fetch` / `XMLHttpRequest`、没有远程脚本和统计代码。
- 后台 service worker 只负责本地种子资料（`profile.local.json`）写入 storage。
- 个人信息只在本地：不要提交 `extension/profile.local.json`、导出的资料 JSON 或简历文件。

## 已知限制

- 依靠通用标签匹配 + 结构启发式；富文本、联动下拉、拖拽排序、只读日期选择器等控件可能需手动处理，用扫描 + 自定义字段/词典补充。
- 多行经历优先按「结构一致的兄弟行」判断行号，结构识别不完整时按同名字段的 DOM 顺序兜底；若页面上存在同名的顶层汇总字段，可能导致序号错位，需要扫描核对或手动修正。
- 单字段重复行（如只有一个输入框的卡片）也能识别；结构差异很大的老系统可能把字段识别成第 0 行。
- 文件上传、授权/承诺勾选、验证码、登录由用户手动完成。
- 不绕过登录、验证码或任何反自动化检测；不自动提交表单。

## 贡献

见 [CONTRIBUTING.md](CONTRIBUTING.md)。欢迎补充招聘系统字段规则、提交 Issue 或 PR。

## License

[MIT](LICENSE)
