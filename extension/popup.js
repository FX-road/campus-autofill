/* 扩展弹窗：资料概览 + 填充/扫描当前页 */
(() => {
  'use strict';
  const SCHEMA = window.CAF_SCHEMA;
  const $ = (id) => document.getElementById(id);
  const state = { profile: SCHEMA.emptyProfile(), settings: { overwrite: false } };

  const storageGet = (keys) => new Promise((resolve, reject) => {
    chrome.storage.local.get(keys, (res) => { if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message)); else resolve(res || {}); });
  });
  const storageSet = (obj) => new Promise((resolve, reject) => {
    chrome.storage.local.set(obj, () => { if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message)); else resolve(); });
  });

  function setStatus(text, kind = '') {
    const el = $('status');
    el.textContent = text;
    el.className = 'status' + (kind ? ' ' + kind : '');
  }

  function renderSummary() {
    const p = state.profile;
    const name = p.basic?.name || '';
    const phone = p.basic?.phone || '';
    const email = p.basic?.email || '';
    $('pName').textContent = name || '尚未配置资料';
    const parts = [];
    if (phone) parts.push(phone);
    if (email) parts.push(email);
    $('pMeta').textContent = parts.length
      ? parts.join(' · ') + `\n教育 ${p.educations.length} · 实习 ${p.internships.length} · 项目 ${p.projects.length} · 自定义 ${p.custom.length}`
      : '点击下方「资料管理」填写或导入 JSON 资料包';
  }

  async function getActiveTab() {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    return tabs && tabs[0];
  }

  function unsupported(tab) {
    const url = (tab && tab.url) || '';
    // 取不到 tab.url（权限不足或特殊页面）时不拦截，直接尝试发消息；只有明确是浏览器内置页才提示
    if (!url) return false;
    return !/^(https?|file):/i.test(url);
  }

  function summarizeReport(report) {
    const unrec = report.fields.filter(f => f.status === 'unmatched');
    const empty = report.fields.filter(f => f.status === 'empty');
    const matched = report.fields.filter(f => f.status === 'matched');
    return { unrec, empty, matched };
  }

  async function doFill() {
    const tab = await getActiveTab();
    if (!tab || unsupported(tab)) return setStatus('当前页面不支持填充，请切换到网申网页或刷新页面后重试。', 'err');
    setStatus('正在填充…');
    try {
      const res = await chrome.tabs.sendMessage(tab.id, { type: 'CAF_FILL', profile: state.profile, options: { overwrite: state.settings.overwrite } });
      if (!res || !res.ok) return setStatus('填充失败：' + (res?.error || '页面脚本未响应，试试刷新页面'), 'err');
      const r = res.report;
      const manual = r.manual;
      const extra = manual ? `，需手动 ${manual} 项` : '';
      setStatus(`已发送到页面：填充 ${r.filled} 项，跳过 ${r.skipped} 项${extra}。如页面有内嵌框架，请查看页面内的提示；提交前请逐项检查。`, r.filled ? 'ok' : 'err');
    } catch (err) {
      setStatus('填充失败：页面脚本未响应。请刷新网申页面后重试，或确认扩展已启用。', 'err');
    }
  }

  async function doScan() {
    const tab = await getActiveTab();
    if (!tab || unsupported(tab)) return setStatus('当前页面不支持扫描。', 'err');
    setStatus('正在扫描字段…');
    try {
      const res = await chrome.tabs.sendMessage(tab.id, { type: 'CAF_SCAN', profile: state.profile });
      if (!res || !res.ok) return setStatus('扫描失败：' + (res?.error || '页面脚本未响应'), 'err');
      const r = res.report;
      const { unrec, empty, matched } = summarizeReport(r);
      setStatus(`扫描完成：共 ${r.total} 个控件，已匹配 ${matched.length}，未识别 ${unrec.length}，资料为空 ${empty.length}。`);
      const body = $('diagBody');
      body.innerHTML = '';
      const addRow = (tag, text) => {
        const row = document.createElement('div');
        row.className = 'row';
        const t = document.createElement('span');
        t.className = 'tag';
        t.textContent = tag;
        row.appendChild(t);
        row.appendChild(document.createTextNode(text));
        body.appendChild(row);
      };
      for (const f of unrec.slice(0, 30)) addRow(f.kind, f.label || '(无标签)');
      for (const f of empty.slice(0, 10)) addRow('空资料', (f.label || '(无标签)') + ' → ' + (f.key || ''));
      if (!unrec.length && !empty.length) {
        const d = document.createElement('div');
        d.className = 'empty';
        d.textContent = '全部字段已识别且有资料可填。';
        body.appendChild(d);
      }
      $('diag').hidden = false;
    } catch (err) {
      setStatus('页面脚本未响应：刷新网申页面后重试，或确认扩展已启用。', 'err');
    }
  }

  async function init() {
    try {
      const res = await storageGet(['caf_profile', 'caf_settings']);
      const prof = window.CAF_SEED ? await window.CAF_SEED.loadIfEmpty(res.caf_profile) : res.caf_profile;
      state.profile = SCHEMA.normalizeProfile(prof);
      state.settings = { overwrite: !!res.caf_settings?.overwrite };
    } catch { /* keep defaults */ }
    $('overwrite').checked = !!state.settings.overwrite;
    renderSummary();

    $('overwrite').addEventListener('change', async (e) => {
      state.settings.overwrite = e.target.checked;
      try { await storageSet({ caf_settings: state.settings }); } catch { /* ignore */ }
    });
    $('btnFill').addEventListener('click', () => { doFill(); });
    $('btnScan').addEventListener('click', () => { doScan(); });
    $('btnOptions').addEventListener('click', () => { chrome.runtime.openOptionsPage(); });
    $('diagClose').addEventListener('click', () => { $('diag').hidden = true; });
  }

  init();
})();
