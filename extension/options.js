/* 资料管理页面：编辑所有可复用资料，自动保存到 chrome.storage.local */
(() => {
  'use strict';
  const SCHEMA = window.CAF_SCHEMA;
  const $ = (id) => document.getElementById(id);

  let state = SCHEMA.emptyProfile();
  let active = 'basic';
  let saveTimer = null;

  function h(tag, attrs = {}, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'value') el.value = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : v);
    }
    for (const k of kids.flat()) {
      if (k == null || k === false) continue;
      el.appendChild(typeof k === 'string' ? document.createTextNode(k) : k);
    }
    return el;
  }

  function setByPath(path, value) {
    const keys = path.split('.');
    let obj = state;
    for (let i = 0; i < keys.length - 1; i++) obj = obj[keys[i]];
    obj[keys[keys.length - 1]] = value;
    scheduleSave();
  }

  function setStatus(text, ok = true) {
    const el = $('status');
    el.textContent = text;
    el.classList.toggle('flash', ok);
  }

  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { save(false); }, 450);
  }

  async function save(manual) {
    clearTimeout(saveTimer);
    try {
      await chrome.storage.local.set({ caf_profile: state });
      setStatus(manual ? '已保存 ✓' : '已自动保存', true);
      if (manual) setTimeout(() => setStatus('已就绪', true), 1400);
    } catch (err) {
      setStatus('保存失败：' + (err && err.message ? err.message : err), false);
    }
  }

  /* ---------------- 渲染 ---------------- */

  function renderTabs() {
    const nav = $('tabs');
    nav.innerHTML = '';
    for (const s of SCHEMA.SECTIONS) {
      const count = s.list ? String((state[s.id] || []).length) : '';
      const btn = h('button', {
        class: 'tab' + (s.id === active ? ' active' : ''),
        type: 'button',
        onclick: () => {
          if (active === s.id) return;
          save(true);
          active = s.id;
          renderAll();
        }
      }, h('span', { text: s.title }), count ? h('span', { class: 'count', text: count }) : null);
      nav.appendChild(btn);
    }
  }

  function buildControl(field, path, value, opts = {}) {
    const [key, label, type = 'text', hint = ''] = field;
    const id = 'f_' + path.replace(/\./g, '_');
    let input;
    if (type === 'select') {
      input = h('select', { id });
      input.appendChild(h('option', { value: '', text: '（未填）' }));
      for (const opt of (hint || [])) input.appendChild(h('option', { value: opt, text: opt }));
      input.value = value || '';
    } else if (type === 'textarea') {
      input = h('textarea', { id, rows: 4 });
      input.value = value || '';
    } else {
      input = h('input', { id, type: 'text' });
      input.value = value || '';
      input.placeholder = opts.placeholder || hint || '';
    }
    input.addEventListener('input', () => setByPath(path, input.value));
    if (type === 'select') input.addEventListener('change', () => setByPath(path, input.value));
    return h('div', { class: 'field' + (type === 'textarea' ? ' full' : '') },
      h('label', { for: id }, label, (typeof hint === 'string' && hint && type !== 'textarea' && type !== 'select') ? h('span', { class: 'hint', text: hint }) : null),
      input
    );
  }

  function renderFields(s) {
    const grid = h('div', { class: 'grid' });
    for (const f of s.fields) {
      const path = s.id + '.' + f[0];
      grid.appendChild(buildControl(f, path, state[s.id]?.[f[0]] || ''));
    }
    $('content').appendChild(grid);
  }

  function renderList(s) {
    const list = state[s.id] || [];
    if (!list.length) {
      $('content').appendChild(h('div', { class: 'list-empty', text: '还没有条目。点击下方「添加一条」开始填写。' }));
    }
    list.forEach((item, idx) => {
      const grid = h('div', { class: 'grid' });
      for (const f of s.item) {
        const path = `${s.id}.${idx}.${f[0]}`;
        grid.appendChild(buildControl(f, path, item[f[0]] || ''));
      }
      const card = h('div', { class: 'item-card' },
        h('div', { class: 'item-head' },
          h('span', { class: 'idx', text: `第 ${idx + 1} 条` }),
          h('div', { class: 'item-ops' },
            h('button', { class: 'btn small', type: 'button', text: '上移', onclick: () => moveItem(s.id, idx, -1) }),
            h('button', { class: 'btn small', type: 'button', text: '下移', onclick: () => moveItem(s.id, idx, 1) }),
            h('button', { class: 'btn small danger', type: 'button', text: '删除', onclick: () => removeItem(s.id, idx) })
          )
        ),
        grid
      );
      $('content').appendChild(card);
    });
    $('content').appendChild(h('div', { class: 'add-row' },
      h('button', { class: 'btn primary', type: 'button', text: '＋ 添加一条', onclick: () => addItem(s.id) })
    ));
  }

  function addItem(id) {
    const s = SCHEMA.SECTIONS.find(x => x.id === id);
    const item = {};
    for (const f of s.item) item[f[0]] = '';
    state[id].push(item);
    renderAll();
    scheduleSave();
  }

  function removeItem(id, idx) {
    state[id].splice(idx, 1);
    renderAll();
    scheduleSave();
  }

  function moveItem(id, idx, dir) {
    const arr = state[id];
    const j = idx + dir;
    if (j < 0 || j >= arr.length) return;
    [arr[idx], arr[j]] = [arr[j], arr[idx]];
    renderAll();
    scheduleSave();
  }

  function renderContent() {
    const s = SCHEMA.SECTIONS.find(x => x.id === active);
    const box = $('content');
    box.innerHTML = '';
    box.appendChild(h('h2', { text: s.title }));
    if (s.desc) box.appendChild(h('p', { class: 'desc', text: s.desc }));
    if (s.list) renderList(s); else renderFields(s);
  }

  function renderAll() {
    renderTabs();
    renderContent();
  }

  /* ---------------- 导入导出 ---------------- */

  function exportJson() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `校招网申资料-${state.basic?.name || '未命名'}-${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    setStatus('已导出 JSON', true);
  }

  function importJson(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result || ''));
        state = SCHEMA.normalizeProfile(data);
        save(true);
        renderAll();
        setStatus('导入成功，已保存 ✓', true);
      } catch (err) {
        setStatus('导入失败：JSON 格式不正确', false);
      }
    };
    reader.onerror = () => setStatus('导入失败：读取文件出错', false);
    reader.readAsText(file, 'utf-8');
  }

  async function init() {
    try {
      const res = await chrome.storage.local.get(['caf_profile']);
      const prof = window.CAF_SEED ? await window.CAF_SEED.loadIfEmpty(res.caf_profile) : res.caf_profile;
      state = SCHEMA.normalizeProfile(prof);
    } catch { state = SCHEMA.emptyProfile(); }
    renderAll();

    $('btnSave').addEventListener('click', () => save(true));
    $('btnExport').addEventListener('click', exportJson);
    $('btnImport').addEventListener('click', () => $('fileInput').click());
    $('fileInput').addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0];
      if (f) importJson(f);
      e.target.value = '';
    });
    $('btnReset').addEventListener('click', () => {
      if (!confirm('确定清空全部资料？建议先导出备份。')) return;
      state = SCHEMA.emptyProfile();
      save(true);
      renderAll();
    });
  }

  init();
})();
