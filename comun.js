/* Tienda Sercotel Guadiana — piezas comunes. Todo el texto se escribe con textContent, nunca como HTML. */
(function () {
  'use strict';
  var API = 'https://us-central1-gest-grupos-hotel.cloudfunctions.net/tiendaGuadiana';
  var DOCS = 'https://firestore.googleapis.com/v1/projects/gest-grupos-hotel/databases/(default)/documents/';

  function el(tag, props) {
    var n = document.createElement(tag);
    Object.keys(props || {}).forEach(function (k) {
      var v = props[k];
      if (v == null || v === false) return;
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), v);
      else if (k === 'value') n.value = v;
      else n.setAttribute(k, v === true ? '' : v);
    });
    for (var i = 2; i < arguments.length; i++) [].concat(arguments[i]).forEach(function (c) { if (c != null && c !== false) n.append(c); });
    return n;
  }
  function euros(c) {
    return (c / 100).toLocaleString('es-ES', { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2, useGrouping: 'always' }) + '\u00a0€';
  }
  function fecha(d) { return String(d || '').split('-').reverse().join('/'); }
  function hoy() { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }

  function api(action, data) {
    return fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ action: action }, data)) })
      .catch(function () { throw new Error('No hay conexión con la tienda. Inténtalo de nuevo.'); })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) {
          if (r.ok) return j;
          var e = new Error(j.error || 'La tienda no responde. Inténtalo de nuevo en unos minutos.');
          e.status = r.status; throw e;
        });
      });
  }
  /* El catálogo se lee directamente de la base de datos (una lectura); si falla, lo da el servidor. */
  function catalogo() {
    return fetch(DOCS + 'shop_public/guadiana').then(function (r) {
      if (!r.ok) throw new Error('sin catálogo');
      return r.json();
    }).then(function (d) { return JSON.parse(d.fields.json.stringValue); })
      .catch(function () { return fetch(API).then(function (r) { if (!r.ok) throw new Error(); return r.json(); }); });
  }
  /* Las fotos no cambian nunca de identificador, así que se guardan en el navegador. */
  function foto(id) {
    var url = DOCS + 'shop_images/' + encodeURIComponent(id);
    var store = window.caches ? caches.open('tienda-fotos-1').catch(function () { return null; }) : Promise.resolve(null);
    return store.then(function (c) {
      return (c ? c.match(url) : Promise.resolve()).then(function (hit) {
        if (hit) return hit.json();
        return fetch(url).then(function (r) {
          if (!r.ok) throw new Error('sin foto');
          if (c) c.put(url, r.clone()).catch(function () {});
          return r.json();
        });
      });
    }).then(function (d) {
      var s = d.fields.data.stringValue;
      if (!/^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(s)) throw new Error('foto no válida');
      return s;
    });
  }
  window.Tienda = { el: el, euros: euros, fecha: fecha, hoy: hoy, api: api, catalogo: catalogo, foto: foto };
})();
