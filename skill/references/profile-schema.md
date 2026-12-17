# 网申资料 JSON 结构（campus-autofill）

资料文件保存在浏览器 `chrome.storage.local` 的 `caf_profile` 键下；导入/导出的是同结构 JSON。
`version` 固定 `1`。所有值都是字符串；没有的字段写 `""`。

## 顶层

| 键 | 类型 | 说明 |
|---|---|---|
| `version` | number | 固定 `1` |
| `basic` | object | 基本信息 |
| `job` | object | 求职意向 |
| `educations` | array | 教育经历，第一项 = 页面第一行，最高学历在前 |
| `internships` | array | 实习 / 工作经历，页面顺序 |
| `projects` | array | 项目经历，页面顺序 |
| `campus` | array | 校园经历 / 社团，页面顺序 |
| `awards` | array | 荣誉奖项，页面顺序 |
| `skills` | object | 技能与开放题素材 |
| `custom` | array | 自定义字段 `{label, value}` |

## basic

`name` 姓名 · `gender` 性别（男/女）· `birthDate` 出生日期 · `phone` 手机号 · `email` 邮箱 · `idCard` 身份证号 · `politicalStatus` 政治面貌 · `ethnicity` 民族 · `nativePlace` 籍贯 · `studentOrigin` 生源地 · `hukou` 户籍所在地 · `hukouType` 户口性质 · `address` 通讯地址 · `currentCity` 现居城市 · `height` 身高 · `weight` 体重 · `wechat` 微信号 · `qq` QQ号 · `emergencyContact` 紧急联系人 · `emergencyPhone` 紧急联系人电话 · `emergencyRelation` 与紧急联系人关系 · `maritalStatus` 婚姻状况 · `healthStatus` 健康状况 · `nationality` 国籍

## job

`intention` 意向岗位 · `expectedCity` 期望城市（多个用逗号分隔）· `expectedSalary` 期望薪资 · `availableTime` 可到岗时间 · `internshipDuration` 可实习时长 · `internDays` 每周可实习天数 · `acceptAdjust` 是否服从调剂（是/否）· `channel` 招聘信息来源 · `referral` 内推人/推荐码 · `travel` 是否接受出差 · `relocate` 是否接受外派/异地工作

## educations[]（教育经历）

`school` 学校 · `major` 专业 · `degree` 学历/学位（本科/硕士/博士/大专/…）· `startDate` 开始时间 · `endDate` 结束时间 · `gpa` GPA/成绩 · `rank` 专业排名 · `fullTime` 学习形式（全日制/非全日制）· `city` 学校所在地 · `courses` 主修课程

## internships[]（实习 / 工作经历）

`company` 公司/单位 · `department` 部门 · `position` 岗位/职位 · `companyType` 公司性质/类型 · `industry` 所属行业 · `city` 工作地点 · `startDate` 开始时间 · `endDate` 结束时间 · `description` 工作内容/职责

## projects[]（项目经历）

`name` 项目名称 · `role` 担任角色 · `tech` 技术栈 · `link` 项目链接 · `startDate` 开始时间 · `endDate` 结束时间 · `description` 项目描述/职责

## campus[]（校园经历）

`organization` 组织/社团 · `role` 担任职务 · `startDate` 开始时间 · `endDate` 结束时间 · `description` 经历描述

## awards[]（荣誉奖项）

`name` 奖项名称 · `date` 获奖时间 · `level` 级别（国家级/省级/校级/院级）· `description` 奖项说明

## skills

`languages` 外语/英语水平（如 CET-4 560）· `certificates` 证书 · `skills` 专业技能 · `hobbies` 兴趣爱好 · `selfIntro` 自我评价 · `careerPlan` 职业规划 · `motivation` 求职动机/应聘理由

## custom[]

```json
[ { "label": "是否接受夜班", "value": "否" } ]
```

`label` = 页面上的字段标签原文（或它的一部分，≥2 字）；匹配规则：完全相等或页面标签包含该文本。自定义规则优先级高于内置词典，适合处理词典覆盖不到的字段。`value` 为空的 custom 项不生效。

## 日期格式

- 出生日期：`2003-05-01`（`YYYY-MM-DD`）
- 经历起止 / 获奖：`2023-09`（`YYYY-MM`）；有具体日期用 `YYYY-MM-DD`
- 填充时按控件类型自动适配：`input[type=date]` → `YYYY-MM-DD`，`input[type=month]` → `YYYY-MM`，文本控件按 placeholder 里的 `YYYY.MM`、`YYYY/MM`、`YYYY年MM月` 等格式输出；其余原样写入。

## 最小示例

```json
{
  "version": 1,
  "basic": { "name": "张三", "gender": "男", "birthDate": "2003-05-01", "phone": "13800000000", "email": "zhangsan@example.com" },
  "job": { "intention": "Java 后端开发", "expectedCity": "郑州,北京", "acceptAdjust": "是" },
  "educations": [
    { "school": "示例大学", "major": "计算机科学与技术", "degree": "本科", "startDate": "2023-09", "endDate": "2027-06", "fullTime": "全日制" }
  ],
  "internships": [
    { "company": "示例科技有限公司", "position": "Java 开发实习生", "startDate": "2025-07", "endDate": "2025-09", "description": "参与订单服务接口开发。" }
  ],
  "projects": [
    { "name": "校园二手平台", "role": "后端负责人", "tech": "Spring Boot / MySQL / Redis", "startDate": "2025-03", "endDate": "2025-06", "description": "负责订单模块与缓存优化。" }
  ],
  "campus": [],
  "awards": [],
  "skills": { "languages": "CET-4", "skills": "Java、Spring Boot、MySQL", "selfIntro": "学习能力强，有后端项目经验。" },
  "custom": []
}
```

完整示例见 `<PROJECT>/extension/profile.example.json`。
