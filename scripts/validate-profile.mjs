// 校验网申资料 JSON，并给出缺失项提示
// 用法: node campus-autofill/scripts/validate-profile.mjs <profile.json>
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const schemaCode = fs.readFileSync(path.resolve(__dirname, '../extension/profile-schema.js'), 'utf8');
const sandbox = { window: {} };
vm.createContext(sandbox);
vm.runInContext(schemaCode, sandbox);
const SCHEMA = sandbox.window.CAF_SCHEMA;

const file = process.argv[2];
if (!file) {
  console.error('用法: node validate-profile.mjs <profile.json>');
  process.exit(2);
}

let raw;
try {
  raw = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
} catch (err) {
  console.error('JSON 解析失败: ' + err.message);
  process.exit(1);
}

const p = SCHEMA.normalizeProfile(raw);
const errors = [];
const warns = [];

const b = p.basic;
if (!b.name) errors.push('缺少姓名（basic.name）');
if (!b.phone && !b.email) errors.push('手机号和邮箱至少填一个');
if (!b.phone) warns.push('缺少手机号（basic.phone）');
if (!b.email) warns.push('缺少邮箱（basic.email）');
if (!b.gender) warns.push('缺少性别（basic.gender）');
if (!b.birthDate) warns.push('缺少出生日期（basic.birthDate）');
if (!b.politicalStatus) warns.push('缺少政治面貌（basic.politicalStatus）');

if (!p.educations.length) warns.push('没有教育经历（educations）');
else {
  const e = p.educations[0];
  if (!e.school) warns.push('教育经历[0] 缺少学校');
  if (!e.major) warns.push('教育经历[0] 缺少专业');
  if (!e.degree) warns.push('教育经历[0] 缺少学历');
  if (!e.startDate) warns.push('教育经历[0] 缺少开始时间');
  if (!e.endDate) warns.push('教育经历[0] 缺少结束时间');
}

const dateRe = /^\d{4}([-./]\d{1,2})?$/;
const checkDates = (label, item, idx) => {
  for (const f of ['startDate', 'endDate']) {
    if (item[f] && !dateRe.test(String(item[f]).trim())) warns.push(`${label}[${idx}].${f} 不是 2021-09 这类年月格式: ${item[f]}`);
  }
  if (item.startDate && item.endDate && dateRe.test(String(item.startDate)) && dateRe.test(String(item.endDate))) {
    const norm = (s) => String(s).replace(/[./]/g, '-').split('-').map(x => x.padStart(2, '0')).join('-');
    if (norm(item.startDate) > norm(item.endDate)) errors.push(`${label}[${idx}] 开始时间晚于结束时间`);
  }
};
for (const col of ['educations', 'internships', 'projects', 'campus']) {
  p[col].forEach((item, i) => checkDates(col, item, i));
}
p.awards.forEach((a, i) => { if (a.date && !dateRe.test(String(a.date).trim())) warns.push(`awards[${i}].date 不是年月格式: ${a.date}`); });

const seenCustom = new Map();
for (const c of p.custom) {
  if (!c.label.trim()) errors.push('自定义字段存在空标签');
  if (seenCustom.has(c.label.trim())) warns.push('自定义字段标签重复: ' + c.label.trim());
  seenCustom.set(c.label.trim(), true);
}
for (const k of ['name', 'phone', 'email']) {
  if (b[k] && /\d{8,}/.test(b[k]) && k === 'email') warns.push('邮箱看起来包含长数字串，请确认');
}

const filled = (obj) => Object.values(obj).some(v => String(v).trim());
const counts = {
  basicFilled: filled(b) ? Object.values(b).filter(v => String(v).trim()).length : 0,
  jobFilled: filled(p.job) ? Object.values(p.job).filter(v => String(v).trim()).length : 0,
  educations: p.educations.length,
  internships: p.internships.length,
  projects: p.projects.length,
  campus: p.campus.length,
  awards: p.awards.length,
  custom: p.custom.length
};

console.log(JSON.stringify(counts, null, 2));
for (const w of warns) console.log('提示: ' + w);
for (const e of errors) console.log('错误: ' + e);
if (errors.length) {
  console.log(`校验未通过：${errors.length} 个错误，${warns.length} 个提示`);
  process.exit(1);
}
console.log(`校验通过（${warns.length} 个提示）。资料可导入扩展使用。`);
