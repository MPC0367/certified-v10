/* What SPINE's preview (cms/kit/preview.js) needs to know about this website. */
window.SPINE_SITE = {
  kinds: { text: ['data-i18n', null], alt: ['data-i18n-alt', 'alt'], aria: ['data-i18n-aria', 'aria-label'], ph: ['data-i18n-ph', 'placeholder'] },
  keeps: { text: '__en', alt: '__enAlt', aria: '__enAria', ph: '__enPh' },
  dict: 'CV_TH',
  setLang: function (lang) { if (window.__cvLang) window.__cvLang(lang); },
  hide: '.intro'
};
