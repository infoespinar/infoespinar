/* InfoEspinar · Modo claro/oscuro (fase 1)
   Por defecto sigue el ajuste del dispositivo. El interruptor de
   la cabecera permite forzarlo y la elección se recuerda en el
   dispositivo (localStorage «ie-tema»). */
(function () {
  'use strict';
  var KEY = 'ie-tema';
  var root = document.documentElement;

  function stored() {
    try { return localStorage.getItem(KEY); } catch (e) { return null; }
  }
  function effective() {
    var t = root.getAttribute('data-theme');
    if (t === 'dark' || t === 'light') return t;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  function apply(theme, remember) {
    if (theme === 'dark' || theme === 'light') {
      root.setAttribute('data-theme', theme);
      if (remember) {
        try { localStorage.setItem(KEY, theme); } catch (e) { /* sin almacenamiento */ }
      }
    }
    updateButton();
  }
  function updateButton() {
    var btn = document.querySelector('.ie-theme-toggle');
    if (!btn) return;
    var dark = effective() === 'dark';
    btn.textContent = dark ? '☀' : '☾';
    btn.title = dark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro';
    btn.setAttribute('aria-pressed', dark ? 'true' : 'false');
    btn.setAttribute('aria-label', dark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro');
  }

  // Aplica la elección recordada cuanto antes.
  var saved = stored();
  if (saved === 'dark' || saved === 'light') root.setAttribute('data-theme', saved);

  document.addEventListener('DOMContentLoaded', function () {
    var header = document.querySelector('.header, .ie-header, header');
    if (!header || document.querySelector('.ie-theme-toggle')) { updateButton(); return; }
    // Esquina inferior derecha del hero: si la cabecera va dentro
  // de un .hero (actividades, empleo, cocoche, particulares),
  // el botón se cuelga del hero para quedar abajo del todo.
  // En portada el botón va fuera del hero, sobre el fondo beige,
  // a la altura de «Información de interés» y a la derecha del todo.
  var isHome = document.body && document.body.classList.contains('ie-home');
  var host = isHome ? (document.querySelector('.main-container') || header) : (header.closest('.hero') || header);

  if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ie-theme-toggle' + (isHome ? ' ie-theme-toggle-home' : '');
    btn.addEventListener('click', function () {
      apply(effective() === 'dark' ? 'light' : 'dark', true);
    });
    host.appendChild(btn);
    updateButton();
  });

  // Si el dispositivo cambia de modo y no hay elección forzada, se sigue.
  var mq = window.matchMedia('(prefers-color-scheme: dark)');
  if (mq.addEventListener) mq.addEventListener('change', updateButton);
})();

// «Mi cuenta» solo en secciones con publicaciones del usuario, no en portada.
// En profesionales y directorio no sale identificarse ni Mi cuenta.
(function () {
  var route = location.pathname.split('/').pop() || 'index.html';
  var accountPages = ['particulares.html','actividades.html','cocoche.html','empleo.html'];
  if (accountPages.indexOf(route) === -1) return;
  const initAccount = () => import("./infoespinar-cuenta.js?v=20261217n").then(m=>m.attachAccountBar()).catch(()=>{});
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",initAccount,{once:true});
  else initAccount();
})();
