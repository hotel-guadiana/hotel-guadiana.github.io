/* Desistimiento en línea: declaración, confirmación y acuse. No pide más datos que los necesarios. */
(function () {
  'use strict';
  var T = window.Tienda, el = T.el, box = document.getElementById('desistir');
  var data = { name: '', contract: '', email: '' };
  try { data.contract = decodeURIComponent(location.hash.slice(1)); } catch (_) {}
  history.replaceState(null, '', location.pathname);

  function field(label, key, props, help) {
    var i = el('input', Object.assign({ required: true, value: data[key], oninput: function () { data[key] = i.value.trim(); } }, props));
    return el('label', { class: 'field' }, el('span', { text: label }), i, help && el('small', { text: help }));
  }
  function summary() {
    return el('dl', {}, [['Nombre', data.name], ['Pedido o bono', data.contract], ['Correo para la confirmación', data.email]].map(function (x) { return [el('dt', { text: x[0] }), el('dd', { text: x[1] })]; }).flat());
  }
  function focus(n) { n.setAttribute('tabindex', '-1'); n.focus(); }
  function ask(message) {
    var title = el('h1', { text: 'Desistir del contrato' });
    box.replaceChildren(title, el('p', { text: 'Si compraste un bono en esta web, puedes cancelar la compra durante los 14 días naturales siguientes, sin dar explicaciones. Los servicios con fecha concreta no tienen este derecho.' }),
      el('form', { onsubmit: function (e) { e.preventDefault(); confirmStep(); } },
        field('Nombre y apellidos', 'name', { type: 'text', minlength: 2, maxlength: 60, autocomplete: 'name' }),
        field('Número de pedido o código del bono', 'contract', { type: 'text', minlength: 12, maxlength: 80, autocomplete: 'off' }, 'Con el número de pedido desistes de toda la compra. Con el código GUA, solo de ese bono.'),
        field('Correo electrónico', 'email', { type: 'email', maxlength: 120, autocomplete: 'email' }, 'Ahí te enviaremos el justificante. Usa el mismo de la compra si puedes.'),
        el('p', { class: 'err', role: 'alert', text: message || '' }), el('button', { class: 'primary', text: 'Continuar' })));
    if (message) focus(title);
  }
  function confirmStep() {
    var title = el('h1', { text: 'Revisa los datos' }), err = el('p', { class: 'err', role: 'alert' });
    var go = el('button', { type: 'button', class: 'primary', text: 'Confirmar desistimiento', onclick: function () {
      go.disabled = true; err.textContent = '';
      T.api('desistir', data).then(done).catch(function (e) { if (e.status === 404 || e.status === 400) return ask(e.message); err.textContent = e.message; go.disabled = false; });
    } });
    box.replaceChildren(title, el('p', { text: 'Comunicas a Sercotel Guadiana que desistes de este contrato de compra.' }),
      el('div', { class: 'receipt' }, summary(), err, go, el('p', {}, el('button', { type: 'button', class: 'link', text: 'Cambiar los datos', onclick: function () { ask(); } }))));
    focus(title);
  }
  function done(r) {
    var when = new Date(r.at).toLocaleString('es-ES', { timeZone: 'Europe/Madrid', dateStyle: 'long', timeStyle: 'medium' }), title = el('h1', { text: 'Hemos recibido tu desistimiento' });
    data = { name: r.name, contract: r.contract, email: r.email };
    box.replaceChildren(title, el('p', { text: r.emailSent ? 'Te hemos enviado el justificante a ' + r.email + '.' : 'No hemos podido enviarte el correo ahora. Imprime o guarda este justificante.' }),
      el('div', { class: 'receipt' }, summary(), el('dl', {}, el('dt', { text: 'Presentado el' }), el('dd', { text: when + ' (hora peninsular)' }))),
      el('p', { text: 'Revisaremos la solicitud y te responderemos. Si procede, devolveremos el importe en la misma tarjeta en un máximo de 14 días naturales.' }),
      el('button', { type: 'button', class: 'secondary no-print', text: 'Imprimir o guardar en PDF', onclick: function () { window.print(); } }));
    focus(title);
  }
  ask();
})();
