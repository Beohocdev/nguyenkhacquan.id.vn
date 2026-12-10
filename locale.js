(() => {
  'use strict';
  let language = 'vi', english = null, englishPromise = null, baseline = null;
  let languageRequest = 0, pendingChange = Promise.resolve();
  const menu = document.getElementById('language-menu');
  const summary = menu.querySelector('summary');
  const fetchJson = async path => {
    const response = await fetch(path);
    if (!response.ok) throw new Error(`Unable to load ${path}`);
    return response.json();
  };
  function loadEnglish() {
    if (english) return Promise.resolve(english);
    if (!englishPromise) englishPromise = Promise.all(['static.en.json','dynamic.en.json','cases.en.json','evidence.en.json'].map(fetchJson)).then(([entries,dynamic,cases,evidence]) => {
      english = {entries,dynamic,cases:new Map([...cases,dynamic.yhlCase].map(item => [item.id,item])),evidence};
      return english;
    }).catch(error => {englishPromise = null; throw error;});
    return englishPromise;
  }
  function cvUrl() {return `assets/Nguyen_Khac_Quan_CV_${language.toUpperCase()}.pdf`;}
  function updateDownloads() {
    document.querySelectorAll('[data-cv],a[href*="Nguyen_Khac_Quan_CV_"]').forEach(link => {
      link.setAttribute('href',cvUrl());
      link.setAttribute('download',`Nguyen_Khac_Quan_CV_${language.toUpperCase()}.pdf`);
      link.removeAttribute('target');
      link.textContent = language === 'en' ? 'Download CV' : 'Tải CV của mình nhen !!!';
    });
  }
  function applyStatic() {
    if (!english) return;
    if (!baseline) baseline = english.entries.flatMap(entry => [...document.querySelectorAll(entry.selector)].map(element => ({
      element,entry,html:element.innerHTML,
      attributes:Object.fromEntries(Object.keys(entry.attributes || {}).map(name => [name,element.getAttribute(name)]))
    })));
    baseline.forEach(({element,entry,html,attributes}) => {
      if (entry.html !== undefined) element.innerHTML = language === 'en' ? entry.html : html;
      Object.entries(language === 'en' ? entry.attributes || {} : attributes).forEach(([name,value]) => {
        if (value === null) element.removeAttribute(name); else element.setAttribute(name,value);
      });
    });
  }
  function setLanguage(next, remember = true) {
    if (!['vi','en'].includes(next)) return;
    const request = ++languageRequest;
    const change = (async () => {
    menu.setAttribute('aria-busy','true');
    try {
      if (next === 'en') await loadEnglish();
      if (request !== languageRequest) return;
      language = next;
      document.documentElement.lang = language;
      applyStatic();
      updateDownloads();
      document.getElementById('language-flag').textContent = language === 'en' ? '🇬🇧' : '🇻🇳';
      document.getElementById('language-code').textContent = language.toUpperCase();
      const label = language === 'en' ? 'Choose language' : 'Chọn ngôn ngữ';
      summary.setAttribute('aria-label',label);
      summary.title = label;
      menu.querySelector('.language-options').setAttribute('aria-label',language === 'en' ? 'Language' : 'Ngôn ngữ');
      menu.querySelectorAll('[data-language]').forEach(button => button.setAttribute('aria-pressed',String(button.dataset.language === language)));
      if (remember) {
        try {localStorage.setItem('nq-portfolio-language',language);} catch {}
        const url = new URL(location.href);
        url.searchParams.set('lang',language);
        history.replaceState(null,'',url);
      }
      menu.open = false;
      window.dispatchEvent(new CustomEvent('portfolio:language',{detail:{language}}));
    } catch {
      if (request === languageRequest) window.dispatchEvent(new CustomEvent('portfolio:notice',{detail:language === 'en' ? 'The language could not be loaded. Please try again.' : 'Chưa tải được ngôn ngữ. Vui lòng thử lại.'}));
    } finally {if (request === languageRequest) menu.removeAttribute('aria-busy');}
    })();
    pendingChange = change;
    return change;
  }
  async function ready() {
    const pending = pendingChange;
    await pending;
    if (pending !== pendingChange) await ready();
  }
  menu.querySelectorAll('[data-language]').forEach(button => button.addEventListener('click',() => setLanguage(button.dataset.language)));
  document.addEventListener('click',event => {if (!menu.contains(event.target)) menu.open = false;});
  menu.addEventListener('keydown',event => {if (event.key === 'Escape') {menu.open = false;summary.focus();event.stopPropagation();}});
  window.PortfolioLocale = {
    get language(){return language;},
    text(key,fallback){return language === 'en' ? english?.dynamic.ui[key] || fallback : fallback;},
    data(key,fallback){return language === 'en' ? english?.dynamic[key] || fallback : fallback;},
    async cases(fallback){return language === 'en' ? (await loadEnglish()).cases : await fallback;},
    async evidence(fallback){return language === 'en' ? (await loadEnglish()).evidence : await fallback;},
    cvUrl,updateDownloads,ready,
    async init(){
      let requested = new URL(location.href).searchParams.get('lang');
      if (!['vi','en'].includes(requested)) {try {requested = localStorage.getItem('nq-portfolio-language');} catch {}}
      await setLanguage(requested === 'en' ? 'en' : 'vi',false);
    }
  };
})();
