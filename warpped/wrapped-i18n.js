/* =========================================================
   fudoo.wrapped — English / Burmese language switch
   Same engine as the main site's i18n.js, with one difference:
   the deck's own default is Burmese. It keeps its own preference
   ('fudoo-wrapped-lang') so it never changes the main site's
   'fudoo-lang' choice, and a fresh visitor always lands on Burmese.
   Translations sit beside the English copy in the markup:
     data-my           → element HTML (title text / meta content)
     data-my-<attr>    → that attribute (aria-label, alt, …)
   The choice is remembered in localStorage across the deck.
   ========================================================= */
(function () {
    'use strict';

    var STORAGE_KEY = 'fudoo-wrapped-lang';
    var DEFAULT_LANG = 'my';
    var root = document.documentElement;

    function storedLang() {
        try {
            return localStorage.getItem(STORAGE_KEY) === 'en' ? 'en' : DEFAULT_LANG;
        } catch (error) {
            return DEFAULT_LANG;
        }
    }

    function saveLang(lang) {
        try {
            localStorage.setItem(STORAGE_KEY, lang);
        } catch (error) {
            /* private mode — the switch still works for this page */
        }
    }

    function rememberAttr(el, attr) {
        if (!el.__i18nEnAttrs) el.__i18nEnAttrs = {};
        if (!(attr in el.__i18nEnAttrs)) {
            el.__i18nEnAttrs[attr] = el.getAttribute(attr) || '';
        }
    }

    function applyMy() {
        document.querySelectorAll('[data-my]').forEach(function (el) {
            var value = el.getAttribute('data-my');
            if (el.tagName === 'META') {
                rememberAttr(el, 'content');
                el.setAttribute('content', value);
            } else if (el.tagName === 'TITLE') {
                if (el.__i18nEnText === undefined) el.__i18nEnText = el.textContent;
                el.textContent = value;
            } else {
                if (el.__i18nEnHtml === undefined) el.__i18nEnHtml = el.innerHTML;
                el.innerHTML = value;
            }
        });

        document.querySelectorAll('*').forEach(function (el) {
            var names = [];
            for (var i = 0; i < el.attributes.length; i++) {
                var name = el.attributes[i].name;
                if (name.indexOf('data-my-') === 0) names.push(name);
            }
            names.forEach(function (name) {
                var target = name.slice('data-my-'.length);
                rememberAttr(el, target);
                el.setAttribute(target, el.getAttribute(name));
            });
        });
    }

    function applyEn() {
        document.querySelectorAll('[data-my]').forEach(function (el) {
            if (el.tagName === 'META') {
                if (el.__i18nEnAttrs && 'content' in el.__i18nEnAttrs) {
                    el.setAttribute('content', el.__i18nEnAttrs.content);
                }
            } else if (el.tagName === 'TITLE') {
                if (el.__i18nEnText !== undefined) el.textContent = el.__i18nEnText;
            } else if (el.__i18nEnHtml !== undefined) {
                el.innerHTML = el.__i18nEnHtml;
            }
        });

        document.querySelectorAll('*').forEach(function (el) {
            if (!el.__i18nEnAttrs) return;
            Object.keys(el.__i18nEnAttrs).forEach(function (attr) {
                el.setAttribute(attr, el.__i18nEnAttrs[attr]);
            });
        });
    }

    function apply(lang) {
        var isMy = lang === 'my';
        root.lang = isMy ? 'my' : 'en';
        root.setAttribute('data-lang', root.lang);
        if (isMy) {
            applyMy();
        } else {
            applyEn();
        }
        root.classList.remove('lang-booting');
        document.dispatchEvent(new CustomEvent('fudoo:langchange', {
            detail: { lang: root.lang }
        }));
    }

    function init() {
        apply(storedLang());

        document.querySelectorAll('.lang-toggle').forEach(function (button) {
            button.addEventListener('click', function () {
                var next = root.lang === 'my' ? 'en' : 'my';
                saveLang(next);
                apply(next);
            });
        });
    }

    init();
})();
