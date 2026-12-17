// 字段词典回归：检查常见标签会被映射到哪个 key（不需要浏览器）
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const code = fs.readFileSync(path.resolve(__dirname, '../extension/matcher.js'), 'utf8');
const sandbox = { window: {} };
vm.createContext(sandbox);
vm.runInContext(code, sandbox);
const CAF = sandbox.window.CAF;

const cases = [
  ['姓名', 'basic.name'], ['手机号码', 'basic.phone'], ['电子邮箱', 'basic.email'],
  ['性别', 'basic.gender'], ['出生日期', 'basic.birthDate'], ['政治面貌', 'basic.politicalStatus'],
  ['民族', 'basic.ethnicity'], ['籍贯', 'basic.nativePlace'], ['生源地', 'basic.studentOrigin'],
  ['户籍所在地', 'basic.hukou'], ['户口性质', 'basic.hukouType'], ['通讯地址', 'basic.address'],
  ['现居住地', 'basic.currentCity'], ['身份证号码', 'basic.idCard'], ['微信号', 'basic.wechat'],
  ['紧急联系人', 'basic.emergencyContact'], ['紧急联系人电话', 'basic.emergencyPhone'],
  ['与紧急联系人关系', 'basic.emergencyRelation'],
  ['意向岗位', 'job.intention'], ['期望工作地点', 'job.expectedCity'], ['期望薪资', 'job.expectedSalary'],
  ['到岗时间', 'job.availableTime'], ['每周可实习天数', 'job.internDays'], ['可实习时长', 'job.internshipDuration'],
  ['是否服从调剂', 'job.acceptAdjust'], ['招聘信息来源', 'job.channel'], ['内推码', 'job.referral'],
  ['是否接受出差', 'job.travel'],
  ['学校名称', 'educations.school'], ['毕业院校', 'educations.school'], ['专业', 'educations.major'],
  ['学历', 'educations.degree'], ['学位', 'educations.degree'], ['专业排名', 'educations.rank'],
  ['GPA', 'educations.gpa'], ['主修课程', 'educations.courses'], ['学习形式', 'educations.fullTime'],
  ['公司名称', 'internships.company'], ['单位名称', 'internships.company'], ['公司性质', 'internships.companyType'],
  ['所属行业', 'internships.industry'], ['所在部门', 'internships.department'],
  ['项目名称', 'projects.name'], ['技术栈', 'projects.tech'], ['项目链接', 'projects.link'],
  ['社团名称', 'campus.organization'], ['社团职务', 'campus.role'],
  ['奖项名称', 'awards.name'], ['获奖时间', 'awards.date'], ['获奖级别', 'awards.level'],
  ['英语水平', 'skills.languages'], ['证书名称', 'skills.certificates'], ['专业技能', 'skills.skills'],
  ['自我评价', 'skills.selfIntro'], ['兴趣爱好', 'skills.hobbies'], ['职业规划', 'skills.careerPlan'],
  ['求职动机', 'skills.motivation'],
  ['开始时间', '@startDate'], ['结束时间', '@endDate'], ['入学时间', '@startDate'], ['毕业时间', '@endDate'],
  ['岗位', '@rolePosition'], ['担任角色', '@rolePosition'], ['工作内容', '@description'], ['工作描述', '@description'],
  ['项目描述', '@description'], ['项目职责', '@description'], ['工作地点', '@workCity'], ['实习地点', '@workCity']
];

let fail = 0;
for (const [label, expected] of cases) {
  const r = CAF.matchCandidates([{ text: label, source: 'label', weight: 1 }]);
  const actual = r ? r.def.key : null;
  if (actual !== expected) {
    fail++;
    console.log(`FAIL  ${label}  =>  ${actual} (期望 ${expected})`);
  }
}
if (fail) {
  console.log(`\n${fail}/${cases.length} 条未通过`);
  process.exit(1);
}
console.log(`ALL PASS (${cases.length} 条)`);
