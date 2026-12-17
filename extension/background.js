/* 首次安装/启动时：若本地还没有资料，就把扩展目录里的 profile.local.json 作为初始资料。
 * profile.local.json 是个人数据，仅本地使用；不存在时忽略。
 */
async function seedProfileIfEmpty() {
  try {
    const res = await chrome.storage.local.get(['caf_profile']);
    const cur = res.caf_profile;
    const hasContent = cur && typeof cur === 'object' && (
      (cur.basic && Object.values(cur.basic).some(v => String(v ?? '').trim())) ||
      ['educations', 'internships', 'projects', 'campus', 'awards', 'custom'].some(k => Array.isArray(cur[k]) && cur[k].length > 0)
    );
    if (hasContent) return false;
    const r = await fetch(chrome.runtime.getURL('profile.local.json'));
    if (!r.ok) return false;
    const data = await r.json();
    if (!data || typeof data !== 'object') return false;
    await chrome.storage.local.set({ caf_profile: data });
    return true;
  } catch {
    return false;
  }
}

chrome.runtime.onInstalled.addListener(() => { seedProfileIfEmpty(); });
chrome.runtime.onStartup.addListener(() => { seedProfileIfEmpty(); });
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg && msg.type === 'CAF_ENSURE_SEED') {
    seedProfileIfEmpty().then(filled => sendResponse({ ok: true, filled }));
    return true;
  }
});

seedProfileIfEmpty();
