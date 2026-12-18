// 用无头 Edge 加载扩展并验证 fixture.html 的填充结果
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extDir = path.resolve(__dirname, '../extension');
const EDGE = process.env.EDGE_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const fixtureHtml = fs.readFileSync(path.join(__dirname, 'fixture.html'));

const server = http.createServer((req, res) => {
  if (req.url && req.url.startsWith('/fixture.html')) {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(fixtureHtml);
  } else {
    res.writeHead(404); res.end('not found');
  }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const url = `http://127.0.0.1:${port}/fixture.html`;

let tmpBase = os.tmpdir();
let profileDir;
try {
  profileDir = fs.mkdtempSync(path.join(tmpBase, 'caf-test-'));
} catch {
  tmpBase = path.join(path.resolve(__dirname, '..'), '.test-tmp');
  fs.mkdirSync(tmpBase, { recursive: true });
  profileDir = fs.mkdtempSync(path.join(tmpBase, 'profile-'));
}
const dbgPort = 9300 + Math.floor(Math.random() * 500);

const args = [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  `--user-data-dir=${profileDir}`, `--remote-debugging-port=${dbgPort}`,
  `--load-extension=${extDir}`, `--disable-extensions-except=${extDir}`,
  '--no-sandbox', '--disable-dev-shm-usage',
  '--disable-features=msEdgeFirstRunExperience', url
];
const child = spawn(EDGE, args, { stdio: 'ignore' });
let exitCode = 0;

function killTree() {
  try { execFileSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* ignore */ }
}

async function waitForTarget() {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${dbgPort}/json/list`)).json();
      const page = list.find(t => t.type === 'page' && t.url.includes('fixture.html'));
      if (page) return page;
    } catch { /* retry */ }
    await new Promise(r => setTimeout(r, 300));
  }
  throw new Error('未能获取 Edge 调试目标（无头模式可能未加载扩展）');
}

async function connect(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = () => reject(new Error('CDP ws 连接失败')); });
  let id = 0;
  const pending = new Map();
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const mid = ++id;
    pending.set(mid, (m) => m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result));
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text || 'evaluate error');
    return r.result.value;
  };
  return { evaluate, close: () => ws.close() };
}

const closeAll = () => {
  killTree();
  try { server.close(); } catch { /* ignore */ }
  try { fs.rmSync(profileDir, { recursive: true, force: true, maxRetries: 3 }); } catch { /* ignore */ }
};

try {
  const target = await waitForTarget();
  const cdp = await connect(target.webSocketDebuggerUrl);
  let result = null, result2 = null, result3 = null;
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    const raw = await cdp.evaluate('(window.__testResult && window.__testResult2 && window.__testResult3) ? JSON.stringify([window.__testResult, window.__testResult2, window.__testResult3]) : ""');
    if (raw) { [result, result2, result3] = JSON.parse(raw); break; }
    await new Promise(r => setTimeout(r, 400));
  }
  if (!result) {
    const received = await cdp.evaluate('JSON.stringify(window.__received || [])');
    throw new Error('未收到填充结果，页面收到的消息：' + received + '；检查无头 Edge 是否加载了扩展 content script');
  }
  const snap = result.snapshot;
  const report = result.report;
  const failures = [];
  const expect = (name, actual, expected) => {
    if (JSON.stringify(actual) !== JSON.stringify(expected)) failures.push(`${name}: 期望 ${JSON.stringify(expected)}，实际 ${JSON.stringify(actual)}`);
  };
  expect('姓名', snap.name, '测试同学');
  expect('手机', snap.phone, '13800000001');
  expect('邮箱', snap.email, 'test@example.com');
  expect('出生日期', snap.birth, '2003-05-01');
  expect('性别', snap.gender, 'female');
  expect('政治面貌', snap.political, '共青团员');
  expect('现居城市', snap.city, '郑州');
  expect('通讯地址', snap.address, '郑州市测试路 1 号');
  expect('自定义-夜班', snap.night, '否');
  expect('调剂', snap.adjust, 'yes');
  expect('自我评价', snap.intro, '学习能力强，注重测试与文档。');
  expect('专业技能', snap.skills, 'Java、Spring Boot、MySQL');
  expect('英语水平', snap.english, 'CET-4（560）');
  expect('同意授权保持未勾选', snap.agree, false);
  expect('教育1', snap.edu[0], { school: '示例大学', major: '计算机科学与技术', degree: '本科', start: '2023-09', end: '2027-06' });
  expect('教育2', snap.edu[1], { school: '示例学院', major: '软件技术', degree: '大专', start: '2020-09', end: '2023-06' });
  expect('项目1', snap.proj[0], { pname: '校园二手平台', prole: '后端负责人', ptech: 'Spring Boot / MySQL', pdesc: '负责订单模块设计与缓存优化。', pstart: '2025-03', pend: '2025-06' });
  expect('项目2', snap.proj[1], { pname: '日志分析工具', prole: '个人项目', ptech: 'Python / Flask', pdesc: '统计日志 Top 报错。', pstart: '2024-11', pend: '2024-12' });
  expect('实习1', snap.intern[0], { company: '示例科技有限公司', position: '开发实习生', idesc: '负责接口开发与单元测试。', istart: '2025-07', iend: '2025-09' });
  expect('奖项1', snap.awards[0], { name: '校级一等奖学金', date: '2024-11' });
  expect('奖项2（结构不同的重复行按顺序分配）', snap.awards[1], { name: '优秀学生干部' });

  const consent = (report.fields || []).find(f => f.kind === 'checkbox' && (f.label || '').includes('我已阅读'));
  if (!consent || consent.status !== 'manual') failures.push('授权勾选项应标记为 manual，实际：' + JSON.stringify(consent));
  const fileField = (report.fields || []).find(f => f.kind === 'file');
  if (!fileField || fileField.status !== 'manual') failures.push('附件应标记为 manual，实际：' + JSON.stringify(fileField));

  const firstFilled = report.filled;
  // 第二次默认不覆盖
  if (result2) {
    expect('第二次填空不覆盖姓名', result2.snapshot.name, '测试同学');
    if (result2.report.filled !== 0) failures.push('第二次填充应全部跳过，实际 filled=' + result2.report.filled);
    if (result2.report.skipped !== firstFilled) failures.push(`第二次填充应跳过 ${firstFilled} 项已有内容，实际 skipped=` + result2.report.skipped);
    if (result2.report.manual !== report.manual) failures.push('第二次填充 manual 应为 ' + report.manual + '，实际 ' + result2.report.manual);
  } else failures.push('缺少第二次填充结果');
  // 第三次显式覆盖
  if (result3) {
    expect('第三次覆盖姓名', result3.snapshot.name, '覆盖同学');
    if (result3.report.filled !== firstFilled) failures.push(`第三次覆盖应填 ${firstFilled} 项，实际 filled=` + result3.report.filled);
  } else failures.push('缺少第三次填充结果');

  // 可选验证：若扩展目录存在 profile.local.json，背景脚本应在首次安装时把它写入 caf_profile
  const seedFile = path.join(extDir, 'profile.local.json');
  if (fs.existsSync(seedFile)) {
    try {
      const expected = JSON.parse(fs.readFileSync(seedFile, 'utf8'));
      const list = await (await fetch(`http://127.0.0.1:${dbgPort}/json/list`)).json();
      const workers = list.filter(t => t.type === 'service_worker' && /\/background\.js$/.test(t.url));
      let seeded = null;
      for (const w of workers) {
        const swCdp = await connect(w.webSocketDebuggerUrl);
        try {
          const name = await swCdp.evaluate("(chrome.runtime && chrome.runtime.getManifest) ? chrome.runtime.getManifest().name : ''");
          if (name !== '校招网申自动填充') continue;
          const raw = await swCdp.evaluate("chrome.storage.local.get('caf_profile').then(r => JSON.stringify({ name: r.caf_profile?.basic?.name || '', edu: r.caf_profile?.educations?.length || 0, projects: r.caf_profile?.projects?.length || 0, internships: r.caf_profile?.internships?.length || 0 }))");
          seeded = JSON.parse(raw);
          break;
        } catch { /* 不是本扩展的 worker */ } finally { swCdp.close(); }
      }
      if (!seeded) failures.push('未找到本扩展的 background service worker，种子资料未验证');
      else {
        expect('种子资料姓名', seeded.name || '', expected.basic?.name || '');
        expect('种子资料教育数', seeded.edu, expected.educations?.length || 0);
        expect('种子资料项目数', seeded.projects, expected.projects?.length || 0);
        expect('种子资料实习数', seeded.internships, expected.internships?.length || 0);
      }
    } catch (e) {
      failures.push('种子资料验证出错: ' + (e && e.message || e));
    }
  } else {
    console.log('seed check skipped (extension/profile.local.json not present)');
  }

  console.log(JSON.stringify({
    first: { filled: report.filled, skipped: report.skipped, manual: report.manual, total: report.total },
    second: result2 ? { filled: result2.report.filled, skipped: result2.report.skipped, manual: result2.report.manual } : null,
    third: result3 ? { filled: result3.report.filled, skipped: result3.report.skipped, manual: result3.report.manual } : null
  }, null, 2));
  if (failures.length) {
    console.log('FAILURES:');
    for (const f of failures) console.log(' - ' + f);
    console.log('report:', JSON.stringify(report, null, 2));
    exitCode = 1;
  } else {
    console.log('ALL PASS');
  }
  cdp.close();
} catch (err) {
  console.error('TEST ERROR:', err && err.message || err);
  exitCode = 1;
} finally {
  closeAll();
  process.exit(exitCode);
}
