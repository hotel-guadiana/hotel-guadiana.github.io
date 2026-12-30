(function () {
  'use strict';
  var T = window.Tienda, el = T.el, box = document.getElementById('bono');
  var LABEL = { CANJEADO: 'Este bono ya se ha utilizado', CADUCADO: 'Este bono ha caducado', ANULADO: 'Este bono está anulado' };

  function ask(message) {
    var input = el('input', { type: 'text', required: true, autocomplete: 'off', autocapitalize: 'characters', placeholder: 'GUA-XXXX-XXXX-XXXX', maxlength: 40 });
    box.replaceChildren(el('h1', { text: 'Consultar un bono' }), el('p', { text: 'Escribe el código que aparece junto al QR, el que empieza por GUA. Verás su saldo y su caducidad.' }),
      el('form', { onsubmit: function (e) { e.preventDefault(); location.hash = input.value.trim(); } },
        el('label', { class: 'field' }, el('span', { text: 'Código del bono' }), input), el('p', { class: 'err', role: 'alert', text: message || '' }), el('button', { class: 'primary', text: 'Consultar' })));
  }
  function qr(code) {
    var q = qrcode(0, 'M'); q.addData('https://tienda.hotelguadiana.es/bono.html#' + code); q.make();
    return el('img', { class: 'qr', src: q.createDataURL(8, 0), alt: 'Código QR del bono' });
  }
  function message(v) { return 'Hola: deseo utilizar mi bono para la reserva.\n\nBono: ' + v.name + '\nCódigo: ' + v.code + '\nFecha que me gustaría: \nPersonas: '; }
  function steps(v) {
    var list = ['Llama o escribe por WhatsApp al 926 22 33 13, o manda un correo a info@hotelguadiana.es.', 'Di que deseas utilizar tu bono para la reserva e indica el código: ' + v.code + '.', 'Te confirmamos la reserva según disponibilidad.', 'Puedes cancelar la reserva según las condiciones. Si no la cancelas a tiempo, el bono se dará por consumido.', 'Al llegar, enseña este código en el móvil o impreso.'
    ].concat(v.type === 'experiencia' ? ['Nosotros nos ocupamos del resto. ¡A disfrutar!'] :
      ['Si el servicio cuesta más que el saldo del bono, pagas la diferencia en el hotel a la entrada.', 'Si no lo gastas todo, el saldo que quede se guarda para otra visita.']);
    return el('section', { class: 'how no-print' }, el('h2', { text: 'Cómo canjearlo' }), el('ol', {}, list.map(function (x) { return el('li', { text: x }); })));
  }
  function show(v) {
    var ok = v.status === 'ACTIVO', money = v.type !== 'experiencia', partial = money && v.remainingCents !== v.valueCents;
    document.title = v.name + ' · Sercotel Guadiana';
    box.replaceChildren.apply(box, [
      el('p', { class: 'gift-hello' + (ok ? '' : ' off'), text: ok ? (v.to ? v.to + ', tienes un regalo' : 'Tu bono regalo') : (LABEL[v.status] || v.status) }),
      el('article', { class: 'gift' + (ok ? '' : ' off') },
        el('div', { class: 'gift-front' },
          v.test && el('p', { class: 'gift-test', text: 'Bono de prueba' }),
          el('p', { class: 'gift-hotel', text: 'Sercotel Guadiana · Ciudad Real' }),
          el('h1', { text: v.name }),
          v.message && el('p', { class: 'gift-message pre', text: v.message }),
          v.to && el('p', { class: 'gift-from', text: 'De parte de ' + v.from }),
          v.includes.length > 0 && el('ul', { class: 'ticks' }, v.includes.map(function (x) { return el('li', { text: x }); }))),
        el('div', { class: 'gift-back' }, qr(v.code),
          el('div', {}, el('strong', { class: 'gift-code', text: v.code }),
            money && el('p', {}, partial ? 'Te quedan ' : 'Valor: ', el('b', { text: T.euros(v.remainingCents) }), partial && ' de ' + T.euros(v.valueCents)),
            el('p', {}, 'Válido hasta el ', el('b', { text: T.fecha(v.expiresOn) })),
            ok && el('p', { class: 'small', text: 'Para canjearlo, llama o escribe por WhatsApp al 926 22 33 13, o manda un correo a info@hotelguadiana.es: di que deseas utilizar tu bono para la reserva e indica este código.' })))),
      ok && el('div', { class: 'actions no-print' }, el('button', { type: 'button', class: 'primary', text: 'Imprimir o guardar en PDF', onclick: function () { window.print(); } }),
        el('a', { class: 'secondary', href: 'tel:+34926223313', text: 'Llamar para reservar' }),
        el('a', { class: 'secondary', href: 'https://wa.me/34926223313?text=' + encodeURIComponent(message(v)), target: '_blank', rel: 'noopener', text: 'Reservar por WhatsApp' }),
        el('a', { class: 'secondary', href: 'mailto:info@hotelguadiana.es?subject=' + encodeURIComponent('Reserva con bono ' + v.code) + '&body=' + encodeURIComponent(message(v) + '\nTeléfono: '), text: 'Reservar por correo' })),
      ok && steps(v),
      v.conditions && el('p', { class: 'pre muted small', text: v.conditions }),
      el('p', { class: 'muted small', text: 'Sercotel Guadiana · C/ Guadiana, 36 · 13002 Ciudad Real · Tel. 926 22 33 13 · info@hotelguadiana.es' })
    ].filter(Boolean));
  }
  function load() {
    var code = decodeURIComponent(location.hash.slice(1));
    if (!code) return ask();
    if (/^\s*\d{4}(BONO[A-Z0-9]{4}|T[A-Z0-9]{7})\s*$/i.test(code)) return ask('Ese es el número de pedido. El código del bono empieza por GUA.');
    box.replaceChildren(el('p', { class: 'muted', text: 'Buscando el bono…' }));
    T.api('bono', { code: code }).then(show).catch(function (e) { ask(e.message); });
  }
  window.addEventListener('hashchange', load);
  load();
})();
