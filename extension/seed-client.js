/* 扩展页面共用：storage 为空时载入扩展目录里的 profile.local.json */
(() => {
  'use strict';
  window.CAF_SEED = {
    hasProfile(p) {
      if (!p || typeof p !== 'object') return false;
      if (p.basic && Object.values(p.basic).some(v => String(v ?? '').trim())) return true;
      return ['educations', 'internships', 'projects', 'campus', 'awards', 'custom']
        .some(k => Array.isArray(p[k]) && p[k].length > 0);
    },
    async loadIfEmpty(profile) {
      if (this.hasProfile(profile)) return profile;
      try {
        const r = await fetch(chrome.runtime.getURL('profile.local.json'));
        if (!r.ok) return profile;
        const data = await r.json();
        if (!data || typeof data !== 'object') return profile;
        await chrome.storage.local.set({ caf_profile: data });
        return data;
      } catch {
        return profile;
      }
    }
  };
})();
