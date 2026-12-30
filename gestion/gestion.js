/* Gestión de la tienda de bonos de Sercotel Guadiana. Solo para el personal; independiente de Nexus Groups.
 * Todo pasa por la función tiendaPanel, que comprueba el perfil. Aquí solo se muestra lo que cada uno puede hacer. */
window.TIENDA_FIREBASE = { apiKey: "AIzaSyCqJsgkASst482SmtLV8x70qajtsay6PGY", authDomain: "gest-grupos-hotel.firebaseapp.com", projectId: "gest-grupos-hotel", storageBucket: "gest-grupos-hotel.firebasestorage.app", messagingSenderId: "323336953379", appId: "1:323336953379:web:cf6288c624520859001b96" };
window.TIENDA_MESACHEF = { apiKey: "AIzaSyAXv_wKD48EFDe8FBQ-6m0XGUNoxSRiTJY", authDomain: "mesa-chef-prod.firebaseapp.com", projectId: "mesa-chef-prod", appId: "1:43170330072:web:bcdd09e39930ad08bf2ead" };
(function () {
  'use strict';
  const API = 'https://us-central1-gest-grupos-hotel.cloudfunctions.net/tiendaPanel';
  const $ = id => document.getElementById(id);
  const state = { data: null, tab: '', sales: null, from: '', to: '', voucher: null };
  const images = new Map();
  let stopCamera = () => {};

  function el(tag, props = {}, ...children) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'text') n.textContent = v;
      else if (k === 'class') n.className = v;
      else if (k === 'value' || k === 'checked') n[k] = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    }
    n.append(...children.flat().filter(c => c != null && c !== false));
    return n;
  }
  const euros = c => (c / 100).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' }) + ' €';
  const fecha = d => String(d || '').split('-').reverse().join('/');
  const hora = iso => new Date(iso).toLocaleString('es-ES', { timeZone: 'Europe/Madrid', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const hoy = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  /** «12,50» → 1250. Devuelve NaN si no es un importe. */
  const aCentimos = v => {
    const s = String(v).trim().replace(/\s|€/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.');
    return /^\d+(\.\d{1,2})?$/.test(s) ? Math.round(Number(s) * 100) : NaN;
  };
  const deCentimos = c => (c ? (c / 100).toFixed(2).replace('.', ',').replace(/,00$/, '') : '');
  const nuevoId = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(16).slice(2));

  function notice(message, bad) { $('notice').textContent = message || ''; $('notice').classList.toggle('is-error', !!bad); }
  const sessions = []; // cuentas de Nexus/tienda y de MesaChef
  async function api(action, data) {
    const user = sessions.map(a => a.currentUser).find(Boolean);
    if (!user) throw new Error('Inicia sesión de nuevo.');
    let r;
    try {
      r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await user.getIdToken() }, body: JSON.stringify({ action, ...data }) });
    } catch (_) { throw new Error('No hay conexión con el servidor de la tienda.'); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'El servidor de la tienda no responde.');
    return j;
  }
  /** Bloquea el botón mientras trabaja y enseña el error donde toca. */
  async function busy(button, errorBox, fn) {
    if (button.disabled) return;
    button.disabled = true;
    if (errorBox) errorBox.textContent = '';
    try { await fn(); } catch (e) { if (errorBox) errorBox.textContent = e.message; else notice(e.message, true); } finally { button.disabled = false; }
  }
  const field = (label, input, help) => { input.classList.add('g-field'); return el('label', {}, label, input, help && el('small', { class: 'g-help', text: help })); };
  const button = (text, onclick, cls = '') => el('button', { type: 'button', class: 'g-button ' + cls, text, onclick });
  const BADGE = { ACTIVO: 'active', PAGADO: 'active', CANJEADO: 'closed', CADUCADO: 'draft', PENDIENTE: 'draft', DENEGADO: 'closed', ANULADO: 'bad', DEVUELTO: 'bad', DEVUELTO_PARCIAL: 'bad', REVISAR: 'bad' };
  const NAMES = { ACTIVO: 'Activo', PAGADO: 'Pagado', CANJEADO: 'Canjeado', CADUCADO: 'Caducado', PENDIENTE: 'Sin pagar', DENEGADO: 'Pago denegado', ANULADO: 'Anulado', DEVUELTO: 'Devuelto', DEVUELTO_PARCIAL: 'Devuelto en parte', REVISAR: 'Revisar' };
  const badge = s => el('span', { class: 'g-badge g-badge-' + (BADGE[s] || 'closed'), text: NAMES[s] || s });

  function thumb(p) {
    const box = el('div', { class: 't-thumb', text: p.type === 'libre' ? 'Importe libre' : p.priceCents ? euros(p.priceCents) : 'Sin foto' });
    if (p.imageId) {
      if (!images.has(p.imageId)) images.set(p.imageId, window.Tienda.foto(p.imageId).catch(() => ''));
      images.get(p.imageId).then(src => { if (/^data:image\/(webp|jpeg|png);base64,/.test(src)) box.replaceChildren(el('img', { alt: '', src })); });
    }
    return box;
  }

  // ───────────── Canjear ─────────────
  function viewRedeem(view) {
    const input = el('input', { type: 'text', class: 't-code', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', placeholder: 'GUA-XXXX-XXXX-XXXX', value: state.voucher ? state.voucher.code : '' });
    const err = el('p', { class: 't-error', role: 'alert' });
    const result = el('div', { 'aria-live': 'polite' });
    const go = el('button', { class: 'g-button g-primary', text: 'Buscar' });
    const camera = el('div');
    const search = () => busy(go, err, async () => {
      result.replaceChildren(); state.voucher = null;
      if (!input.value.trim()) throw new Error('Escribe o escanea el código del bono.');
      state.voucher = await api('buscarBono', { code: input.value });
      input.value = state.voucher.code;
      result.replaceChildren(voucherCard(state.voucher, v => { state.voucher = v; }));
    });
    view.replaceChildren(
      el('h2', { text: 'Canjear el bono de un cliente' }), el('p', { class: 't-soft', text: 'Descuenta lo que ha gastado. El cliente no ve esta pantalla.' }),
      el('form', { class: 't-row', onsubmit: e => { e.preventDefault(); search(); } }, el('div', { class: 'grow' }, field('Código del bono', input, 'Escríbelo, usa el lector o escanea el QR con la cámara del móvil.')),
        el('div', { class: 't-row' }, go, 'BarcodeDetector' in window && navigator.mediaDevices ? button('Usar cámara', () => scan(camera, code => { input.value = code; search(); })) : null)),
      err, camera, result);
    if (state.voucher) result.replaceChildren(voucherCard(state.voucher, v => { state.voucher = v; }));
    const code = decodeURIComponent(location.hash.slice(1));
    if (code) { history.replaceState(null, '', location.pathname + location.search); input.value = code; search(); } else input.focus();
  }

  async function scan(box, found) {
    stopCamera();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      const video = el('video', { class: 't-video', muted: true, playsinline: true });
      let on = true;
      stopCamera = () => { on = false; stream.getTracks().forEach(t => t.stop()); box.replaceChildren(); stopCamera = () => {}; };
      video.srcObject = stream;
      box.replaceChildren(video, button('Cerrar cámara', () => stopCamera()));
      await video.play();
      const detector = new BarcodeDetector({ formats: ['qr_code'] });
      while (on) {
        const [hit] = await detector.detect(video).catch(() => []);
        if (on && hit) { stopCamera(); found(hit.rawValue); return; }
        await new Promise(r => setTimeout(r, 250));
      }
    } catch (_) { stopCamera(); notice('No se puede usar la cámara. Escribe el código.', true); }
  }

  const MOVES = { canje: 'Canje', deshacer: 'Canje deshecho', caducidad: 'Cambio de caducidad', anulacion: 'Anulado', devolucion: 'Dinero devuelto al cliente', desistimiento: 'Anulado por desistimiento' };
  function voucherCard(v, changed) {
    const me = state.data.me, box = el('article', { class: 't-voucher' + (v.statusNow === 'ACTIVO' ? '' : ' is-bad') });
    const err = el('p', { class: 't-error', role: 'alert' });
    const update = next => { changed(next); state.sales = null; box.replaceWith(voucherCard(next, changed)); };
    const run = (b, action, data) => busy(b, err, async () => update(await api(action, { code: v.code, ...data })));
    const single = v.type === 'experiencia';
    const actions = el('div', { class: 't-row' });
    if (v.withdrawal) err.textContent = 'El cliente ha pedido desistir de esta compra. No lo canjees: avisa a gestión.';
    else if (v.statusNow === 'ACTIVO' && me.canRedeem) {
      // Una misma petición no descuenta dos veces aunque se repita por un corte de conexión.
      const request = nuevoId();
      const amount = el('input', { type: 'text', inputmode: 'decimal', value: single ? '' : deCentimos(v.remainingCents) });
      const note = el('input', { type: 'text', maxlength: 120, placeholder: 'Reserva, mesa, ticket…' });
      const use = button(single ? 'Marcar como usado' : 'Descontar del bono', () => {
        const cents = single ? v.remainingCents : aCentimos(amount.value);
        if (!single && !(cents > 0)) { err.textContent = 'Escribe un importe, por ejemplo 12,50.'; return; }
        if (!window.confirm(single ? `¿Marcar «${v.name}» como usado?` : `¿Descontar ${euros(cents)} de este bono?`)) return;
        run(use, 'canjear', { cents, note: note.value, request });
      }, 't-ok');
      actions.append(...[!single && field('Importe usado (€)', amount), field('Nota (opcional)', note), use].filter(Boolean));
    }
    const manage = el('div', { class: 't-row' });
    if (me.canManage && v.status !== 'ANULADO') {
      const date = el('input', { type: 'date', value: v.expiresOn, min: hoy() });
      const extend = button('Cambiar caducidad', () => run(extend, 'ampliarCaducidad', { expiresOn: date.value }));
      manage.append(field('Válido hasta', date), extend);
      if (v.status === 'ACTIVO') {
        const cancel = button('Anular bono', () => {
          const reason = window.prompt('Motivo de la anulación (no devuelve el dinero al cliente):');
          if (reason !== null) run(cancel, 'anularBono', { reason });
        }, 't-danger');
        manage.append(cancel);
      }
    }
    box.append(el('header', {}, el('div', {}, el('h2', { text: v.name }), el('div', { class: 't-soft', text: v.code })), el('div', { class: 't-row' }, v.test && el('span', { class: 'g-badge g-badge-draft', text: 'Bono de prueba' }), badge(v.statusNow))),
      el('div', {},
        el('div', {}, el('div', { class: 't-balance', text: single ? (v.remainingCents ? 'Sin usar' : 'Usado') : euros(v.remainingCents) }), el('div', { class: 't-soft', text: (single ? 'Valor ' : 'Saldo, de un total de ') + euros(v.valueCents) + ' · Válido hasta el ' + fecha(v.expiresOn) })),
        v.includes.length ? el('div', {}, el('h3', { text: 'Incluye' }), el('ul', {}, v.includes.map(x => el('li', { text: '· ' + x })))) : null,
        el('div', { class: 't-soft', text: `Comprado por ${v.buyerName} (${v.buyerEmail}) el ${hora(v.createdAt)}${v.to ? ' · Para ' + v.to : ''} · Pedido ${v.orderId}` }),
        v.conditions ? el('div', {}, el('h3', { text: v.acceptedAt ? 'Condiciones aceptadas el ' + hora(v.acceptedAt) : 'Condiciones' }), el('div', { class: 't-soft', style: 'white-space:pre-line', text: v.conditions })) : null,
        err, actions.childNodes.length ? actions : null,
        v.moves.length ? el('div', {}, el('h3', { text: 'Movimientos' }), el('ul', { class: 't-moves' }, v.moves.map(m => {
          const undo = m.type === 'canje' && !m.undone && me.canManage && v.status !== 'ANULADO' ? el('button', { type: 'button', class: 't-table-button', text: 'Deshacer', onclick: () => { if (window.confirm('¿Devolver ' + euros(m.cents) + ' al saldo del bono?')) run(undo, 'deshacerCanje', { request: m.request }); } }) : null;
          return el('li', {}, el('span', { text: `${MOVES[m.type] || m.type}${m.cents ? ' · ' + euros(m.cents) : ''}${m.undone ? ' (deshecho)' : ''}${m.note ? ' · ' + m.note : ''}` }), el('span', { class: 't-soft' }, `${m.by} · ${hora(m.at)} `, undo));
        }))) : null,
        manage.childNodes.length ? el('details', {}, el('summary', { text: 'Más opciones' }), manage) : null));
    return box;
  }

  // ───────────── Bonos en venta ─────────────
  const shopLink = p => 'https://tienda.hotelguadiana.es/?bono=' + encodeURIComponent(p.id);
  async function copyLink(p) {
    try { await navigator.clipboard.writeText(shopLink(p)); notice(`Enlace de «${p.name}» copiado. Pégalo en un correo o en WhatsApp.`); }
    catch (_) { window.prompt('Copia este enlace:', shopLink(p)); }
  }
  function viewProducts(view) {
    const { products, me } = state.data;
    const head = el('div', { class: 't-head' }, el('h2', { text: 'Bonos en venta' }), me.canManage && button('Nuevo bono', () => editProduct({ type: 'experiencia', validityMonths: 12, includes: [], visible: false, stock: null, order: products.length ? Math.min(9999, Math.max(...products.map(p => p.order)) + 10) : 10 }), 'g-primary'));
    if (!products.length) {
      const b = button('Empezar con los bonos actuales y algunos ejemplos', () => busy(b, null, async () => { await api('crearEjemplos'); await reload(); notice('Creados los bonos de 10, 25 y 50 € y tres ejemplos ocultos para que los adaptes.'); }), 't-ok');
      view.replaceChildren(head, el('p', { class: 't-soft', text: 'Todavía no hay ningún bono creado.' }), me.canManage ? b : '');
      return;
    }
    const today = hoy();
    view.replaceChildren(head, el('div', { class: 't-products' }, products.map(p => {
      const st = !p.visible ? ['Oculto', 'closed'] : !p.conditions ? ['Faltan condiciones', 'bad'] : p.stock != null && p.sold >= p.stock ? ['Agotado', 'bad'] : (p.saleTo && p.saleTo < today) || (p.expiresOn && p.expiresOn < today) ? ['Venta terminada', 'bad'] : p.saleFrom && p.saleFrom > today ? ['Desde el ' + fecha(p.saleFrom), 'draft'] : ['A la venta', 'active'];
      return el('div', { class: 't-product-box' }, el(me.canManage ? 'button' : 'div', { type: me.canManage ? 'button' : null, class: 't-product', onclick: me.canManage ? () => editProduct(p) : null }, thumb(p),
        el('div', {}, el('strong', { text: p.name }), el('span', { text: (p.type === 'libre' ? `De ${euros(p.minCents)} a ${euros(p.maxCents)}` : euros(p.priceCents)) + (p.category ? ' · ' + p.category : '') }),
          el('span', { text: `Vendidos: ${p.sold || 0}${p.stock != null ? ' de ' + p.stock : ''}` }), el('div', {}, el('span', { class: 'g-badge g-badge-' + st[1], text: st[0] })))),
        me.canManage && el('div', { class: 't-product-links' }, p.visible && [el('button', { type: 'button', class: 't-table-button', text: 'Copiar enlace', 'aria-label': 'Copiar enlace de ' + p.name, onclick: () => copyLink(p) }),
          el('a', { class: 't-table-button', href: 'https://wa.me/?text=' + encodeURIComponent(`${p.name} · Sercotel Guadiana\n${shopLink(p)}`), target: '_blank', rel: 'noopener', text: 'Enviar por WhatsApp' })],
          el('button', { type: 'button', class: 't-table-button t-danger', text: 'Eliminar', 'aria-label': 'Eliminar ' + p.name, onclick: e => removeProduct(p, e.currentTarget, null) })));
    })));
  }

  function removeProduct(p, b, errorBox, done) {
    const sold = p.sold ? `\n\nYa se ha vendido ${p.sold === 1 ? '1 vez' : p.sold + ' veces'}: lo que compraron los clientes sigue valiendo y no se borra de Ventas.` : '';
    if (!window.confirm(`¿Eliminar «${p.name}» de los bonos en venta? No se puede deshacer.${sold}`)) return;
    busy(b, errorBox, async () => { await api('borrarProducto', { id: p.id }); if (done) done(); await reload(); notice(`Eliminado: ${p.name}.`); });
  }

  /** Reduce la foto en el navegador: así cabe en la base de datos y carga rápido. */
  async function shrink(file) {
    const img = await createImageBitmap(file).catch(() => { throw new Error('No se puede leer esa foto. Usa JPG, PNG o WebP.'); });
    for (const [max, q] of [[1000, .8], [1000, .65], [800, .6], [640, .55]]) {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = el('canvas', { width: Math.max(1, Math.round(img.width * k)), height: Math.max(1, Math.round(img.height * k)) });
      const x = c.getContext('2d');
      x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
      const data = c.toDataURL('image/jpeg', q);
      if (data.length <= 260000) return data;
    }
    throw new Error('La foto es demasiado compleja. Prueba con otra.');
  }

  /** Condiciones propuestas según el tipo de bono. Son un punto de partida: se pueden cambiar y solo valen al guardar. */
  const DESISTIR = 'Puede desistir de la compra en 14 días naturales con el botón «Desistir del contrato aquí» de la web o escribiendo a info@hotelguadiana.es. Después no es reembolsable ni canjeable por dinero.';
  const PORTADOR = 'Puede usarlo quien presente el código. Guárdelo como si fuera dinero.';
  const CANCELAR = 'Puede cancelar su reserva según las condiciones de cancelación que se le indiquen al reservar. Si no la cancela según esas condiciones, el bono se dará por consumido.';
  const TERMS = {
    dinero: ['Vale por el importe indicado, para usar en los servicios de Sercotel Guadiana.', 'Se puede usar en varias veces: el saldo que quede se conserva hasta la caducidad.', 'Si el servicio contratado cuesta más que el saldo del bono, la diferencia se paga en el hotel a la entrada.',
      'Para canjearlo hay que llamar o escribir por WhatsApp al 926 22 33 13, o mandar un correo a info@hotelguadiana.es, decir que se desea utilizar el bono para la reserva e indicar su código. Reserva previa, según disponibilidad.', CANCELAR, PORTADOR, DESISTIR],
    servicio: ['Válido solo para los servicios indicados en el bono.', 'Se usa de una sola vez. No se puede fraccionar.', 'Para canjearlo hay que llamar o escribir por WhatsApp al 926 22 33 13, o mandar un correo a info@hotelguadiana.es, decir que se desea utilizar el bono para la reserva e indicar su código. Reserva previa obligatoria, según disponibilidad.',
      'No incluye desplazamientos ni extras. Consulte suplementos por niños o tercera persona.', CANCELAR, PORTADOR, DESISTIR]
  };
  /** El plazo de cancelación vive en las condiciones, que es lo que acepta el cliente: de ahí se lee y ahí se escribe. */
  const CANCEL_LINE = /^(\d+\. )?(?:Puede cancelar su reserva|Una vez confirmada la reserva, no se puede cancelar).*$/m;
  const cancelText = (mode, n) => (mode === 'horas' || mode === 'dias'
    ? `Puede cancelar su reserva hasta ${n} ${mode === 'horas' ? (n === 1 ? 'hora' : 'horas') : (n === 1 ? 'día' : 'días')} antes. Si no la cancela en ese plazo, el bono se dará por consumido.`
    : mode === 'no' ? 'Una vez confirmada la reserva, no se puede cancelar. Si no se presenta, el bono se dará por consumido.' : CANCELAR);
  const readCancel = text => {
    const line = (String(text).match(CANCEL_LINE) || [''])[0], m = /hasta (\d+) (hora|día)/.exec(line);
    return m ? [m[2] === 'hora' ? 'horas' : 'dias', Number(m[1])] : /no se puede cancelar/.test(line) ? ['no', 0] : ['reservar', 0];
  };
  function writeCancel(text, sentence) {
    if (CANCEL_LINE.test(text)) return text.replace(CANCEL_LINE, (_, number) => (number || '') + sentence);
    const last = Math.max(0, ...[...text.matchAll(/^(\d+)\. /gm)].map(m => Number(m[1])));
    return (text.trim() ? text.trim() + '\n' : '') + (last || !text.trim() ? `${last + 1}. ` : '') + sentence;
  }
  const suggested = (type, day, cancel = CANCELAR) => {
    const list = TERMS[type === 'experiencia' ? 'servicio' : 'dinero'].filter(x => !day || x !== CANCELAR).map(x => (x === CANCELAR ? cancel : x));
    if (day) list[list.length - 1] = `Válido únicamente el ${fecha(day)}. Al ser un servicio con fecha concreta, no hay derecho de desistimiento: no se admiten cancelaciones ni devoluciones. Si no se usa ese día, el bono se dará por consumido.`;
    return list.map((x, i) => `${i + 1}. ${x}`).join('\n');
  };

  function editProduct(p) {
    const d = $('dialogo'), sold = p.sold || 0;
    const inp = (type, value, extra) => el('input', { type, value: value == null ? '' : value, ...extra });
    const area = (value, rows, max) => el('textarea', { rows, maxlength: max, value: value || '' });
    const f = {
      type: el('select', {}, [['experiencia', 'Experiencia (se usa entera)'], ['importe', 'Importe fijo (con saldo)'], ['libre', 'Importe libre (lo elige el cliente)']].map(([v, t]) => el('option', { value: v, text: t }))),
      name: inp('text', p.name, { maxlength: 80, required: true }), category: inp('text', p.category, { maxlength: 40, list: 't-categorias' }),
      price: inp('text', deCentimos(p.priceCents), { inputmode: 'decimal' }), min: inp('text', deCentimos(p.minCents), { inputmode: 'decimal' }), max: inp('text', deCentimos(p.maxCents), { inputmode: 'decimal' }),
      short: inp('text', p.short, { maxlength: 160 }), description: area(p.description, 4, 2000), includes: area((p.includes || []).join('\n'), 4, 1500), conditions: area(p.conditions || suggested(p.type), 12, 2000),
      mode: el('select', {}, el('option', { value: 'meses', text: 'Meses desde la compra' }), el('option', { value: 'fecha', text: 'Una fecha fija' })),
      months: inp('number', p.validityMonths || 12, { min: 1, max: 60 }), expires: inp('date', p.expiresOn),
      stock: inp('number', p.stock, { min: sold, step: 1, placeholder: 'Sin límite' }), from: inp('date', p.saleFrom), to: inp('date', p.saleTo), order: inp('number', p.order == null ? 100 : p.order, { min: 0, max: 9999 }),
      visible: el('input', { type: 'checkbox', checked: p.visible === true })
    };
    f.type.value = p.type; f.mode.value = p.expiresOn ? 'fecha' : 'meses';
    let photo = null, removed = false;
    const file = inp('file', null, { accept: 'image/jpeg,image/png,image/webp' });
    const preview = el('div');
    const showPhoto = () => preview.replaceChildren(photo ? el('div', { class: 't-thumb' }, el('img', { alt: '', src: photo })) : removed || !p.imageId ? el('div', { class: 't-thumb', text: 'Sin foto' }) : thumb(p));
    const err = el('p', { class: 't-error', role: 'alert' });
    file.addEventListener('change', async () => { if (!file.files[0]) return; err.textContent = ''; try { photo = await shrink(file.files[0]); removed = false; showPhoto(); } catch (e) { err.textContent = e.message; } });
    const priceF = field('Precio (€)', f.price), minF = field('Importe mínimo (€)', f.min), maxF = field('Importe máximo (€)', f.max), monthsF = field('Meses', f.months), expiresF = field('Caduca el', f.expires);
    const sync = () => { const libre = f.type.value === 'libre'; priceF.hidden = libre; minF.hidden = maxF.hidden = !libre; monthsF.hidden = f.mode.value !== 'meses'; expiresF.hidden = f.mode.value !== 'fecha'; };
    // Si el texto sigue siendo el propuesto, cambia con el tipo; lo que haya escrito el hotel no se toca.
    const [cancelMode, cancelN] = readCancel(f.conditions.value);
    const cMode = el('select', {}, [['reservar', 'Se le indica al reservar'], ['horas', 'Horas antes de la reserva'], ['dias', 'Días antes de la reserva'], ['no', 'No se puede cancelar']].map(([v, t]) => el('option', { value: v, text: t })));
    const cNum = inp('number', cancelN || null, { min: 1, max: 365, step: 1 }), cNumF = field('Cantidad', cNum);
    const cancelF = el('div', { class: 't-grid' }, field('Hasta cuándo puede cancelar la reserva', cMode, 'Se escribe solo en las condiciones de este bono.'), cNumF);
    cMode.value = cancelMode;
    const timed = () => cMode.value === 'horas' || cMode.value === 'dias', syncCancel = () => { cNumF.hidden = !timed(); };
    const cancelNow = () => cancelText(cMode.value, Number(cNum.value)), draft = (type, day) => suggested(type, day, cancelNow());
    let proposal = p.conditions ? '' : f.conditions.value;
    const hint = el('p', { class: 't-soft' }), propose = text => { f.conditions.value = proposal = text; tell(); };
    const tell = () => { cancelF.hidden = /Válido únicamente el/.test(f.conditions.value); hint.textContent = f.conditions.value === proposal ? 'Texto propuesto según el tipo de bono. Revísalo y cámbialo si hace falta: se aplica al pulsar Guardar.' : ''; };
    const replace = text => { if (!f.conditions.value.trim() || f.conditions.value === proposal || window.confirm('¿Cambiar las condiciones escritas por el texto propuesto?')) propose(text); };
    const restore = el('button', { type: 'button', class: 't-table-button', text: 'Poner el texto propuesto', onclick: () => replace(draft(f.type.value)) });
    const dated = el('button', { type: 'button', class: 't-table-button', text: 'Es un servicio de un día concreto', onclick: () => { if (!f.expires.value) { err.textContent = 'Elige primero el día en «Caduca el».'; return; } err.textContent = ''; replace(draft('experiencia', f.expires.value)); } });
    const syncTerms = () => { dated.hidden = f.type.value !== 'experiencia' || f.mode.value !== 'fecha'; };
    f.conditions.addEventListener('input', tell);
    f.type.addEventListener('change', () => { if (f.conditions.value === proposal) propose(draft(f.type.value)); });
    f.expires.addEventListener('change', () => { if (f.conditions.value === proposal && /^\d+\. Válido únicamente/m.test(proposal)) propose(draft(f.type.value, f.expires.value)); });
    f.mode.addEventListener('change', () => { if (f.conditions.value === proposal && f.mode.value !== 'fecha') propose(draft(f.type.value)); });
    f.type.addEventListener('change', sync); f.mode.addEventListener('change', sync); f.type.addEventListener('change', syncTerms); f.mode.addEventListener('change', syncTerms);
    const applyCancel = () => {
      syncCancel();
      if (timed() && !(Number.isInteger(Number(cNum.value)) && Number(cNum.value) >= 1)) return; // a medio escribir
      const same = f.conditions.value === proposal;
      f.conditions.value = writeCancel(f.conditions.value, cancelNow());
      if (same) proposal = f.conditions.value;
      tell();
    };
    cMode.addEventListener('change', () => { if (timed()) cNum.value = cMode.value === 'horas' ? 48 : 7; applyCancel(); });
    cNum.addEventListener('input', applyCancel);
    f.conditions.addEventListener('input', () => { const [m, n] = readCancel(f.conditions.value); cMode.value = m; if (n) cNum.value = n; syncCancel(); });
    const save = el('button', { class: 'g-button t-ok', text: 'Guardar' });
    const submit = () => busy(save, err, async () => {
      if (!cancelF.hidden && timed() && !(Number.isInteger(Number(cNum.value)) && Number(cNum.value) >= 1 && Number(cNum.value) <= 365)) throw new Error('Escribe cuántas horas o días antes se puede cancelar la reserva.');
      const type = f.type.value, money = (input, label) => { const c = aCentimos(input.value); if (!Number.isFinite(c)) throw new Error(`${label}: escribe un importe, por ejemplo 45 o 45,50.`); return c; };
      const product = {
        id: p.id, type, name: f.name.value, category: f.category.value, short: f.short.value, description: f.description.value,
        includes: f.includes.value.split('\n'), conditions: f.conditions.value,
        priceCents: type === 'libre' ? 0 : money(f.price, 'Precio'), minCents: type === 'libre' ? money(f.min, 'Importe mínimo') : 0, maxCents: type === 'libre' ? money(f.max, 'Importe máximo') : 0,
        validityMonths: f.mode.value === 'meses' ? Number(f.months.value) : 0, expiresOn: f.mode.value === 'fecha' ? f.expires.value : '',
        stock: f.stock.value === '' ? null : Number(f.stock.value), saleFrom: f.from.value, saleTo: f.to.value, order: Number(f.order.value), visible: f.visible.checked, imageId: removed ? '' : p.imageId || ''
      };
      if (f.mode.value === 'fecha' && !f.expires.value) throw new Error('Elige la fecha de caducidad.');
      if (photo) product.imageId = (await api('subirImagen', { data: photo })).imageId;
      await api('guardarProducto', { product });
      d.close(); await reload(); notice(`Guardado: ${product.name}.`);
    });
    const remove = p.id ? button('Eliminar', () => removeProduct(p, remove, err, () => d.close()), 't-danger') : null;
    d.replaceChildren(el('form', { novalidate: true, onsubmit: e => { e.preventDefault(); submit(); } },
      el('h2', { id: 'dialogo-t', text: p.id ? 'Editar bono' : 'Nuevo bono' }),
      el('div', { class: 't-grid' }, field('Nombre', f.name), field('Tipo', f.type), field('Categoría', f.category, 'Agrupa los bonos en la tienda.'), priceF, minF, maxF),
      el('datalist', { id: 't-categorias' }, [...new Set(state.data.products.map(x => x.category).filter(Boolean))].map(c => el('option', { value: c }))),
      el('div', { class: 't-photo' }, preview, el('div', {}, field('Foto', file, 'Mejor apaisada. Se reduce sola.'), p.imageId ? el('button', { type: 'button', class: 't-table-button', text: 'Quitar la foto', onclick: () => { photo = null; removed = true; file.value = ''; showPhoto(); } }) : null)),
      field('Frase corta', f.short), field('Descripción', f.description), field('Qué incluye', f.includes, 'Una cosa por línea.'), cancelF, field('Condiciones de este bono (obligatorias)', f.conditions, 'El cliente tiene que leerlas y aceptarlas para pagar, y quedan guardadas en su bono. La caducidad se añade sola.'), el('div', {}, hint, el('div', { class: 't-row' }, restore, dated)),
      el('div', { class: 't-grid' }, field('Caducidad', f.mode), monthsF, expiresF, field('Unidades a la venta', f.stock, sold ? `Ya vendidas: ${sold}` : 'Vacío = sin límite')),
      el('div', { class: 't-grid' }, field('Vender desde', f.from, 'Opcional'), field('Vender hasta', f.to, 'Opcional'), field('Orden', f.order, 'Los números bajos salen primero.')),
      el('label', { class: 't-check' }, f.visible, 'Visible en la tienda'),
      sold ? el('p', { class: 't-soft', text: 'Los cambios valen para las ventas nuevas. Los bonos ya vendidos conservan su precio, contenido, caducidad y las condiciones que aceptó el cliente.' }) : null,
      err, el('div', { class: 't-actions' }, el('div', {}, remove), el('div', {}, button('Cancelar', () => d.close()), save))));
    sync(); syncTerms(); syncCancel(); tell(); showPhoto(); d.showModal(); d.scrollTop = 0;
  }

  // ───────────── Ventas ─────────────
  function viewSales(view) {
    if (!state.from) { state.to = hoy(); state.from = state.to.slice(0, 8) + '01'; }
    const from = el('input', { type: 'date', value: state.from }), to = el('input', { type: 'date', value: state.to });
    const out = el('div'), err = el('p', { class: 't-error', role: 'alert' }), go = el('button', { class: 'g-button g-primary', text: 'Consultar' });
    const load = () => busy(go, err, async () => {
      out.replaceChildren(el('p', { class: 't-soft', text: 'Cargando ventas…' }));
      try { state.sales = await api('ventas', { from: from.value, to: to.value }); state.from = from.value; state.to = to.value; renderSales(out); } catch (e) { out.replaceChildren(); throw e; }
    });
    view.replaceChildren(el('form', { class: 't-row', onsubmit: e => { e.preventDefault(); load(); } }, field('Desde', from), field('Hasta', to), go), err, out);
    if (state.sales) renderSales(out); else load();
  }
  function summary(sales) {
    const paid = sales.orders.filter(o => ['PAGADO', 'DEVUELTO', 'DEVUELTO_PARCIAL'].includes(o.status) && o.env === 'production');
    const real = sales.vouchers.filter(v => !v.test);
    const sum = (list, fn) => list.reduce((s, x) => s + fn(x), 0);
    return {
      net: sum(paid, o => o.totalCents - (o.refundedCents || 0)), count: real.filter(v => v.status !== 'ANULADO').length,
      used: sum(real.filter(v => v.status !== 'ANULADO'), v => v.valueCents - v.remainingCents), pending: sum(real.filter(v => v.statusNow === 'ACTIVO'), v => v.remainingCents),
      expired: sum(real.filter(v => v.statusNow === 'CADUCADO'), v => v.remainingCents)
    };
  }
  function csv(sales) {
    const q = v => { let s = String(v == null ? '' : v); if (/^[=+\-@\t]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
    const n = c => (c / 100).toFixed(2).replace('.', ',');
    const phones = new Map(sales.orders.map(o => [o.orderId, (o.phone || '').replace(/^\+/, '00')]));
    const rows = [['Fecha', 'Pedido', 'Código', 'Bono', 'Estado', 'Valor', 'Usado', 'Saldo', 'Caduca', 'Comprador', 'Email', 'Teléfono', 'Para', 'Prueba']]
      .concat(sales.vouchers.map(v => [hora(v.createdAt), v.orderId, v.code, v.name, NAMES[v.statusNow], n(v.valueCents), n(v.valueCents - v.remainingCents), n(v.remainingCents), fecha(v.expiresOn), v.buyerName, v.buyerEmail, phones.get(v.orderId) || '', v.to, v.test ? 'Sí' : '']));
    const url = URL.createObjectURL(new Blob(['\ufeff' + rows.map(r => r.map(q).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    el('a', { href: url, download: `bonos-guadiana_${state.from}_${state.to}.csv` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function renderSales(out) {
    const s = state.sales, t = summary(s), byCode = new Map(s.vouchers.map(v => [v.code, v]));
    const search = el('input', { type: 'search', placeholder: 'Nombre, email, pedido o código', value: state.find || '' }), unpaid = el('input', { type: 'checkbox' }), body = el('tbody');
    const draw = () => {
      const q = search.value.trim().toLowerCase();
      const rows = s.orders.filter(o => (unpaid.checked || !['PENDIENTE', 'DENEGADO'].includes(o.status)) && (!q || [o.orderId, o.name, o.email, o.phone, ...o.vouchers, ...o.lines.map(l => l.gift.to)].join(' ').toLowerCase().includes(q)));
      body.replaceChildren(...(rows.length ? rows.map(o => el('tr', {}, el('td', {}, hora(o.createdAt), el('div', { class: 't-soft', text: o.orderId })),
        el('td', {}, o.name, el('div', { class: 't-soft', text: o.email }), o.phone ? el('div', {}, el('a', { href: 'tel:' + o.phone, text: o.phone })) : null),
        el('td', {}, o.vouchers.length ? o.vouchers.map(c => { const v = byCode.get(c); return el('div', {}, el('button', { type: 'button', class: 't-table-button', text: c, onclick: () => openVoucher(c) }), ' ', v ? el('span', { class: 't-soft', text: `${v.name} · ${NAMES[v.statusNow]}` }) : ''); }) : el('span', { class: 't-soft', text: o.lines.map(l => `${l.qty} × ${l.name}`).join(', ') }), o.review ? el('div', { class: 't-error', text: o.review }) : null),
        el('td', {}, el('strong', { text: euros(o.totalCents) }), o.refundedCents ? el('div', { class: 't-soft', text: 'Devuelto ' + euros(o.refundedCents) }) : null),
        el('td', {}, badge(o.status), o.env !== 'production' ? el('div', { class: 't-soft', text: 'Prueba' }) : null, o.status === 'PAGADO' && o.emailStatus === 'ERROR' ? el('div', { class: 't-error', text: 'Correo no enviado' }) : null),
        el('td', {}, state.data.emailReady && state.data.me.canRedeem && o.status === 'PAGADO' ? resend(o) : null, state.data.me.canManage && ['PAGADO', 'DEVUELTO_PARCIAL', 'REVISAR'].includes(o.status) ? refunded(o) : null))) : [el('tr', {}, el('td', { colspan: 6, class: 't-soft', text: 'No hay ventas con estos filtros.' }))]));
    };
    const metric = (k, v) => el('div', {}, el('dt', { text: k }), el('dd', { text: v }));
    out.replaceChildren(el('dl', { class: 'g-metrics', style: 'margin:18px 0' }, metric('Ventas netas', euros(t.net)), metric('Bonos vendidos', t.count), metric('Usado', euros(t.used)), metric('Pendiente de usar', euros(t.pending))),
      t.expired ? el('p', { class: 't-soft', text: `Saldo caducado sin usar: ${euros(t.expired)}.` }) : '', s.truncated ? el('p', { class: 't-error', text: 'Hay más de 500 registros: elige menos días para ver los totales completos.' }) : '',
      el('div', { class: 't-row', style: 'margin-bottom:12px' }, el('div', { class: 'grow' }, field('Buscar', search)), el('label', { class: 't-check', style: 'min-height:40px' }, unpaid, 'Ver también las no pagadas'), button('Descargar para Excel', () => csv(s))),
      el('div', { class: 'g-table-wrap' }, el('table', { class: 'g-table' }, el('thead', {}, el('tr', {}, ['Fecha', 'Comprador', 'Bonos', 'Importe', 'Estado', ''].map(x => el('th', { text: x })))), body)));
    search.addEventListener('input', () => { state.find = search.value; draw(); }); unpaid.addEventListener('change', draw); draw();
  }
  /** Solo anota la devolución: el dinero se devuelve antes en el portal del banco, que no avisa a la tienda. */
  function refunded(o) {
    const b = el('button', { type: 'button', class: 't-table-button t-danger', text: 'Marcar como devuelto', onclick: () => {
      if (!window.confirm(`¿Ya has devuelto ${euros(o.totalCents)} en el portal del banco?\n\nEsto anula los bonos del pedido ${o.orderId}. No devuelve el dinero.`)) return;
      busy(b, null, async () => {
        const r = await api('registrarDevolucion', { orderId: o.orderId });
        state.sales = null; state.voucher = null; show('ventas');
        notice(`Pedido ${o.orderId} marcado como devuelto y bonos anulados.` + (r.used ? ' Atención: algún bono ya se había usado.' : ''), r.used);
      });
    } });
    return b;
  }
  function resend(o) {
    const b = el('button', { type: 'button', class: 't-table-button', text: 'Reenviar correo', onclick: () => { if (window.confirm('¿Enviar otra vez los bonos a ' + o.email + '?')) busy(b, null, async () => { await api('reenviarBono', { orderId: o.orderId }); notice('Bonos enviados a ' + o.email + '.'); }); } });
    return b;
  }
  async function openVoucher(code) {
    try { state.voucher = await api('buscarBono', { code }); show('canjear'); window.scrollTo({ top: 0 }); } catch (e) { notice(e.message, true); }
  }

  // ───────────── Desistimientos ─────────────
  const RECEIPT = { ENVIADO: 'Acuse enviado', ERROR: 'Acuse NO enviado', NO_CONFIGURADO: 'Acuse sin enviar: falta activar el correo' };
  const WSTATE = { PENDIENTE: ['Pendiente', 'draft'], DEVUELTO: ['Devuelto', 'active'], RECHAZADO: ['No procede', 'closed'] };
  function viewWithdrawals(view) {
    const err = el('p', { class: 't-error', role: 'alert' }), out = el('div', {}, el('p', { class: 't-soft', text: 'Cargando…' }));
    const load = async () => {
      const { list } = await api('desistimientos');
      out.replaceChildren(...(list.length ? list.map(w => {
        const amount = w.vouchers.filter(v => v.status === 'ACTIVO').reduce((s, v) => s + v.remainingCents, 0), used = w.vouchers.some(v => v.remainingCents < v.valueCents);
        const act = (text, cls, ask, data) => { const b = button(text, () => { const extra = ask(); if (extra) busy(b, err, async () => { await api('resolverDesistimiento', { id: w.id, ...data, ...extra }); state.sales = null; state.voucher = null; await reload(); }); }, cls); return b; };
        const again = el('button', { type: 'button', class: 't-table-button', text: 'Enviar acuse', onclick: () => busy(again, err, async () => { await api('reenviarAcuse', { id: w.id }); await load(); notice('Acuse enviado a ' + w.email + '.'); }) });
        const pending = w.status === 'PENDIENTE';
        return el('article', { class: 't-withdrawal' },
          el('div', { class: 't-head' }, el('h3', { text: `${w.name} · ${w.contract}` }), el('span', { class: 'g-badge g-badge-' + WSTATE[w.status][1], text: WSTATE[w.status][0] })),
          el('p', { class: 't-soft', text: `${w.email} · Pedido el ${hora(w.at)} · Compra ${w.orderId} del ${hora(w.paidAt)}` }),
          el('p', { class: w.inTime ? 't-soft' : 't-error', text: `${w.inTime ? 'Dentro' : 'Fuera'} del plazo de 14 días (terminaba el ${fecha(w.until)}).` }),
          !w.matches && el('p', { class: 't-error', text: 'El correo no coincide con el de la compra. Confírmalo con el comprador antes de devolver nada.' }),
          el('ul', { class: 't-moves' }, w.vouchers.map(v => el('li', {}, el('span', { text: `${v.name} · ${v.code}` }), el('span', { class: 't-soft', text: `${NAMES[v.status]} · quedan ${euros(v.remainingCents)} de ${euros(v.valueCents)} · caduca el ${fecha(v.expiresOn)}` })))),
          pending && used && el('p', { class: 't-error', text: 'Hay algún bono ya usado, entero o en parte. Revisa cuánto corresponde devolver.' }),
          pending && el('details', {}, el('summary', { text: 'Condiciones que aceptó el cliente' }), w.vouchers.map(v => el('p', { class: 't-soft', style: 'white-space:pre-line', text: v.conditions || 'Sin condiciones guardadas.' }))),
          el('p', { class: 't-soft' }, RECEIPT[w.receipt] || 'Acuse sin enviar', ' ', w.receipt !== 'ENVIADO' && state.data.emailReady && again),
          pending ? el('div', { class: 't-row' }, el('strong', { text: `Si procede, devolver ${euros(amount)} como máximo el ${fecha(w.refundBy)}` }),
            act('Ya he devuelto el dinero', 't-ok', () => window.confirm(`¿Ya has devuelto ${euros(amount)} en el portal del banco?\n\nEsto anula los bonos. No devuelve el dinero.`) && {}, { accept: true }),
            act('No procede', 't-danger', () => { const reason = window.prompt('Motivo por el que no procede. Tendrás que explicárselo tú al cliente:'); return reason === null ? null : { reason }; }, { accept: false }))
            : el('p', { class: 't-soft', text: `${w.resolvedBy} · ${hora(w.resolvedAt)}${w.reason ? ' · ' + w.reason : ''}` }));
      }) : [el('p', { class: 't-soft', text: 'Nadie ha pedido desistir de una compra.' })]));
    };
    view.replaceChildren(el('h2', { text: 'Desistimientos' }), el('p', { class: 't-soft', text: 'Clientes que han pedido cancelar su compra desde la web. Mientras está pendiente, el bono queda bloqueado si la solicitud llegó desde el correo de la compra.' }), err, out);
    load().catch(e => { out.replaceChildren(); err.textContent = e.message; });
  }

  // ───────────── Personal ─────────────
  const ROLES = { recepcion: 'Recepción: solo canjear bonos', gestion: 'Gestión: acceso completo' };
  const passwordMail = email => firebase.auth().sendPasswordResetEmail(email);
  function viewStaff(view) {
    const err = el('p', { class: 't-error', role: 'alert' }), list = el('div'), others = el('div', { class: 't-people' });
    const name = el('input', { type: 'text', maxlength: 60 }), email = el('input', { type: 'email', maxlength: 120, autocomplete: 'off' });
    const role = el('select', {}, Object.entries(ROLES).map(([v, t]) => el('option', { value: v, text: t })));
    const add = el('button', { class: 'g-button g-primary', text: 'Dar acceso' });
    const load = async () => {
      const { staff, nexus } = await api('personal');
      list.replaceChildren(...(staff.length ? staff.map(p => {
        const change = (text, patch, ask) => { const b = el('button', { type: 'button', class: 't-table-button', text, onclick: () => { if (window.confirm(ask)) busy(b, err, async () => { await api('guardarPersona', { ...p, ...patch }); await load(); }); } }); return b; };
        const mail = el('button', { type: 'button', class: 't-table-button', text: 'Enviar correo de contraseña', onclick: () => busy(mail, err, async () => { await passwordMail(p.email); notice('Correo enviado a ' + p.email + '.'); }) });
        const other = p.role === 'gestion' ? 'recepcion' : 'gestion';
        return el('div', { class: 't-person' }, el('div', {}, el('strong', { text: p.name }), el('div', { class: 't-soft', text: `${p.email} · ${ROLES[p.role]}${p.nexus ? ' · Usa su contraseña de Nexus' : p.mesachef ? ' · Usa su contraseña de MesaChef' : ''}` })),
          el('div', { class: 't-row' }, el('span', { class: 'g-badge g-badge-' + (p.active ? 'active' : 'closed'), text: p.active ? 'Con acceso' : 'Sin acceso' }), p.active && !p.nexus && !p.mesachef && mail,
            p.active && !p.mesachef && change(other === 'gestion' ? 'Pasar a gestión' : 'Pasar a recepción', { role: other }, `¿Cambiar el perfil de ${p.name} a «${ROLES[other]}»?`),
            (p.active || !p.mesachef) && change(p.active ? 'Quitar acceso' : 'Devolver acceso', { active: !p.active }, p.active ? `¿Quitar el acceso a ${p.name}?` : `¿Devolver el acceso a ${p.name}?`)));
      }) : [el('p', { class: 't-soft', text: 'Todavía no has dado acceso a nadie más.' })]));
      const give = (p, role, text) => { const b = el('button', { type: 'button', class: 't-table-button', text, onclick: () => { if (window.confirm(`¿Dar acceso a ${p.name}?\n\n${ROLES[role]}`)) busy(b, err, async () => { await api('guardarPersona', { uid: p.uid, name: p.name, email: p.email, role, active: true }); await load(); notice(`${p.name} ya puede entrar con su contraseña de Nexus.`); }); } }); return b; };
      const group = people => (people.length ? [el('h3', { text: 'Usuarios de Nexus con Guadiana' }), el('p', { class: 't-soft', text: 'Entran con su correo y su contraseña de Nexus: no reciben ningún correo.' }),
        ...people.map(p => el('div', { class: 't-person' }, el('div', {}, el('strong', { text: p.name }), el('div', { class: 't-soft', text: p.email })),
          el('div', { class: 't-row' }, p.boss ? el('span', { class: 'g-badge g-badge-active', text: 'Gestión: entra siempre' }) : [el('span', { class: 'g-badge g-badge-closed', text: 'Sin acceso' }), give(p, 'recepcion', 'Dar acceso de recepción'), give(p, 'gestion', 'Dar acceso de gestión')])))] : []);
      others.replaceChildren(...group(nexus));
    };
    view.replaceChildren(el('h2', { text: 'Personal con acceso' }), err, el('p', { class: 't-soft', text: 'Tener acceso a la tienda no abre Nexus Groups. A las cuentas de MesaChef se les da permiso en Control Total de Nexus.' }),
      list, others, el('h3', { style: 'margin-top:26px', text: 'Añadir a alguien que no usa Nexus' }), el('p', { class: 't-soft', text: 'Recibirá un correo para elegir su contraseña.' }),
      el('form', { class: 't-grid', style: 'margin-top:12px', novalidate: true, onsubmit: e => { e.preventDefault(); busy(add, err, async () => {
        const r = await api('guardarPersona', { name: name.value, email: email.value, role: role.value, active: true });
        await load();
        if (r.hasPassword) { notice(`Acceso creado. ${r.email} entra con su contraseña de Nexus.`); name.value = email.value = ''; return; }
        await passwordMail(r.email).catch(() => { throw new Error('Acceso creado, pero no se pudo enviar el correo. Pulsa «Enviar correo de contraseña».'); });
        notice(`Acceso creado. ${r.email} recibirá un correo para elegir su contraseña.`); name.value = email.value = '';
      }); } }, field('Nombre', name, 'Una persona, o «Recepción» si comparten cuenta.'), field('Correo', email), field('Perfil', role), el('div', {}, add)));
    load().catch(e => { err.textContent = e.message; });
  }

  // ───────────── Ajustes ─────────────
  function viewSettings(view) {
    const s = state.data.settings, a = (v, rows) => el('textarea', { rows, value: v || '' });
    const f = { open: el('input', { type: 'checkbox', checked: s.open === true }), title: el('input', { type: 'text', maxlength: 80, value: s.title }), intro: a(s.intro, 2), refunds: a(s.refunds, 3), privacy: a(s.privacy, 3),
      contactEmail: el('input', { type: 'email', value: s.contactEmail }), contactPhone: el('input', { type: 'text', value: s.contactPhone }), notify: el('input', { type: 'text', value: s.notifyEmails.join(', ') }) };
    const err = el('p', { class: 't-error', role: 'alert' }), save = el('button', { class: 'g-button t-ok', text: 'Guardar ajustes' });
    const real = state.data.env === 'production';
    view.replaceChildren(el('form', { style: 'display:grid;gap:16px;max-width:760px', novalidate: true, onsubmit: e => { e.preventDefault();
      if (real && f.open.checked && !s.open && !window.confirm('La tienda empezará a cobrar de verdad a los clientes. ¿Abrirla?')) return;
      busy(save, err, async () => {
        await api('guardarAjustes', { settings: { open: f.open.checked, title: f.title.value, intro: f.intro.value, refunds: f.refunds.value, privacy: f.privacy.value, contactEmail: f.contactEmail.value, contactPhone: f.contactPhone.value, notifyEmails: f.notify.value.split(/[,;\s]+/) } });
        await reload(); notice('Ajustes guardados.');
      }); } },
      el('div', {}, el('label', { class: 't-check' }, f.open, 'Tienda abierta al público'), el('small', { class: 'g-help', text: real ? 'Con esto marcado se cobra de verdad en el TPV de Guadiana.' : 'La tienda está en modo de pruebas: aunque la marques, solo pueden comprar los correos de prueba' + (state.data.testEmails.length ? ' (' + state.data.testEmails.join(', ') + ').' : '.') })),
      field('Título', f.title), field('Texto de bienvenida', f.intro), field('Devoluciones', f.refunds, 'Información general. Las condiciones que acepta el cliente se escriben en cada bono.'), field('Datos personales', f.privacy),
      el('div', { class: 't-grid' }, field('Correo de contacto', f.contactEmail), field('Teléfono', f.contactPhone)), field('Avisar de cada venta a', f.notify, 'Solo se avisa cuando el banco confirma el pago. Hasta 5 correos, separados por comas.' + (state.data.emailReady ? '' : ' El envío de correos todavía no está activado.')), err, el('div', {}, save)));
  }

  // ───────────── General ─────────────
  const TABS = [['canjear', 'Canjear', viewRedeem], ['bonos', 'Bonos en venta', viewProducts], ['ventas', 'Ventas', viewSales], ['desistir', 'Desistimientos', viewWithdrawals], ['personal', 'Personal', viewStaff], ['ajustes', 'Ajustes', viewSettings]];
  function show(tab) {
    stopCamera(); state.tab = tab;
    const allowed = TABS.filter(([k]) => k === 'canjear' || state.data.me.canManage);
    $('tabs').replaceChildren(...allowed.map(([k, label]) => el('button', { type: 'button', 'aria-pressed': String(k === tab), text: k === 'desistir' && state.data.withdrawals ? `${label} (${state.data.withdrawals})` : label, onclick: () => { notice(''); show(k); } })));
    allowed.find(([k]) => k === tab)[2]($('view'));
  }
  async function reload() {
    state.data = await api('inicio');
    $('quien').textContent = state.data.me.name; $('salir').hidden = false;
    $('estado').textContent = 'Sercotel Guadiana · ' + (state.data.env !== 'production' ? 'Modo de pruebas, no cobra' : state.data.settings.open ? 'Abierta al público' : 'Cerrada al público');
    show(state.tab || (state.data.me.canManage && !location.hash ? 'bonos' : 'canjear'));
  }
  function login(message) {
    stopCamera(); Object.assign(state, { data: null, tab: '', sales: null, voucher: null });
    $('tabs').replaceChildren(); $('quien').textContent = ''; $('salir').hidden = true; $('estado').textContent = 'Sercotel Guadiana';
    const email = el('input', { type: 'email', autocomplete: 'username', required: true }), pass = el('input', { type: 'password', autocomplete: 'current-password', required: true });
    const err = el('p', { class: 't-error', role: 'alert', text: message || '' }), go = el('button', { class: 'g-button g-primary', text: 'Entrar' });
    const forgot = el('button', { type: 'button', class: 't-table-button', text: 'No recuerdo mi contraseña', onclick: () => busy(forgot, err, async () => {
      if (!email.value.trim()) throw new Error('Escribe primero tu correo.');
      for (const a of sessions) await a.sendPasswordResetEmail(email.value.trim()).catch(e => { if (e.code !== 'auth/user-not-found') throw new Error('No se pudo enviar el correo. Revisa la dirección.'); });
      notice('Si ese correo tiene acceso, recibirá un mensaje para elegir una contraseña nueva.');
    }) });
    $('view').replaceChildren(el('form', { class: 't-login', onsubmit: e => { e.preventDefault(); busy(go, err, async () => {
      // Primero la cuenta de Nexus o de la tienda; si no existe con esa contraseña, la de MesaChef.
      const enter = a => a.signInWithEmailAndPassword(email.value.trim(), pass.value);
      try { await enter(sessions[0]).catch(x => { if (/too-many|network/.test(x.code)) throw x; return enter(sessions[1]); }); notice(''); }
      catch (x) { throw new Error(x.code === 'auth/too-many-requests' ? 'Demasiados intentos. Espera unos minutos.' : x.code === 'auth/network-request-failed' ? 'No hay conexión.' : 'El correo o la contraseña no son correctos.'); }
    }); } }, el('h2', { text: 'Entrar' }), field('Correo', email), field('Contraseña', pass), err, go, forgot));
  }
  /** Enlace del aviso de venta: abre el bono de esa compra o, si hay varios, la venta. */
  async function openSale() {
    const q = new URLSearchParams(location.search), id = q.get('pedido') || '', day = q.get('dia') || '';
    if (!/^[0-9A-Z]{8,12}$/.test(id) || !/^\d{4}-\d{2}-\d{2}$/.test(day) || !state.data.me.canManage) return;
    history.replaceState(null, '', location.pathname);
    const sales = await api('ventas', { from: day, to: day }), order = sales.orders.find(o => o.orderId === id);
    if (!order) throw new Error(`No encuentro la compra ${id}.`);
    if (order.vouchers.length === 1) return openVoucher(order.vouchers[0]);
    Object.assign(state, { sales, from: day, to: day, find: id });
    show('ventas');
  }
  async function start() {
    try { await reload(); await openSale().catch(e => notice(e.message, true)); } catch (e) {
      $('salir').hidden = false;
      $('view').replaceChildren(el('p', { class: 't-error', text: e.message }), button('Volver a intentarlo', start));
    }
  }
  firebase.initializeApp(window.TIENDA_FIREBASE);
  const auth = firebase.auth();
  sessions.push(auth, firebase.initializeApp(window.TIENDA_MESACHEF, 'mesachef').auth());
  sessions.forEach(a => { a.languageCode = 'es'; });
  $('salir').addEventListener('click', () => sessions.forEach(a => a.signOut()));
  // La sesión dura hasta cerrar el navegador: los ordenadores de recepción se comparten.
  const known = new Map(); // hasta que las dos respondan no se sabe si hay sesión
  sessions.forEach(a => a.setPersistence(firebase.auth.Auth.Persistence.SESSION).catch(() => {}).then(() => a.onAuthStateChanged(user => {
    known.set(a, user);
    if (user) start(); else if (known.size === sessions.length && ![...known.values()].some(Boolean)) login();
  })));
})();
