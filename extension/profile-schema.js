/* 资料结构：扩展页面（popup/options）与测试脚本共用 */
(() => {
  'use strict';

  const SECTIONS = [
    {
      id: 'basic', title: '基本信息', desc: '最常复用的个人信息',
      fields: [
        ['name', '姓名'], ['gender', '性别', 'select', ['男', '女']],
        ['birthDate', '出生日期', 'text', '格式 2002-05-01'],
        ['phone', '手机号'], ['email', '邮箱'], ['idCard', '身份证号'],
        ['politicalStatus', '政治面貌', 'text', '中共党员 / 共青团员 / 群众'],
        ['ethnicity', '民族'], ['nativePlace', '籍贯'], ['studentOrigin', '生源地'],
        ['hukou', '户籍所在地'],
        ['hukouType', '户口性质', 'select', ['城镇', '农村', '非农业', '农业']],
        ['address', '通讯地址'], ['currentCity', '现居城市'],
        ['height', '身高'], ['weight', '体重'], ['wechat', '微信号'], ['qq', 'QQ号'],
        ['emergencyContact', '紧急联系人'], ['emergencyPhone', '紧急联系人电话'],
        ['emergencyRelation', '与紧急联系人关系'],
        ['maritalStatus', '婚姻状况', 'select', ['未婚', '已婚']],
        ['healthStatus', '健康状况'], ['nationality', '国籍']
      ]
    },
    {
      id: 'job', title: '求职意向', desc: '意向岗位与可到岗安排',
      fields: [
        ['intention', '意向岗位'], ['expectedCity', '期望城市', 'text', '多个用逗号分隔'],
        ['expectedSalary', '期望薪资'], ['availableTime', '可到岗时间', 'text', '如 2027-07'],
        ['internshipDuration', '可实习时长'], ['internDays', '每周可实习天数'],
        ['acceptAdjust', '是否服从调剂', 'select', ['是', '否']],
        ['channel', '招聘信息来源'], ['referral', '内推人 / 推荐码'],
        ['travel', '是否接受出差', 'select', ['是', '否']],
        ['relocate', '是否接受外派 / 异地工作', 'select', ['是', '否']]
      ]
    },
    {
      id: 'educations', title: '教育经历', list: true, desc: '按页面出现顺序排列，第一条对应页面上第一段教育经历；最高学历建议放最前',
      item: [
        ['school', '学校'], ['major', '专业'],
        ['degree', '学历', 'select', ['本科', '硕士', '博士', '大专', '高中', '其他']],
        ['startDate', '开始时间', 'text', '2021-09'], ['endDate', '结束时间', 'text', '2025-06'],
        ['gpa', 'GPA / 成绩'], ['rank', '专业排名'],
        ['fullTime', '学习形式', 'text', '全日制'], ['city', '学校所在地'],
        ['courses', '主修课程', 'textarea']
      ]
    },
    {
      id: 'internships', title: '实习 / 工作经历', list: true,
      item: [
        ['company', '公司 / 单位'], ['department', '部门'], ['position', '岗位 / 职位'],
        ['companyType', '公司性质'], ['industry', '所属行业'], ['city', '工作地点'],
        ['startDate', '开始时间'], ['endDate', '结束时间'],
        ['description', '工作内容', 'textarea']
      ]
    },
    {
      id: 'projects', title: '项目经历', list: true,
      item: [
        ['name', '项目名称'], ['role', '担任角色'], ['tech', '技术栈'],
        ['link', '项目链接'], ['startDate', '开始时间'], ['endDate', '结束时间'],
        ['description', '项目描述', 'textarea']
      ]
    },
    {
      id: 'campus', title: '校园经历', list: true,
      item: [
        ['organization', '组织 / 社团'], ['role', '担任职务'],
        ['startDate', '开始时间'], ['endDate', '结束时间'],
        ['description', '经历描述', 'textarea']
      ]
    },
    {
      id: 'awards', title: '荣誉奖项', list: true,
      item: [
        ['name', '奖项名称'], ['date', '获奖时间'], ['level', '奖项级别'],
        ['description', '奖项说明', 'textarea']
      ]
    },
    {
      id: 'skills', title: '技能与其他', desc: '开放题的复用素材',
      fields: [
        ['languages', '外语 / 英语水平'], ['certificates', '证书'],
        ['skills', '专业技能', 'textarea'], ['hobbies', '兴趣爱好'],
        ['selfIntro', '自我评价', 'textarea'], ['careerPlan', '职业规划', 'textarea'],
        ['motivation', '求职动机 / 应聘理由', 'textarea']
      ]
    },
    {
      id: 'custom', title: '自定义字段', list: true,
      desc: '补充词典覆盖不到的字段：左边填页面上的字段标签原文，右边填要填的值。标签匹配为「完全相等或包含」。',
      item: [
        ['label', '页面字段标签', 'text', '例：是否接受夜班'],
        ['value', '要填入的值', 'text', '例：是']
      ]
    }
  ];

  function emptyProfile() {
    const p = { version: 1 };
    for (const s of SECTIONS) {
      if (s.id === 'custom') { p.custom = []; continue; }
      if (s.list) { p[s.id] = []; continue; }
      p[s.id] = {};
      for (const f of s.fields) p[s.id][f[0]] = '';
    }
    return p;
  }

  function normalizeProfile(input) {
    const base = emptyProfile();
    if (!input || typeof input !== 'object') return base;
    for (const s of SECTIONS) {
      if (s.id === 'custom') {
        if (Array.isArray(input.custom)) {
          base.custom = input.custom.filter(x => x && typeof x === 'object')
            .map(x => ({ label: String(x.label ?? ''), value: String(x.value ?? '') }));
        }
        continue;
      }
      if (s.list) {
        if (Array.isArray(input[s.id])) {
          base[s.id] = input[s.id].filter(x => x && typeof x === 'object').map(x => {
            const item = {};
            for (const f of s.item) item[f[0]] = String(x[f[0]] ?? '');
            return item;
          });
        }
        continue;
      }
      const src = input[s.id] && typeof input[s.id] === 'object' ? input[s.id] : {};
      for (const f of s.fields) base[s.id][f[0]] = String(src[f[0]] ?? '');
    }
    return base;
  }

  window.CAF_SCHEMA = { SECTIONS, emptyProfile, normalizeProfile };
})();
