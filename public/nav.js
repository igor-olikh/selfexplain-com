(function () {
  var KEY = "feynman.lang";
  var LABELS = {
    en: { home: "Home", book: "Notebook", why: "Why", worth: "Worth", key: "Key" },
    uk: { home: "Головна", book: "Зошит", why: "Навіщо", worth: "Варто", key: "Ключ" },
    ru: { home: "Главная", book: "Тетрадь", why: "Зачем", worth: "Стоит", key: "Ключ" },
  };
  var TAG = {
    en: "don't fool yourself",
    uk: "не обманюй себе",
    ru: "не обманывай себя",
  };
  var MENU_NAME = { en: "Pages", uk: "Сторінки", ru: "Страницы" };
  var LANG_NAME = { en: "Language", uk: "Мова", ru: "Язык" };

  function current() {
    var q = new URLSearchParams(location.search).get("lang");
    if (q === "en" || q === "uk" || q === "ru") return q;
    try {
      var v = localStorage.getItem(KEY);
      if (v === "en" || v === "uk" || v === "ru") return v;
    } catch (e) {}
    return "en";
  }

  function page() {
    var p = location.pathname;
    if (p.length > 1 && p.endsWith("/")) p = p.slice(0, -1);
    if (p.endsWith(".html")) p = p.slice(0, -5);
    return p || "/";
  }

  function apply(lang) {
    var L = LABELS[lang] || LABELS.en;
    var here = page();
    var nodes = document.querySelectorAll("[data-nav]");
    for (var i = 0; i < nodes.length; i++) {
      var a = nodes[i];
      var id = a.getAttribute("data-nav");
      if (L[id]) a.textContent = L[id];
      var base = a.getAttribute("data-base");
      if (base) a.setAttribute("href", base + "?lang=" + lang);
      var on = base === here;
      a.classList.toggle("on", on);
      if (on) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    }
    var bases = document.querySelectorAll("[data-base]");
    for (var b = 0; b < bases.length; b++) {
      var el = bases[b];
      if (el.hasAttribute("data-nav")) continue;
      var root = el.getAttribute("data-base");
      if (root) el.setAttribute("href", root + "?lang=" + lang);
    }
    var buttons = document.querySelectorAll("[data-set]");
    for (var j = 0; j < buttons.length; j++) {
      var onb = buttons[j].getAttribute("data-set") === lang;
      buttons[j].classList.toggle("on", onb);
      buttons[j].setAttribute("aria-pressed", onb ? "true" : "false");
    }
    var tag = document.querySelector(".brand span");
    if (tag) tag.textContent = TAG[lang] || TAG.en;
    var menus = document.querySelectorAll("nav.menu");
    for (var m = 0; m < menus.length; m++) menus[m].setAttribute("aria-label", MENU_NAME[lang] || MENU_NAME.en);
    var langs = document.querySelectorAll(".langs");
    for (var n = 0; n < langs.length; n++) langs[n].setAttribute("aria-label", LANG_NAME[lang] || LANG_NAME.en);
    try { localStorage.setItem(KEY, lang); } catch (e) {}
    if (!window.selfexplainShow) {
      document.documentElement.lang = lang;
      var u = new URL(location.href);
      if (u.searchParams.get("lang") !== lang) {
        u.searchParams.set("lang", lang);
        history.replaceState(null, "", u);
      }
    }
  }

  window.selfexplainNav = apply;
  var switches = document.querySelectorAll("[data-set]");
  for (var k = 0; k < switches.length; k++) {
    switches[k].addEventListener("click", function () {
      var next = this.getAttribute("data-set");
      apply(next);
      if (window.selfexplainShow) window.selfexplainShow(next);
    });
  }
  apply(current());
})();
