// Language runtime. The build step puts window.I18N (all dictionaries and the language list) above this code.
// To add a language: add site/i18n/<code>.json and one entry in site/i18n/languages.json.
(() => {
'use strict';
const { dict, langs } = window.I18N;
const codes = langs.map((l) => l.code);
const listeners = [];
// A language somebody chose by hand is kept in two places: in this browser's storage, and in a small cookie
// (gs-lang) so the server can send the right page straight away. It holds the language code and nothing else.
const remember = {
  get() {
    try { const v = localStorage.getItem('gs:lang'); if (v) return v; } catch {}
    const m = document.cookie.match(/(?:^|; )gs-lang=([^;]+)/);
    return m ? decodeURIComponent(m[1]) : null;
  },
  set(v) {
    try { localStorage.setItem('gs:lang', v); } catch {}
    try { document.cookie = `gs-lang=${encodeURIComponent(v)}; path=/; max-age=31536000; samesite=lax${location.protocol === 'https:' ? '; secure' : ''}`; } catch {}
  },
};
const trim = (p) => (p.length > 1 && p.endsWith('/') ? p.slice(0, -1) : p);
const fromPath = () => {
  const here = trim(location.pathname).toLowerCase();
  const hit = langs.find((l) => l.path !== '/' && trim(l.path) === here);
  return hit ? hit.code : null;
};
function match(tag) {
  if (!tag) return null;
  const low = String(tag).toLowerCase();
  const exact = codes.find((c) => c.toLowerCase() === low);
  if (exact) return exact;
  const base = low.split('-')[0];
  return codes.find((c) => c.toLowerCase().split('-')[0] === base) || null;
}
// Which language to show, in order:
//   1. one named in the address (?lang=, or a language's own page such as /zh-tw)
//   2. one this person chose by hand before
//   3. the one the server picked (the Chinese page for visitors in Taiwan, and for browsers that ask for
//      Traditional Chinese first; see vercel.json)
//   4. the browser's own language
//   5. English
function pick() {
  const asked = match(new URLSearchParams(location.search).get('lang'));
  if (asked) return asked;
  const path = fromPath();
  if (path) return path;
  const saved = match(remember.get());
  if (saved) { remember.set(saved); return saved; } // keeps the cookie fresh
  const served = match(document.documentElement.dataset.lang);
  if (served && served !== codes[0]) return served; // not the default page, so the server chose it on purpose
  for (const tag of navigator.languages || [navigator.language]) {
    const m = match(tag);
    if (m) return m;
  }
  return 'en';
}
let lang = pick();

// t('key', { n: 2 }) fills {n}. A string with a | holds a singular and a plural form, chosen by count (or n).
function t(key, vars) {
  let s = (dict[lang] && dict[lang][key]) || dict.en[key];
  if (s == null) return key;
  if (s.includes('|')) {
    const forms = s.split('|');
    const count = vars ? (vars.count != null ? vars.count : vars.n) : 2;
    s = count === 1 ? forms[0] : forms[1];
  }
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

function applyStatic() {
  const info = langs.find((l) => l.code === lang);
  const root = document.documentElement;
  root.lang = info.htmlLang;
  root.dataset.lang = lang;
  if (info.font && !document.querySelector(`link[href="${info.font}"]`)) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = info.font;
    document.head.append(link);
  }
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-attr]').forEach((el) => {
    for (const pair of el.dataset.i18nAttr.split(',')) {
      const [attr, key] = pair.split(':');
      el.setAttribute(attr, t(key));
    }
  });
  document.querySelectorAll('[data-set-lang]').forEach((a) => {
    if (a.dataset.setLang === lang) a.setAttribute('aria-current', 'true');
    else a.removeAttribute('aria-current');
  });
  document.querySelectorAll('[data-home]').forEach((a) => { a.href = info.path; });
}
function setLang(code) {
  const next = match(code);
  if (!next || next === lang) return;
  lang = next;
  remember.set(lang);
  applyStatic();
  listeners.forEach((fn) => fn(lang));
}
document.addEventListener('click', (e) => {
  const a = e.target.closest && e.target.closest('[data-set-lang]');
  if (!a) return;
  e.preventDefault();
  setLang(a.dataset.setLang);
  // On the home page the address follows the language, so a shared link opens in that language.
  if (window.GS.isHome && window.GS.isHome()) history.replaceState(null, '', langs.find((l) => l.code === lang).path);
});

window.t = t;
window.GS = {
  langs,
  get lang() { return lang; },
  setLang,
  onLang(fn) { listeners.push(fn); },
  homePath: () => langs.find((l) => l.code === lang).path,
  isHome: null,
};
// The page arrives already written in the language of its address; only touch it if this visitor needs another.
if (lang !== document.documentElement.dataset.lang) applyStatic();
else document.querySelectorAll('[data-set-lang]').forEach((a) => { if (a.dataset.setLang === lang) a.setAttribute('aria-current', 'true'); });
})();
