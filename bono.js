(function () {
  'use strict';
  var T = window.Tienda, el = T.el, box = document.getElementById('bono');
  var STAFF = 'https://nataliogc.github.io/Grupos/Tienda-Bonos.html#';
  var LABEL = { ACTIVO: 'Listo para usar', CANJEADO: 'Ya utilizado', CADUCADO: 'Caducado', ANULADO: 'Anulado' };

  function ask(message) {
    var input = el('input', { type: 'text', required: true, autocomplete: 'off', autocapitalize: 'characters', placeholder: 'GUA-XXXX-XXXX-XXXX', maxlength: 40 });
    box.replaceChildren(el('h1', { text: 'Consultar un bono' }), el('p', { text: 'Escribe el código para ver su saldo y su caducidad.' }),
      el('form', { onsubmit: function (e) { e.preventDefault(); location.hash = input.value.trim(); } },
        el('label', { class: 'field' }, el('span', { text: 'Código del bono' }), input), el('p', { class: 'err', role: 'alert', text: message || '' }), el('button', { class: 'primary', text: 'Consultar' })));
  }
  function qr(code) {
    var q = qrcode(0, 'M'); q.addData('https://tienda.hotelguadiana.es/bono.html#' + code); q.make();
    return el('img', { class: 'qr', src: q.createDataURL(8, 0), alt: 'Código QR del bono' });
  }
  function show(v) {
    document.title = v.name + ' · Sercotel Guadiana';
    var balance = v.type !== 'experiencia' && v.remainingCents !== v.valueCents;
    box.replaceChildren(
      el('article', { class: 'voucher' + (v.status === 'ACTIVO' ? '' : ' off') },
        el('div', { class: 'voucher-main' },
          el('p', { class: 'state', text: (v.test ? 'BONO DE PRUEBA · ' : '') + (LABEL[v.status] || v.status) }),
          el('h1', { text: v.name }),
          v.to && el('p', { class: 'to' }, 'Para ', el('strong', { text: v.to })),
          v.message && el('p', { class: 'message pre', text: v.message }),
          v.to && el('p', { class: 'muted', text: 'De parte de ' + v.from }),
          v.includes.length > 0 && el('ul', { class: 'ticks' }, v.includes.map(function (x) { return el('li', { text: x }); })),
          el('dl', {}, v.type !== 'experiencia' && el('div', {}, el('dt', { text: balance ? 'Saldo disponible' : 'Valor' }), el('dd', { text: T.euros(v.remainingCents) + (balance ? ' de ' + T.euros(v.valueCents) : '') })),
            el('div', {}, el('dt', { text: 'Válido hasta' }), el('dd', { text: T.fecha(v.expiresOn) })))),
        el('div', { class: 'voucher-code' }, qr(v.code), el('strong', { text: v.code }), el('span', { text: 'Enséñalo en recepción' }))),
      v.conditions && el('p', { class: 'pre muted small', text: v.conditions }),
      el('p', { class: 'muted small', text: 'Sercotel Guadiana · C/ Guadiana, 36 · 13002 Ciudad Real · Tel. 926 22 33 13 · info@hotelguadiana.es' }),
      el('div', { class: 'actions no-print' }, el('button', { type: 'button', class: 'primary', text: 'Imprimir o guardar en PDF', onclick: function () { window.print(); } }),
        el('a', { class: 'link', href: STAFF + v.code, text: 'Personal del hotel: canjear' })));
  }
  function load() {
    var code = decodeURIComponent(location.hash.slice(1));
    if (!code) return ask();
    box.replaceChildren(el('p', { class: 'muted', text: 'Buscando el bono…' }));
    T.api('bono', { code: code }).then(show).catch(function (e) { ask(e.message); });
  }
  window.addEventListener('hashchange', load);
  load();
})();
