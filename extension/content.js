/* 校招网申自动填充 - 页面填充引擎
 * 只填写、绝不提交。所有资料仅来自本扩展的 chrome.storage.local 或调用方传入的 JSON。
 */
(() => {
  'use strict';
  const CAF = window.CAF;
  if (!CAF) return;
  if (window.__cafInjected) return;
  window.__cafInjected = true;

  const CONTROL_SEL = [
    'input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="reset"]):not([type="image"]):not([type="password"])',
    'textarea',
    'select',
    '[contenteditable="true"]',
    '[contenteditable=""]',
    '[role="combobox"]'
  ].join(',');

  const LIST_COLS = new Set(['educations', 'internships', 'projects', 'campus', 'awards']);
  const SKIP_INPUT_TYPES = new Set(['range', 'color', 'password', 'file']);
  const DATE_TYPES = new Set(['date', 'month', 'datetime-local', 'time', 'week']);

  const AUTOCOMPLETE_MAP = {
    name: '姓名', 'given-name': '姓名', 'family-name': '姓名', nickname: '姓名',
    tel: '手机', 'tel-national': '手机', email: '邮箱', bday: '出生日期',
    'street-address': '通讯地址', address: '通讯地址', organization: '学校名称',
    'address-level2': '所在城市', 'address-level1': '户籍所在地', sex: '性别'
  };

  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

  /* ---------------- DOM 基础 ---------------- */

  function shortText(node, max = 40) {
    if (!node) return '';
    let t = '';
    try { t = clean(node.innerText || node.textContent || ''); } catch { t = clean(node.textContent || ''); }
    if (!t) return '';
    if (t.length > max) return '';
    if (/^(请选择|请输入|请填写|搜索|select|search)/i.test(t)) return '';
    return t;
  }

  function hasVisibleAssociatedLabel(el) {
    try {
      if (el.labels && el.labels.length) {
        for (const l of el.labels) {
          const r = l.getBoundingClientRect();
          if (r.width > 0 && r.height > 0) return true;
        }
      }
      const wrapping = el.closest('label');
      if (wrapping) {
        const r = wrapping.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) return true;
      }
    } catch { /* ignore */ }
    return false;
  }

  function isUsable(el) {
    if (!el || !el.isConnected) return false;
    if (el.disabled) return false;
    if (el.closest('[hidden],[aria-hidden="true"]')) return false;
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || cs.display === 'none') return false;
      return true;
    }
    return hasVisibleAssociatedLabel(el);
  }

  function isVisibleNode(node) {
    if (!node || !node.getBoundingClientRect) return false;
    const r = node.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    const cs = getComputedStyle(node);
    return cs.visibility !== 'hidden' && cs.display !== 'none';
  }

  function countUsableControls(node) {
    let n = 0;
    for (const c of node.querySelectorAll(CONTROL_SEL)) if (isUsable(c)) n++;
    return n;
  }

  /* ---------------- 标签提取 ---------------- */

  function explicitLabel(el) {
    try {
      if (el.labels && el.labels.length) {
        for (const l of el.labels) {
          const t = shortText(l, 40);
          if (t && !/^(请选择|请输入)/.test(t)) return t;
        }
      }
      if (el.id) {
        const l = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
        if (l) { const t = shortText(l, 40); if (t) return t; }
      }
    } catch { /* ignore */ }
    const aria = el.getAttribute('aria-label');
    if (aria && clean(aria)) return clean(aria).slice(0, 40);
    const alb = el.getAttribute('aria-labelledby');
    if (alb) {
      const t = clean(alb.split(/\s+/).map(id => document.getElementById(id)).filter(Boolean).map(n => n.textContent || '').join(' '));
      if (t && t.length <= 40) return t;
    }
    return '';
  }

  const LABEL_NODE_SEL = 'label,legend,[class*="label" i],[class*="Label"],[class*="title" i],[class*="Title"],th,dt,td';

  function findLabelInContainer(node, el, memberControls) {
    const cands = [...node.querySelectorAll(LABEL_NODE_SEL)].filter(c => {
      if (c.contains(el)) return false;
      if (memberControls && memberControls.some(m => c.contains(m))) return false;
      if (c.querySelector(CONTROL_SEL)) return false;
      if (!isVisibleNode(c)) return false;
      const t = shortText(c, 30);
      return !!t;
    });
    if (!cands.length) return '';
    const before = cands.filter(c => (c.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0);
    const pick = before.length ? before[before.length - 1] : cands[0];
    return shortText(pick, 30);
  }

  function getFieldLabel(el) {
    const direct = explicitLabel(el);
    if (direct) return direct;

    let node = el.parentElement;
    for (let i = 0; i < 6 && node && node !== document.body; i++, node = node.parentElement) {
      if (countUsableControls(node) > 1) break;
      const t = findLabelInContainer(node, el);
      if (t) return t;
    }

    let prev = el.previousElementSibling;
    for (let i = 0; i < 3 && prev; i++, prev = prev.previousElementSibling) {
      if (!prev.querySelector(CONTROL_SEL)) {
        const t = shortText(prev, 30);
        if (t) return t;
      }
    }
    return '';
  }

  function getGroupLabel(els) {
    const first = els[0];
    const roleBox = first.closest('[role="radiogroup"],[role="group"],fieldset');
    if (roleBox) {
      if (roleBox.tagName === 'FIELDSET') {
        const lg = roleBox.querySelector(':scope > legend');
        if (lg) { const t = shortText(lg, 30); if (t) return t; }
      }
      const aria = roleBox.getAttribute('aria-label');
      if (aria) return clean(aria).slice(0, 40);
      const alb = roleBox.getAttribute('aria-labelledby');
      if (alb) {
        const t = clean(alb.split(/\s+/).map(id => document.getElementById(id)).filter(Boolean).map(n => n.textContent || '').join(' '));
        if (t && t.length <= 40) return t;
      }
    }
    let node = first.parentElement;
    for (let i = 0; i < 7 && node && node !== document.body; i++, node = node.parentElement) {
      const t = findLabelInContainer(node, first, els);
      if (t) return t;
    }
    return '';
  }

  function optionText(c) {
    const lab = c.closest('label');
    if (lab) { const t = shortText(lab, 30); if (t) return t; }
    try {
      if (c.id) {
        const l = document.querySelector(`label[for="${CSS.escape(c.id)}"]`);
        if (l) { const t = shortText(l, 30); if (t) return t; }
      }
    } catch { /* ignore */ }
    const aria = c.getAttribute('aria-label');
    if (aria) return clean(aria).slice(0, 30);
    const next = c.nextElementSibling;
    if (next) { const t = shortText(next, 30); if (t) return t; }
    const prev = c.previousElementSibling;
    if (prev) { const t = shortText(prev, 30); if (t) return t; }
    return clean(c.value || '');
  }

  function buildCandidates(el, primaryLabel) {
    const cands = [];
    if (primaryLabel) cands.push({ text: primaryLabel, source: 'label', weight: 1 });
    if (el && el.getAttribute) {
      const ph = el.getAttribute('placeholder') || el.getAttribute('aria-placeholder');
      if (ph) cands.push({ text: ph, source: 'placeholder', weight: 0.85 });
      const ac = el.getAttribute('autocomplete');
      if (ac && AUTOCOMPLETE_MAP[ac]) cands.push({ text: AUTOCOMPLETE_MAP[ac], source: 'autocomplete', weight: 0.82 });
      const name = el.getAttribute('name');
      if (name) cands.push({ text: name, source: 'name', weight: 0.62 });
      if (el.id && el.id !== name) cands.push({ text: el.id, source: 'id', weight: 0.5 });
    }
    return cands;
  }

  /* ---------------- 描述符构建 ---------------- */

  function elemIdFactory() {
    const ids = new WeakMap(); let seq = 0;
    return (el) => { if (!ids.has(el)) ids.set(el, ++seq); return ids.get(el); };
  }

  function buildDescriptors() {
    let controls = [...new Set(document.querySelectorAll(CONTROL_SEL))].filter(isUsable);
    controls = controls.filter(el => !controls.some(o => o !== el && el.contains(o)));

    const descs = [];
    const idOf = elemIdFactory();
    const formSeq = new WeakMap(); let formCounter = 0;
    const formKey = (el) => {
      const f = el.form;
      if (!f) return 'nof';
      if (!formSeq.has(f)) formSeq.set(f, ++formCounter);
      return 'f' + formSeq.get(f);
    };

    const radioMap = new Map();
    const checkboxMap = new Map();
    const checkboxEls = [];

    for (const el of controls) {
      const tag = el.tagName;
      const type = (el.getAttribute('type') || '').toLowerCase();

      if (tag === 'INPUT' && type === 'radio') {
        let key;
        if (el.name) key = 'r|' + formKey(el) + '|' + el.name;
        else {
          const box = el.closest('[role="radiogroup"],fieldset') || el.parentElement;
          key = 'r|box' + idOf(box);
        }
        if (!radioMap.has(key)) radioMap.set(key, []);
        radioMap.get(key).push(el);
        continue;
      }
      if (tag === 'INPUT' && type === 'checkbox') {
        checkboxEls.push(el);
        continue;
      }

      let kind;
      if (tag === 'INPUT' && type === 'file') kind = 'file';
      else if (tag === 'INPUT' && type === 'radio') kind = 'radio';
      else if (tag === 'TEXTAREA') kind = 'textarea';
      else if (tag === 'INPUT' && DATE_TYPES.has(type)) kind = 'date';
      else if (tag === 'INPUT' && SKIP_INPUT_TYPES.has(type)) continue;
      else if (tag === 'INPUT') {
        kind = (el.getAttribute('role') === 'combobox' || el.closest('.ant-select,.el-select,.ivu-select,.arco-select')) ? 'combobox' : 'text';
      } else if (tag === 'SELECT') kind = 'select';
      else if (el.isContentEditable) kind = 'text';
      else if (el.getAttribute('role') === 'combobox') kind = 'combobox';
      else continue;

      const label = getFieldLabel(el);
      descs.push({ kind, el, els: [el], labelPrimary: label, candidates: buildCandidates(el, label) });
    }

    // radio 分组
    for (const els of radioMap.values()) {
      if (!els.length) continue;
      const label = getGroupLabel(els);
      const first = els[0];
      descs.push({
        kind: 'radio', el: first, els, labelPrimary: label,
        candidates: buildCandidates(null, label), options: els.map(r => ({ el: r, text: optionText(r), value: r.value || '' }))
      });
    }

    // checkbox 分组
    for (const el of checkboxEls) {
      let key;
      if (el.name) key = 'c|' + formKey(el) + '|' + el.name;
      else {
        const box = el.closest('.ant-checkbox-group,.el-checkbox-group,.ivu-checkbox-group,.arco-checkbox-group,[role="group"],fieldset') || el.parentElement;
        key = 'c|box' + idOf(box);
      }
      if (!checkboxMap.has(key)) checkboxMap.set(key, []);
      checkboxMap.get(key).push(el);
    }
    for (const els of checkboxMap.values()) {
      if (els.length >= 2) {
        const label = getGroupLabel(els);
        descs.push({
          kind: 'checkboxGroup', el: els[0], els, labelPrimary: label,
          candidates: buildCandidates(null, label), options: els.map(c => ({ el: c, text: optionText(c), value: c.value || '' }))
        });
      } else {
        const el = els[0];
        const label = getFieldLabel(el);
        descs.push({ kind: 'checkbox', el, els: [el], labelPrimary: label, candidates: buildCandidates(el, label), options: [{ el, text: optionText(el), value: el.value || '' }] });
      }
    }

    return descs;
  }

  /* ---------------- 匹配与求值 ---------------- */

  function normLabel(s) { return CAF.norm(s); }

  function matchAll(descs, profile) {
    const custom = (profile && Array.isArray(profile.custom) ? profile.custom : [])
      .filter(x => x && clean(x.label) && clean(x.value) !== '');
    const customNorm = custom.map(c => ({ raw: c, lab: normLabel(c.label) })).filter(c => c.lab);

    for (const d of descs) {
      const cands = (d.candidates || []).filter(c => c && c.text);
      let matchedCustom = null;
      // 1) 精确
      for (const cc of customNorm) {
        if (cands.some(c => normLabel(c.text) === cc.lab)) { matchedCustom = cc; break; }
      }
      // 2) 包含
      if (!matchedCustom) {
        for (const cc of customNorm) {
          if (cc.lab.length >= 2 && cands.some(c => normLabel(c.text).includes(cc.lab))) { matchedCustom = cc; break; }
        }
      }
      if (matchedCustom) {
        d.def = { key: 'custom' };
        d.customValue = matchedCustom.raw.value;
        d.matchSource = 'custom';
        d.matchText = matchedCustom.raw.label;
        continue;
      }
      const r = CAF.matchCandidates(cands);
      if (r) {
        d.def = r.def;
        d.matchSource = r.source;
        d.matchText = r.text;
        d.matchScore = r.score;
      } else {
        d.def = null;
      }
    }
  }

  function categoryFromText(text) {
    const t = clean(text);
    if (!t || t.length > 60) return null;
    if (/项目|课题|科研/.test(t)) return 'projects';
    if (/校园|社团|学生组织|学生干部|学生会|社会实践/.test(t)) return 'campus';
    if (/获奖|奖项|荣誉|奖励|表彰/.test(t)) return 'awards';
    if (/教育|学历|学习经历|就读|入学|毕业|学校|院校/.test(t)) return 'educations';
    if (/实习|工作经历|工作经验|职业经历|任职经历|工作内容|公司|单位/.test(t)) return 'internships';
    return null;
  }

  function headingCandidates(el) {
    const out = [];
    let node = el;
    for (let depth = 0; depth < 9 && node && node !== document.body; depth++, node = node.parentElement) {
      let sib = node.previousElementSibling;
      for (let k = 0; k < 3 && sib; k++, sib = sib.previousElementSibling) {
        if (sib.querySelector && sib.querySelector(CONTROL_SEL)) continue;
        const t = shortText(sib, 50);
        if (t) out.push(t);
      }
      const headingSel = ':scope > h1,:scope > h2,:scope > h3,:scope > h4,:scope > h5,:scope > h6,:scope > legend,:scope > header,:scope > [class*="title" i],:scope > [class*="Title"],:scope > [class*="header" i]';
      let heads = [];
      try { heads = [...node.querySelectorAll(headingSel)]; } catch { heads = []; }
      for (const h of heads.slice(0, 4)) {
        if (h.contains(el) || h.querySelector(CONTROL_SEL)) continue;
        if (!isVisibleNode(h)) continue;
        const t = shortText(h, 50);
        if (t) out.push(t);
      }
    }
    return out;
  }

  function inferCategory(el) {
    for (const t of headingCandidates(el)) {
      const c = categoryFromText(t);
      if (c) return c;
    }
    return null;
  }

  function categoryForDate(label, el) {
    const l = normLabel(label);
    if (/入学|就读|教育|学校|院校|毕业|离校/.test(l)) return 'educations';
    if (/项目|课题|科研/.test(l)) return 'projects';
    if (/校园|社团|学生组织|活动/.test(l)) return 'campus';
    if (/实习|工作|任职|公司|单位|岗位|职位/.test(l)) return 'internships';
    return inferCategory(el);
  }

  function categoryForDescription(label, el) {
    const l = normLabel(label);
    if (/项目|课题|科研/.test(l)) return 'projects';
    if (/校园|社团|学生组织|活动/.test(l)) return 'campus';
    if (/获奖|奖项|荣誉/.test(l)) return 'awards';
    if (/实习|工作|岗位|公司|单位|任职/.test(l)) return 'internships';
    return inferCategory(el);
  }

  function categoryForRole(label, el) {
    const l = normLabel(label);
    if (/项目|课题/.test(l)) return 'projects';
    if (/校园|社团|学生组织|学生干部|学生会|班级/.test(l)) return 'campus';
    if (/实习|工作|任职|公司|单位/.test(l)) return 'internships';
    return inferCategory(el);
  }

  function resolveKey(d, profile) {
    if (d.customValue !== undefined) { d.finalKey = 'custom'; return true; }
    if (!d.def) { d.finalKey = null; d.skipReason = '未识别的字段'; return false; }
    const key = d.def.key;
    if (!key.startsWith('@')) { d.finalKey = key; return true; }
    const tpl = key.slice(1);
    const label = d.matchText || d.labelPrimary || '';
    let cat = null;
    let field = tpl;
    if (tpl === 'startDate' || tpl === 'endDate') cat = categoryForDate(label, d.el);
    else if (tpl === 'description') cat = categoryForDescription(label, d.el);
    else if (tpl === 'rolePosition') {
      cat = categoryForRole(label, d.el) || 'internships';
      field = cat === 'internships' ? 'position' : 'role';
    } else if (tpl === 'workCity') {
      const l = normLabel(label);
      if (/实习/.test(l)) cat = 'internships';
      else {
        const c = inferCategory(d.el);
        cat = c || 'job';
        if (cat === 'job') field = 'expectedCity';
      }
    }
    if (!cat) { d.finalKey = null; d.skipReason = '无法判断所属经历'; return false; }
    if (cat === 'job') { d.finalKey = 'job.' + field; return true; }
    d.finalKey = cat + '.' + field;
    return true;
  }

  function computeRows(descs) {
    const descByEl = new Map();
    for (const d of descs) for (const c of d.els) descByEl.set(c, d);

    const cache = new Map();
    function sigOf(node) {
      if (cache.has(node)) return cache.get(node);
      const keys = new Set();
      let cnt = 0;
      for (const c of node.querySelectorAll(CONTROL_SEL)) {
        const d = descByEl.get(c);
        if (!d) continue;
        cnt++;
        keys.add(d.def ? (d.finalKey || d.def.key) : ('?' + normLabel(d.labelPrimary || '')));
      }
      const res = { sig: [...keys].sort().join('\u0001'), cnt };
      cache.set(node, res);
      return res;
    }

    for (const d of descs) {
      d.row = null;
      let node = d.el;
      for (let depth = 0; depth < 10 && node && node.parentElement; depth++) {
        const parent = node.parentElement;
        const my = sigOf(node);
        if (my.cnt > 0 && my.cnt <= 30) {
          const peers = [...parent.children];
          const same = peers.filter(p => {
            const s = sigOf(p);
            return s.sig === my.sig && s.cnt === my.cnt;
          });
          if (same.length >= 2 && same.length <= 60) {
            d.row = { index: same.indexOf(node), count: same.length, by: 'structure' };
            break;
          }
        }
        node = parent;
      }
    }
  }

  function orderByDocument(a, b) {
    if (a.el === b.el) return 0;
    const pos = a.el.compareDocumentPosition(b.el);
    if (pos & Node.DOCUMENT_POSITION_FOLLOWING) return -1;
    if (pos & Node.DOCUMENT_POSITION_PRECEDING) return 1;
    return 0;
  }

  // 同一个资料键（如 projects.name）在页面上出现多次时，必须依次对应数组第 0、1、2…条。
  // 动态新增行/组件包裹导致结构识别失败时，退化为按 DOM 顺序编号，避免所有行都填第 0 条。
  function finalizeListRows(descs) {
    const groups = new Map();
    for (const d of descs) {
      if (!d.finalKey || d.finalKey === 'custom') continue;
      const dot = d.finalKey.lastIndexOf('.');
      if (dot < 0) continue;
      const col = d.finalKey.slice(0, dot);
      if (!LIST_COLS.has(col)) continue;
      if (!groups.has(d.finalKey)) groups.set(d.finalKey, []);
      groups.get(d.finalKey).push(d);
    }
    for (const items of groups.values()) {
      items.sort(orderByDocument);
      if (items.length === 1) {
        items[0].row = { index: 0, count: 1, by: 'single' };
        continue;
      }
      const structural = items.map(d => (d.row && d.row.count >= 2 ? d.row.index : null));
      const complete = structural.every(i => i !== null) && new Set(structural).size === structural.length;
      if (complete) continue;
      items.forEach((d, i) => { d.row = { index: i, count: items.length, by: 'sequence' }; });
    }
  }

  function getValueFor(d, profile) {
    if (d.customValue !== undefined) return String(d.customValue ?? '');
    if (!d.finalKey || d.finalKey === 'custom') return '';
    const dot = d.finalKey.lastIndexOf('.');
    const col = d.finalKey.slice(0, dot);
    const field = d.finalKey.slice(dot + 1);
    if (LIST_COLS.has(col)) {
      const arr = profile && Array.isArray(profile[col]) ? profile[col] : [];
      const idx = d.row ? d.row.index : 0;
      const item = arr[idx];
      return item ? String(item[field] ?? '') : '';
    }
    return String(profile?.[col]?.[field] ?? '');
  }

  /* ---------------- 值处理 ---------------- */

  function valueVariants(value) {
    const raw = clean(value);
    const base = normLabel(raw);
    const out = new Set([raw, base]);
    const push = (...xs) => xs.forEach(x => out.add(x));
    if (/^(是|yes|y|true|1)$/.test(base)) push('是', '同意', '接受', '服从', '愿意', '可以', 'yes');
    else if (/^(否|no|n|false|0)$/.test(base)) push('否', '不同意', '不接受', '不服从', '不愿意', 'no');
    if (/男/.test(base)) push('男', '男性', 'male', 'm');
    if (/女/.test(base)) push('女', '女性', 'female', 'f');
    const degreeMap = [
      ['本科', ['本科', '大学本科', '全日制本科', '学士', '学士学位']],
      ['学士', ['学士', '本科', '大学本科', '学士学位']],
      ['硕士', ['硕士', '硕士研究生', '研究生', '硕士学位']],
      ['研究生', ['研究生', '硕士', '硕士研究生']],
      ['博士', ['博士', '博士研究生', '博士学位']],
      ['大专', ['大专', '专科', '大学专科']],
      ['专科', ['专科', '大专', '大学专科']]
    ];
    for (const [k, vs] of degreeMap) if (base.includes(k)) push(...vs);
    if (/非全日制/.test(base)) push('非全日制', '在职');
    else if (/全日制/.test(base)) push('全日制', '统招', '普通全日制', '统招全日制');
    if (/共青团员/.test(base)) push('共青团员', '团员');
    if (/中共党员/.test(base)) push('中共党员', '党员');
    return [...out].filter(Boolean);
  }

  function scoreOption(text, optValue, value) {
    const t = normLabel(text);
    const v = normLabel(optValue);
    if (!t && !v) return 0;
    const variants = valueVariants(value).map(normLabel).filter(Boolean);
    if (/^(请选择|选择|please|select|-+—+)$/.test(t) && !variants.includes(t)) return 0;
    let best = 0;
    for (const c of variants) {
      const optIsNeg = /^(不|否|未|无)/.test(t);
      const candIsNeg = /^(不|否|未|无)/.test(c);
      const neg = optIsNeg && !candIsNeg;
      let s = 0;
      if (t === c || v === c) s = 3;
      else if (t && t.includes(c) && !neg) s = 2;
      else if (t && c.includes(t) && t.length >= 2 && !neg) s = 1.5;
      if (s > best) best = s;
    }
    return best;
  }

  function pickBest(items, value) {
    let bestIdx = -1, bestScore = 0;
    items.forEach((it, i) => {
      const s = scoreOption(it.text, it.value, value);
      if (s > bestScore) { bestScore = s; bestIdx = i; }
    });
    return bestIdx;
  }

  function setNativeValue(el, value) {
    if (!el || !el.isConnected) return;
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const desc = Object.getOwnPropertyDescriptor(proto, 'value');
    try { el.focus({ preventScroll: true }); } catch { /* ignore */ }
    if (desc && desc.set) desc.set.call(el, value); else el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new Event('blur', { bubbles: true }));
    el.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
  }

  function parseYMD(s) {
    const m = String(s).match(/(\d{4})\D*(\d{1,2})?\D*(\d{1,2})?/);
    if (!m) return null;
    return {
      y: m[1],
      m: m[2] ? String(m[2]).padStart(2, '0') : null,
      d: m[3] ? String(m[3]).padStart(2, '0') : null
    };
  }

  function formatDate(value, el) {
    const p = parseYMD(value);
    if (!p) return clean(value);
    const type = (el.type || '').toLowerCase();
    const ph = (el.getAttribute('placeholder') || '') + ' ' + (el.getAttribute('format') || '') + ' ' + (el.getAttribute('data-format') || '');
    const mm = p.m || '';
    const dd = p.d || '';
    const sep = (/yyyy([./])mm/i.exec(ph) || [])[1] || '-';
    if (type === 'date') return p.m && p.d ? `${p.y}-${mm}-${dd}` : '';
    if (type === 'month') return p.m ? `${p.y}-${mm}` : '';
    if (type === 'datetime-local') return p.m && p.d ? `${p.y}-${mm}-${dd}T00:00` : '';
    if (type === 'time' || type === 'week') return clean(value);
    if (/年/.test(ph) && /月/.test(ph)) return p.m ? `${p.y}年${mm}月` : p.y;
    if (/yyyy[./]mm[./]dd/i.test(ph)) return p.m && p.d ? `${p.y}${sep}${mm}${sep}${dd}` : '';
    if (/yyyy[./]mm/i.test(ph) && !/dd/i.test(ph)) return p.m ? `${p.y}${sep}${mm}` : p.y;
    if (/yyyymm/i.test(ph)) return p.m ? `${p.y}${mm}` : p.y;
    if (/yyyy-mm-dd/i.test(ph)) return p.m && p.d ? `${p.y}-${mm}-${dd}` : '';
    return clean(value);
  }

  function clickControl(el) {
    if (!el) return false;
    if (isVisibleNode(el)) { el.click(); return true; }
    const lab = el.closest('label') || (el.id ? document.querySelector(`label[for="${CSS.escape(el.id)}"]`) : null);
    if (lab && isVisibleNode(lab)) { lab.click(); return true; }
    el.click();
    return true;
  }

  function hasValue(d) {
    switch (d.kind) {
      case 'select': {
        const o = d.el.options[d.el.selectedIndex];
        return !!(o && o.value !== '' && !/^(请选择|选择|please|select)/i.test(clean(o.textContent)));
      }
      case 'radio':
      case 'checkbox':
      case 'checkboxGroup':
        return d.els.some(c => c.checked);
      case 'combobox': {
        const root = d.el.closest('.ant-select,.el-select,.ivu-select,.arco-select');
        if (root) {
          const sel = root.querySelector('.ant-select-selection-item,.el-select__selected-item,.ivu-select-selected-value,.arco-select-view-value');
          if (sel && clean(sel.textContent)) return true;
        }
        const ph = clean(d.el.getAttribute('placeholder') || '');
        return !!clean(d.el.value) && d.el.value !== ph && clean(d.el.value) !== '';
      }
      case 'file': return !!d.el.files?.length;
      case 'text': return d.el.isContentEditable ? !!clean(d.el.textContent) : !!clean(d.el.value);
      default: return !!clean(d.el.value);
    }
  }

  /* ---------------- 填充动作 ---------------- */

  async function fillField(d, value, label) {
    const v = clean(value);
    if (!v) return { ok: false, reason: '资料为空' };

    switch (d.kind) {
      case 'text':
      case 'textarea':
      case 'date': {
        const max = d.el.maxLength;
        let out = v;
        const typeLower = (d.el.type || '').toLowerCase();
        const ph = (d.el.getAttribute('placeholder') || '') + ' ' + (d.el.getAttribute('format') || '') + ' ' + (d.el.getAttribute('data-format') || '');
        const dateLike = d.kind === 'date' || DATE_TYPES.has(typeLower) ||
          (d.kind === 'text' && /(日期|年月|出生|生日|开始时间|结束时间|毕业时间|入学时间|离校时间|获奖时间|到岗时间|入职时间)/.test(label || '')) ||
          (d.kind === 'text' && /(YYYY|yyyy|年).{0,4}(MM|mm|月)/.test(ph));
        if (dateLike) {
          out = formatDate(v, d.el);
          if (!out) return { ok: false, manual: true, reason: '日期信息不完整（缺月份或日期）' };
        }
        if (max > 0 && out.length > max) out = out.slice(0, max);
        if (d.el.isContentEditable) {
          try { d.el.focus({ preventScroll: true }); } catch { /* ignore */ }
          d.el.textContent = out;
          d.el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: out }));
          d.el.dispatchEvent(new Event('change', { bubbles: true }));
          d.el.dispatchEvent(new FocusEvent('blur', { bubbles: true }));
        } else {
          setNativeValue(d.el, out);
        }
        return { ok: true };
      }

      case 'select': {
        const opts = [...d.el.options].filter(o => !o.disabled);
        if (d.el.multiple) {
          const tokens = v.split(/[,，、;；\n]/).map(s => clean(s)).filter(Boolean);
          let any = false;
          for (const o of opts) {
            o.selected = scoreOption(o.textContent, o.value, v) > 0 || tokens.some(t => scoreOption(o.textContent, o.value, t) > 0);
            if (o.selected) any = true;
          }
          if (!any) return { ok: false, reason: '下拉选项未匹配' };
        } else {
          const items = opts.map(o => ({ text: o.textContent, value: o.value, opt: o }));
          const idx = pickBest(items, v);
          if (idx < 0) return { ok: false, reason: '下拉选项未匹配' };
          d.el.value = items[idx].opt.value;
        }
        d.el.dispatchEvent(new Event('input', { bubbles: true }));
        d.el.dispatchEvent(new Event('change', { bubbles: true }));
        return { ok: true };
      }

      case 'radio': {
        const items = d.options.map((o, i) => ({ text: o.text, value: o.value, i }));
        const idx = pickBest(items, v);
        if (idx < 0) return { ok: false, reason: '选项未匹配' };
        const target = d.options[idx].el;
        if (!target.checked) clickControl(target);
        if (!target.checked) {
          target.checked = true;
          target.dispatchEvent(new Event('input', { bubbles: true }));
          target.dispatchEvent(new Event('change', { bubbles: true }));
        }
        return { ok: target.checked, reason: target.checked ? '' : '单选框点击未生效' };
      }

      case 'checkboxGroup': {
        const tokens = v.split(/[,，、;；\n]/).map(s => clean(s)).filter(Boolean);
        let any = false;
        for (const o of d.options) {
          const hit = tokens.some(t => scoreOption(o.text, o.value, t) > 0) || scoreOption(o.text, o.value, v) > 0;
          if (hit) {
            if (!o.el.checked) clickControl(o.el);
            if (!o.el.checked) {
              o.el.checked = true;
              o.el.dispatchEvent(new Event('input', { bubbles: true }));
              o.el.dispatchEvent(new Event('change', { bubbles: true }));
            }
            if (o.el.checked) any = true;
          }
        }
        return { ok: any, reason: any ? '' : '多选项未匹配' };
      }

      case 'checkbox': {
        const labelText = (label || '') + ' ' + (d.options[0]?.text || '');
        if (/同意|承诺|声明|保证|已阅读|阅读并|授权|属实|诚信|自愿/.test(labelText)) {
          return { ok: false, manual: true, reason: '需本人确认的勾选项' };
        }
        const base = normLabel(v);
        let want;
        if (/^(是|yes|y|true|1|有|同意|接受|服从|愿意|可以)$/.test(base)) want = true;
        else if (/^(否|no|n|false|0|无|不同意|不接受|不服从|不愿意)$/.test(base)) want = false;
        if (want === undefined) return { ok: false, reason: '无法解析勾选值' };
        const el = d.el;
        if (el.checked !== want) {
          clickControl(el);
          if (el.checked !== want) {
            el.checked = want;
            el.dispatchEvent(new Event('input', { bubbles: true }));
            el.dispatchEvent(new Event('change', { bubbles: true }));
          }
        }
        return { ok: el.checked === want, reason: el.checked === want ? '' : '复选框点击未生效' };
      }

      case 'combobox': {
        const ok = await fillCombobox(d, v, label);
        return ok ? { ok: true } : { ok: false, reason: '下拉框需手动选择' };
      }

      case 'file':
        return { ok: false, manual: true, reason: '附件需手动上传' };

      default:
        return { ok: false, reason: '不支持的控件' };
    }
  }

  async function fillCombobox(d, value, label) {
    const el = d.el;
    const root = el.closest('.ant-select,.el-select,.ivu-select,.arco-select') || (el.getAttribute('role') === 'combobox' ? el : null);
    if (!root) {
      setNativeValue(el, value);
      return clean(el.value) !== '';
    }
    try { root.scrollIntoView({ block: 'center' }); } catch { /* ignore */ }
    const trigger = root.querySelector('.ant-select-selector,.el-select__wrapper,.el-input__wrapper,.ivu-select-selection,.arco-select-view') || root;
    trigger.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    trigger.click();
    await sleep(200);
    const searchInput = root.querySelector('input');
    if (searchInput && !searchInput.readOnly && searchInput.type !== 'hidden') {
      setNativeValue(searchInput, value);
      await sleep(250);
    }
    const optSel = '.ant-select-item-option,.el-select-dropdown__item,.ivu-select-item,.arco-select-option,[role="option"]';
    const opts = [...document.querySelectorAll(optSel)].filter(isVisibleNode);
    if (!opts.length) {
      // 没有下拉面板时，尝试直接写入输入框
      if (el.tagName === 'INPUT' && !el.readOnly) { setNativeValue(el, value); return clean(el.value) !== ''; }
      return false;
    }
    const items = opts.map(o => ({ text: clean(o.textContent), value: '' }));
    const idx = pickBest(items, value);
    if (idx < 0) return false;
    const o = opts[idx];
    o.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    o.click();
    await sleep(120);
    return true;
  }

  /* ---------------- 主流程 ---------------- */

  async function resolveProfile(profile) {
    if (profile && typeof profile === 'object') return profile;
    try {
      const res = await chrome.storage.local.get(['caf_profile', 'caf_settings']);
      return res.caf_profile || {};
    } catch { return {}; }
  }

  function buildReport(descs, mode) {
    const fields = descs.map(d => ({
      label: d.labelPrimary || d.matchText || '',
      key: d.finalKey || null,
      defKey: d.def ? d.def.key : null,
      kind: d.kind,
      row: d.row ? d.row.index : null,
      source: d.matchSource || null,
      status: d.status || 'pending',
      reason: d.reason || ''
    }));
    const filled = fields.filter(f => f.status === 'filled').length;
    const manual = fields.filter(f => f.status === 'manual').length;
    const skipped = fields.filter(f => f.status === 'skipped').length;
    return { mode, total: fields.length, filled, manual, skipped, fields };
  }

  async function prepare(profile) {
    const prof = await resolveProfile(profile);
    const descs = buildDescriptors();
    matchAll(descs, prof);
    for (const d of descs) resolveKey(d, prof);
    computeRows(descs);
    finalizeListRows(descs);
    return { prof, descs };
  }

  async function fillPage(profile, options = {}) {
    const overwrite = !!options.overwrite;
    const { prof, descs } = await prepare(profile);
    const flat = [];
    const mark = (d, status, reason = '') => {
      d.status = status; d.reason = reason;
      const target = d.el || d.els?.[0];
      if (target && target.style) {
        if (status === 'filled') {
          target.dataset.cafFilled = '1';
          target.style.outline = '2px solid #16a34a';
          target.style.outlineOffset = '1px';
        } else if (status === 'manual') {
          target.dataset.cafManual = '1';
          target.style.outline = '2px dashed #f59e0b';
        } else if (status === 'skipped' && d.def) {
          target.style.outline = '2px dotted #94a3b8';
        }
      }
    };

    for (const d of descs) {
      const label = d.labelPrimary || d.matchText || '';
      if (d.kind === 'file') {
        if (d.el.disabled) { mark(d, 'skipped', '禁用'); }
        else { mark(d, 'manual', '附件需手动上传'); }
        flat.push(d);
        continue;
      }
      if (d.kind === 'checkbox') {
        const consentText = (d.labelPrimary || '') + ' ' + (d.options?.[0]?.text || '');
        if (/同意|承诺|声明|保证|已阅读|阅读并|授权|属实|诚信|自愿/.test(consentText)) {
          mark(d, 'manual', '需本人确认的勾选项');
          flat.push(d);
          continue;
        }
      }
      if (!d.def) { mark(d, 'skipped', '未识别的字段'); flat.push(d); continue; }
      if (!d.finalKey) { mark(d, 'skipped', d.skipReason || '未解析字段'); flat.push(d); continue; }
      const value = getValueFor(d, prof);
      if (!clean(value)) { mark(d, 'skipped', '资料为空'); flat.push(d); continue; }
      if (!overwrite && hasValue(d)) { mark(d, 'skipped', '已有内容'); flat.push(d); continue; }
      if (d.el.disabled) { mark(d, 'skipped', '禁用'); flat.push(d); continue; }
      const ro = d.el.readOnly && d.kind !== 'combobox' && d.kind !== 'radio' && d.kind !== 'checkbox' && d.kind !== 'checkboxGroup' && d.kind !== 'select';
      if (ro) { mark(d, 'manual', '只读控件需手动选择'); flat.push(d); continue; }
      try {
        const r = await fillField(d, value, label);
        if (r.ok) mark(d, 'filled');
        else if (r.manual) mark(d, 'manual', r.reason || '需手动处理');
        else mark(d, 'skipped', r.reason || '未填写');
      } catch (err) {
        mark(d, 'skipped', '填写异常: ' + (err && err.message ? err.message : String(err)));
      }
      flat.push(d);
    }

    const report = buildReport(flat, 'fill');
    if (window === window.top) setTimeout(() => {
      for (const d of flat) {
        const t = d.el;
        if (t && t.style) setTimeout(() => { t.style.outline = ''; t.style.outlineOffset = ''; }, 5000);
      }
    }, 100);
    return report;
  }

  async function scanPage(profile) {
    const { prof, descs } = await prepare(profile);
    for (const d of descs) {
      const label = d.labelPrimary || '';
      if (!d.def) { d.status = 'unmatched'; d.reason = '未识别的字段'; continue; }
      if (!d.finalKey) { d.status = 'unmatched'; d.reason = d.skipReason || '未解析字段'; continue; }
      const value = getValueFor(d, prof);
      if (!clean(value)) { d.status = 'empty'; d.reason = '资料为空'; continue; }
      d.status = 'matched'; d.reason = hasValue(d) ? '已有内容' : '';
    }
    return buildReport(descs, 'scan');
  }

  /* ---------------- 页面 UI（仅顶层文档） ---------------- */

  function storageGet(keys) {
    return new Promise(resolve => {
      try { chrome.storage.local.get(keys, resolve); } catch { resolve({}); }
    });
  }

  function showToast(text, kind = 'ok') {
    const root = getUI();
    if (!root) return;
    const toast = root.querySelector('#cafToast');
    toast.textContent = text;
    toast.className = 'toast show ' + kind;
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => { toast.className = 'toast'; }, 7000);
  }

  function renderScanPanel(report) {
    const root = getUI();
    if (!root) return;
    const body = root.querySelector('#cafPanelBody');
    const bad = (report.fields || []).filter(f => f.status === 'unmatched').slice(0, 25);
    const manual = (report.fields || []).filter(f => f.kind === 'file').slice(0, 5);
    let html = `<div class="stat">共检测 <b>${report.total}</b> 个控件：已匹配 <b>${report.fields.filter(f => f.status === 'matched').length}</b>，未识别 <b>${bad.length}</b>，资料为空 <b>${report.fields.filter(f => f.status === 'empty').length}</b></div>`;
    if (bad.length) {
      html += `<div class="sub">未识别的字段（可在扩展「资料管理 → 自定义字段」里按标签补充）：</div><ul class="list">`;
      for (const f of bad) html += `<li><span class="tag">${f.kind}</span> ${escapeHtml(f.label || '(无标签)')}</li>`;
      html += '</ul>';
    }
    if (manual.length) {
      html += `<div class="sub">附件类控件需手动上传：</div><ul class="list">`;
      for (const f of manual) html += `<li>${escapeHtml(f.label || '(无标签)')}</li>`;
      html += '</ul>';
    }
    if (!bad.length && !manual.length) html += '<div class="sub">所有字段都已识别。</div>';
    body.innerHTML = html;
    root.querySelector('#cafPanel').hidden = false;
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  let uiRoot = null;
  function getUI() { return uiRoot; }

  function mountUI() {
    if (window !== window.top) return;
    if (document.getElementById('caf-root-host')) return;
    const host = document.createElement('div');
    host.id = 'caf-root-host';
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <style>
        :host { all: initial; }
        .wrap { position: fixed; right: 18px; bottom: 18px; z-index: 2147483647; font-family: -apple-system, "Microsoft YaHei", sans-serif; font-size: 13px; color: #1f2937; }
        .fab { background: linear-gradient(135deg,#2563eb,#4f46e5); color: #fff; border: 0; border-radius: 999px; padding: 10px 16px; font-size: 13px; cursor: pointer; box-shadow: 0 6px 18px rgba(37,99,235,.35); }
        .fab:hover { filter: brightness(1.07); }
        .panel { position: absolute; right: 0; bottom: 46px; width: 340px; max-height: 60vh; overflow: auto; background: #fff; border: 1px solid #e5e7eb; border-radius: 12px; box-shadow: 0 12px 32px rgba(0,0,0,.18); padding: 12px; }
        .panel[hidden] { display: none; }
        .row { display: flex; gap: 8px; margin-bottom: 8px; }
        .btn { flex: 1; border: 1px solid #d1d5db; background: #fff; border-radius: 8px; padding: 7px 10px; cursor: pointer; font-size: 13px; }
        .btn.primary { background: #2563eb; border-color: #2563eb; color: #fff; }
        .btn:hover { opacity: .9; }
        .stat { line-height: 1.6; color: #374151; }
        .sub { margin-top: 8px; color: #6b7280; }
        .list { margin: 6px 0 0; padding-left: 18px; line-height: 1.7; word-break: break-all; }
        .tag { display: inline-block; background: #f3f4f6; color: #6b7280; border-radius: 4px; padding: 0 5px; font-size: 11px; }
        .toast { position: absolute; right: 0; bottom: 46px; max-width: 320px; background: #111827; color: #fff; padding: 8px 12px; border-radius: 8px; opacity: 0; pointer-events: none; transition: opacity .2s; font-size: 12px; line-height: 1.5; }
        .toast.show { opacity: 1; }
        .toast.err { background: #b45309; }
      </style>
      <div class="wrap">
        <button id="cafFab" class="fab" title="校招网申自动填充">网申填充</button>
        <div id="cafPanel" class="panel" hidden>
          <div class="row">
            <button id="cafFill" class="btn primary">一键填充</button>
            <button id="cafScan" class="btn">扫描字段</button>
            <button id="cafClose" class="btn" style="flex:0 0 52px">收起</button>
          </div>
          <div id="cafPanelBody" class="stat">资料管理请点击浏览器工具栏的扩展图标。</div>
        </div>
        <div id="cafToast" class="toast"></div>
      </div>`;
    document.documentElement.appendChild(host);
    uiRoot = shadow;

    const panel = shadow.querySelector('#cafPanel');
    const body = shadow.querySelector('#cafPanelBody');
    const closePanel = () => { panel.hidden = true; };
    shadow.querySelector('#cafFab').addEventListener('click', () => {
      if (!panel.hidden) { closePanel(); return; }
      panel.hidden = false;
      body.textContent = '点击「一键填充」填写当前页面；点击「扫描字段」查看哪些控件被识别。';
    });
    shadow.querySelector('#cafClose').addEventListener('click', closePanel);

    const doFill = async () => {
      let res = await storageGet(['caf_profile', 'caf_settings']);
      let profile = res.caf_profile || {};
      if (!profile.basic || Object.values(profile.basic || {}).every(v => !clean(v))) {
        try { await chrome.runtime.sendMessage({ type: 'CAF_ENSURE_SEED' }); } catch { /* ignore */ }
        res = await storageGet(['caf_profile', 'caf_settings']);
        profile = res.caf_profile || profile;
      }
      if (!profile.basic || Object.values(profile.basic || {}).every(v => !clean(v))) {
        showToast('尚未配置资料：点击扩展图标 → 资料管理，导入或填写资料后再试', 'err');
        return;
      }
      const overwrite = !!res.caf_settings?.overwrite;
      const report = await fillPage(profile, { overwrite });
      const manual = report.fields.filter(f => f.status === 'manual').length;
      const text = `已填 ${report.filled} 项，跳过 ${report.skipped} 项${manual ? `，需手动 ${manual} 项` : ''}。页面不会自动提交，请检查后手动提交。`;
      showToast(text, report.filled ? 'ok' : 'err');
      if (report.filled === 0) {
        const bad = report.fields.filter(f => f.reason === '未识别的字段').slice(0, 10);
        body.innerHTML = `<div class="stat">${escapeHtml(text)}</div>` + (bad.length ? `<div class="sub">未识别字段：${bad.map(f => escapeHtml(f.label || '(无标签)')).join('、')}</div>` : '');
        panel.hidden = false;
      } else {
        closePanel();
      }
    };
    const doScan = async () => {
      const res = await storageGet(['caf_profile']);
      const report = await scanPage(res.caf_profile || null);
      renderScanPanel(report);
    };
    shadow.querySelector('#cafFill').addEventListener('click', () => { doFill().catch(err => showToast('填充出错：' + err.message, 'err')); });
    shadow.querySelector('#cafScan').addEventListener('click', () => { doScan().catch(err => showToast('扫描出错：' + err.message, 'err')); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountUI, { once: true });
  else mountUI();

  /* ---------------- 消息通道 ---------------- */

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'CAF_FILL') {
      fillPage(msg.profile || null, msg.options || {})
        .then(report => sendResponse({ ok: true, report }))
        .catch(err => sendResponse({ ok: false, error: String(err && err.message || err) }));
      return true;
    }
    if (msg.type === 'CAF_SCAN') {
      scanPage(msg.profile || null)
        .then(report => sendResponse({ ok: true, report }))
        .catch(err => sendResponse({ ok: false, error: String(err && err.message || err) }));
      return true;
    }
  });

  // 供自动化/测试调用的窗口消息桥（仅同窗口消息）
  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    const data = event.data;
    if (!data || data.__campusAutofill !== true) return;
    if (data.type === 'CAF_FILL') {
      fillPage(data.profile || null, data.options || {})
        .then(report => window.postMessage({ __campusAutofill: true, type: 'CAF_FILL_RESULT', report }, '*'));
    } else if (data.type === 'CAF_SCAN') {
      scanPage(data.profile || null)
        .then(report => window.postMessage({ __campusAutofill: true, type: 'CAF_SCAN_RESULT', report }, '*'));
    }
  });

  // 通知页面脚本：填充引擎已就绪（用于自动化测试）
  try { window.postMessage({ __campusAutofill: true, type: 'CAF_READY' }, '*'); } catch { /* ignore */ }
})();
