(function () {
  'use strict';
  var T = window.Tienda, el = T.el, euros = T.euros;
  var $ = function (id) { return document.getElementById(id); };
  var KEY = 'guadiana-carrito-1';
  /* Con ?privada se activa el botón aunque la tienda esté cerrada; el servidor solo acepta los correos autorizados. */
  var PRIVADA = new URLSearchParams(location.search).has('privada');
  var shop = null, cart = [], buyer = { name: '', email: '', phone: '' }, accepted = {};
  try { cart = JSON.parse(localStorage.getItem(KEY)) || []; } catch (_) {}
  if (!Array.isArray(cart)) cart = [];

  function save() { try { localStorage.setItem(KEY, JSON.stringify(cart)); } catch (_) {} badge(); }
  function badge() { $('carrito-n').textContent = cart.reduce(function (s, l) { return s + l.qty; }, 0); }
  function find(id) { return shop && shop.products.find(function (p) { return p.id === id; }); }
  function onSale(p) { var d = T.hoy(); return !p.soldOut && !!p.conditions && (!p.saleFrom || p.saleFrom <= d) && (!p.saleTo || p.saleTo >= d) && (!p.expiresOn || p.expiresOn >= d); }
  function unit(l) { var p = find(l.id); return !p ? 0 : p.type === 'libre' ? l.amountCents : p.priceCents; }
  function priceText(p) { return p.type === 'libre' ? 'Desde ' + euros(p.minCents) : euros(p.priceCents); }
  function valid(p) { return p.expiresOn ? 'Válido hasta el ' + T.fecha(p.expiresOn) : 'Válido ' + (p.validityMonths === 1 ? '1 mes' : p.validityMonths + ' meses') + ' desde la compra'; }

  /* Sin foto se dibuja un vale con su importe */
  function picture(p, eager) {
    var box = el('div', { class: 'pic' + (p.type === 'experiencia' ? ' exp' : '') });
    box.append(el('span', { class: 'pic-value', text: p.type === 'libre' ? 'Tú eliges' : euros(p.priceCents), 'aria-hidden': 'true' }));
    if (p.imageId) {
      var load = function () {
        T.foto(p.imageId).then(function (src) {
          var img = el('img', { alt: '', src: src });
          img.decode().catch(function () {}).then(function () { box.replaceChildren(img); });
        }).catch(function () {});
      };
      if (eager || !window.IntersectionObserver) load();
      else {
        var io = new IntersectionObserver(function (e) { if (e.some(function (x) { return x.isIntersecting; })) { io.disconnect(); load(); } }, { rootMargin: '300px' });
        io.observe(box);
      }
    }
    return box;
  }

  function card(p) {
    var ok = onSale(p);
    return el('li', { class: 'card' + (ok ? '' : ' off') },
      picture(p),
      el('div', { class: 'card-body' },
        el('h3', {}, el('button', { type: 'button', class: 'card-link', text: p.name, onclick: function () { openProduct(p); } })),
        p.short && el('p', { text: p.short }),
        el('div', { class: 'card-foot' }, el('strong', { text: ok ? priceText(p) : (p.soldOut ? 'Agotado' : 'No disponible') }), ok && el('span', { class: 'fake-button', text: 'Elegir', 'aria-hidden': 'true' }))));
  }

  function renderCatalog() {
    var box = $('catalogo');
    box.setAttribute('aria-busy', 'false');
    $('titulo').textContent = shop.settings.title;
    $('entradilla').textContent = shop.settings.intro;
    $('contacto').textContent = [shop.settings.contactPhone && 'Tel. ' + shop.settings.contactPhone, shop.settings.contactEmail].filter(Boolean).join(' · ');
    if (!shop.products.length) { box.replaceChildren(el('p', { class: 'muted', text: 'Estamos preparando los bonos. Vuelve pronto.' })); return; }
    var groups = [];
    shop.products.forEach(function (p) {
      var g = groups.find(function (x) { return x.name === p.category; });
      if (!g) groups.push(g = { name: p.category, items: [] });
      g.items.push(p);
    });
    box.replaceChildren.apply(box, groups.map(function (g) {
      return el('section', { class: 'group' }, (g.name || groups.length > 1) && el('h2', { text: g.name || 'Otros bonos' }), el('ul', { class: 'cards' }, g.items.map(card)));
    }));
    var legal = [['Devoluciones', shop.settings.refunds],
      ['Pago seguro', 'El pago se realiza en la pasarela segura de Redsys. El hotel no recibe ni guarda los datos de tu tarjeta.'], ['Datos personales', shop.settings.privacy]];
    $('condiciones').replaceChildren.apply($('condiciones'), legal.filter(function (x) { return x[1]; }).map(function (x) {
      return el('div', {}, el('h2', { text: x[0] }), el('p', { class: 'pre', text: x[1] }));
    }));
  }

  function field(label, input, help) { return el('label', { class: 'field' }, el('span', { text: label }), input, help && el('small', { text: help })); }
  function closer(d) { return el('button', { type: 'button', class: 'close', 'aria-label': 'Cerrar', text: '×', onclick: function () { d.close(); } }); }

  function openProduct(p) {
    var d = $('ficha'), ok = onSale(p);
    var amount = p.type === 'libre' && el('input', { type: 'number', inputmode: 'decimal', min: p.minCents / 100, max: p.maxCents / 100, step: '1', required: true, placeholder: String(p.minCents / 100) });
    var qty = el('select', {}, Array.from({ length: 10 }, function (_, i) { return el('option', { value: i + 1, text: i + 1 }); }));
    var to = el('input', { type: 'text', maxlength: 60, autocomplete: 'off' });
    var msg = el('textarea', { maxlength: 300, rows: 3 });
    var form = el('form', { onsubmit: function (e) {
      e.preventDefault();
      cart.push({ id: p.id, qty: Number(qty.value), amountCents: amount ? Math.round(Number(amount.value) * 100) : undefined, gift: { to: to.value.trim(), message: msg.value.trim() } });
      if (cart.length > 10) { cart.pop(); err.textContent = 'El carrito admite 10 bonos distintos. Termina esta compra y haz otra.'; return; }
      save(); d.close(); openCart();
    } });
    var err = el('p', { class: 'err', role: 'alert' });
    if (ok) form.append.apply(form, [
      amount && field('¿Cuánto quieres regalar? (€)', amount, 'Entre ' + euros(p.minCents) + ' y ' + euros(p.maxCents)),
      field('Cantidad', qty),
      el('details', { class: 'gift' }, el('summary', { text: 'Es para regalar' }),
        field('¿Para quién es?', to), field('Mensaje para el bono', msg, 'Aparece impreso en el bono. Lo recibes tú para entregarlo cuando quieras.')),
      err, el('button', { class: 'primary', text: 'Añadir al carrito' })
    ].filter(Boolean));
    else form.append(el('p', { class: 'muted', text: p.soldOut ? 'Este bono está agotado.' : 'Este bono no está a la venta ahora mismo.' }));
    d.replaceChildren(closer(d), picture(p, true), el('div', { class: 'sheet' },
      el('h2', { id: 'ficha-t', text: p.name }), el('p', { class: 'price', text: priceText(p) }),
      p.description ? el('p', { class: 'pre', text: p.description }) : p.short && el('p', { text: p.short }),
      p.includes.length > 0 && el('div', {}, el('h3', { text: 'Incluye' }), el('ul', { class: 'ticks' }, p.includes.map(function (x) { return el('li', { text: x }); }))),
      el('p', { class: 'muted', text: valid(p) }), form,
      p.conditions && el('div', {}, el('h3', { text: 'Condiciones de este bono' }), el('p', { class: 'pre muted', text: p.conditions }))));
    d.showModal(); d.scrollTop = 0;
  }

  function openCart() { renderCart(); if (!$('carrito').open) $('carrito').showModal(); }
  function renderCart() {
    var d = $('carrito');
    if (shop) { var n = cart.length; cart = cart.filter(function (l) { var p = find(l && l.id); return p && onSale(p) && unit(l) > 0; }); if (cart.length !== n) save(); }
    var total = cart.reduce(function (s, l) { return s + unit(l) * l.qty; }, 0);
    var body = el('div', { class: 'sheet' }, el('h2', { id: 'carrito-t', text: 'Tu carrito' }));
    d.replaceChildren(closer(d), body);
    if (!cart.length) { body.append(el('p', { class: 'muted', text: 'Todavía no has añadido ningún bono.' }), el('button', { type: 'button', class: 'secondary', text: 'Ver los bonos', onclick: function () { d.close(); } })); return; }
    body.append(el('ul', { class: 'lines' }, cart.map(function (l, i) {
      var p = find(l.id);
      var change = function (by) { l.qty = Math.max(1, Math.min(10, l.qty + by)); save(); renderCart(); };
      return el('li', {}, el('div', { class: 'line-main' }, el('strong', { text: p.name }), el('span', { text: euros(unit(l) * l.qty) })),
        l.gift && l.gift.to && el('div', { class: 'muted', text: 'Para ' + l.gift.to }),
        el('div', { class: 'line-qty' },
          el('button', { type: 'button', 'aria-label': 'Quitar una unidad de ' + p.name, text: '−', disabled: l.qty <= 1, onclick: function () { change(-1); } }), el('span', { text: l.qty }),
          el('button', { type: 'button', 'aria-label': 'Añadir una unidad de ' + p.name, text: '+', disabled: l.qty >= 10, onclick: function () { change(1); } }),
          el('button', { type: 'button', class: 'link', 'aria-label': 'Eliminar ' + p.name, text: 'Eliminar', onclick: function () { cart.splice(i, 1); save(); renderCart(); } })));
    })), el('div', { class: 'total' }, el('span', { text: 'Total' }), el('strong', { text: euros(total) })));

    var name = el('input', { type: 'text', maxlength: 60, minlength: 2, autocomplete: 'name', required: true, value: buyer.name, oninput: function () { buyer.name = name.value; } });
    var phone = el('input', { type: 'tel', maxlength: 30, autocomplete: 'tel', required: true, value: buyer.phone, oninput: function () { buyer.phone = phone.value; } });
    var email = el('input', { type: 'email', maxlength: 120, autocomplete: 'email', required: true, value: buyer.email, oninput: function () { buyer.email = email.value; } });
    /* Cada bono lleva sus condiciones: se leen aquí y se aceptan una a una. */
    var terms = cart.map(function (l) { return find(l.id); }).filter(function (p, i, all) { return all.indexOf(p) === i; }).map(function (p) {
      var box = el('input', { type: 'checkbox', required: true, checked: accepted[p.id] === p.conditionsId, onchange: function () { accepted[p.id] = box.checked ? p.conditionsId : ''; } });
      return el('section', { class: 'terms' }, el('h3', { text: 'Condiciones de «' + p.name + '»' }), el('p', { class: 'pre', tabindex: 0, text: p.conditions + '\n' + valid(p) + '.' }),
        el('label', { class: 'check' }, box, el('span', { text: 'He leído y acepto las condiciones de este bono.' })));
    });
    var err = el('p', { class: 'err', role: 'alert' });
    var closed = !shop.open && !shop.test && !PRIVADA;
    var pay = el('button', { class: 'primary', text: closed ? 'La tienda abrirá pronto' : 'Pagar ' + euros(total) + ' con tarjeta', disabled: closed });
    body.append(el('form', { onsubmit: function (e) {
      e.preventDefault(); err.textContent = ''; pay.disabled = true;
      var label = pay.textContent; pay.textContent = 'Conectando con el banco…';
      T.api('comprar', { items: cart, name: name.value.trim(), email: email.value.trim(), phone: phone.value.trim(), accepted: accepted }).then(function (r) {
        if (!/^https:\/\/sis(-t)?\.redsys\.es(:25443)?\//.test(r.action)) throw new Error('No se pudo iniciar el pago.');
        var f = el('form', { method: 'POST', action: r.action, hidden: true }, ['Ds_SignatureVersion', 'Ds_MerchantParameters', 'Ds_Signature'].map(function (k) { return el('input', { type: 'hidden', name: k, value: r[k] }); }));
        document.body.append(f); f.submit();
      }).catch(function (x) { err.textContent = x.message; pay.disabled = false; pay.textContent = label; });
    } }, field('Nombre y apellidos', name), field('Email', email, 'Revísalo bien: es donde queda registrada tu compra.'), field('Teléfono', phone, 'Solo para avisarte si hay algún problema con tu compra.'),
      terms, el('p', { class: 'muted small', text: 'Si tienes derecho a desistir, puedes hacerlo durante 14 días naturales con el botón «Desistir del contrato aquí», al pie de esta web. No se aplica a los servicios con fecha concreta.' }),
      err, pay, el('p', { class: 'muted small', text: 'Pago seguro con Redsys' })));
  }

  /* Vuelta del banco */
  function result() {
    var q = new URLSearchParams(location.search), st = q.get('pago');
    if (!st) return;
    var pedido = q.get('pedido') || '', token = q.get('t') || '';
    history.replaceState(null, '', location.pathname);
    var box = $('aviso');
    if (st !== 'ok') { box.replaceChildren(el('div', { class: 'msg ko' }, el('h2', { text: 'El pago no se ha completado' }), el('p', { text: 'No se ha realizado ningún cargo. Tu carrito sigue guardado y puedes intentarlo de nuevo.' }))); return; }
    var card = el('div', { class: 'msg ok' }, el('h2', { text: 'Estamos preparando tu bono…' }), el('p', { text: 'Pedido ' + pedido }));
    box.replaceChildren(card);
    var tries = 0;
    (function ask() {
      T.api('pedido', { pedido: pedido, token: token }).then(function (o) {
        if (o.vouchers.length) {
          cart = []; save();
          card.replaceChildren(el('h2', { text: 'Gracias por tu compra' }),
            el('p', { text: o.emailSent ? 'Te hemos enviado ' + (o.vouchers.length > 1 ? 'los bonos' : 'el bono') + ' a ' + o.email + '. También puedes ' + (o.vouchers.length > 1 ? 'abrirlos' : 'abrirlo') + ' aquí:' : 'Abre y guarda ' + (o.vouchers.length > 1 ? 'cada bono: son tus justificantes.' : 'tu bono: es tu justificante.') }),
            el('ul', { class: 'result' }, o.vouchers.map(function (v) {
              return el('li', {}, el('span', {}, el('strong', { text: v.name }), v.to && ' para ' + v.to, el('br'), el('span', { text: v.code })), el('a', { class: 'secondary', href: 'bono.html#' + v.code, target: '_blank', rel: 'noopener', text: 'Ver bono' }));
            })), el('p', { class: 'small' }, 'Pedido ' + pedido + ' · ', el('a', { href: 'desistir.html#' + pedido, text: 'Desistir del contrato aquí' })));
        } else retry();
      }).catch(retry);
      function retry() {
        if (++tries < 8) return setTimeout(ask, 2500);
        card.replaceChildren(el('h2', { text: 'Estamos confirmando tu pago con el banco' }), el('p', { text: 'Está tardando más de lo normal. No vuelvas a pagar. Escríbenos a info@hotelguadiana.es con este número de pedido: ' + pedido }));
      }
    })();
  }

  $('abrir-carrito').addEventListener('click', openCart);
  document.querySelectorAll('dialog').forEach(function (d) { d.addEventListener('click', function (e) { if (e.target === d) d.close(); }); });
  badge(); result();
  $('abrir-carrito').disabled = true;
  /* Enlace directo a un bono: ?bono=IDENTIFICADOR abre su ficha. */
  function direct() {
    var id = new URLSearchParams(location.search).get('bono');
    if (!id) return;
    var p = find(id);
    if (p) openProduct(p);
    else $('catalogo').before(el('p', { class: 'notice', text: 'El bono de ese enlace ya no está disponible. Estos son los que hay ahora.' }));
  }
  T.catalogo().then(function (c) {
    shop = c; $('abrir-carrito').disabled = false; renderCatalog();
    if (!c.open) $('catalogo').before(el('p', { class: 'notice', text: c.test ? 'Tienda en pruebas: todavía no se puede comprar.' : 'La tienda está cerrada en este momento. Puedes ver los bonos, pero no comprarlos.' }));
    direct();
  }).catch(function () {
    $('catalogo').setAttribute('aria-busy', 'false');
    $('catalogo').replaceChildren(el('p', { text: 'No hemos podido cargar los bonos. Comprueba tu conexión y vuelve a intentarlo.' }), el('button', { type: 'button', class: 'secondary', text: 'Reintentar', onclick: function () { location.reload(); } }));
  });
})();
