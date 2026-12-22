import { money } from './schema.js';

export function setupCart(refresh) {
  const quantities = new Map();
  const catalog = new Map();
  const dialog = document.createElement('dialog');
  dialog.id = 'order';
  dialog.setAttribute('aria-labelledby', 'order-title');
  dialog.innerHTML = `
    <header><h2 id="order-title">Tu pedido</h2><button aria-label="Cerrar">×</button></header>
    <div class="lines"></div>
    <p role="status"></p>
    <footer><strong></strong><p>Coordina el pago por WhatsApp. Revisa y envía el mensaje en el chat.</p>
      <button class="checkout">Pedir por WhatsApp ↗</button>
      <button class="back">Seguir comprando</button>
    </footer>`;
  const find = selector => dialog.querySelector(selector);
  const notice = find('[role=status]');
  const checkout = find('.checkout');
  find('header button').onclick = find('.back').onclick = () => dialog.close();
  const bar = document.createElement('button');
  bar.id = 'order-bar';
  bar.setAttribute('aria-live', 'polite');
  bar.hidden = true;
  bar.onclick = () => dialog.showModal();
  document.body.append(bar, dialog);

  function button(label, title, action) {
    const node = document.createElement('button');
    node.textContent = label;
    node.setAttribute('aria-label', title);
    node.onclick = action;
    return node;
  }

  function change(key, amount) {
    const count = (quantities.get(key) || 0) + amount;
    if (count > 0) quantities.set(key, count);
    else quantities.delete(key);
    notice.textContent = '';
    render();
  }

  function register(key, item, container, promo) {
    if (!item.available) return;
    catalog.set(key, item);
    const add = button(promo ? '+ Agregar al carrito' : '+', 'Agregar al carrito ' + item.name,
      () => change(key, 1));
    add.className = 'order-add';
    if (promo) container.querySelector('a').replaceWith(add);
    else container.append(add);
  }

  window.addEventListener('playero:content', ({ detail }) => {
    const before = summary();
    catalog.clear();
    const cards = document.querySelectorAll('.promo-grid .promo-card');
    detail.promotions.filter(p => p.visible).forEach((p, i) =>
      register('promo/' + p.id, p, cards[i], true));
    const sections = document.querySelectorAll('.menu-grid .menu-category');
    detail.menu.forEach((category, i) => {
      const prices = sections[i].querySelectorAll('.menu-row dd');
      category.items.filter(p => p.visible).forEach((p, j) =>
        register('menu/' + category.id + '/' + p.id, p, prices[j], false));
    });
    for (const key of quantities.keys()) {
      if (!catalog.has(key)) quantities.delete(key);
    }
    if (before !== summary()) {
      notice.textContent = 'El menú cambió. Actualizamos los precios y quitamos los artículos que ya no están disponibles. Revisa tu pedido.';
      if (!dialog.open) dialog.showModal();
    }
    render();
  });

  function rows() {
    return Array.from(quantities, ([key, count]) => {
      const { name, price } = catalog.get(key);
      return { key, count, name, price, subtotal: count * price };
    });
  }

  function total() {
    return money(rows().reduce((sum, row) => sum + row.subtotal, 0));
  }

  function summary() {
    return rows().map(r => `${r.count} × ${r.name} (${money(r.price)} c/u) = ${money(r.subtotal)}`).join('\n');
  }

  function render() {
    const lines = find('.lines');
    const focus = document.activeElement;
    const index = [...lines.querySelectorAll('button')].indexOf(focus);
    lines.textContent = quantities.size ? '' : 'Tu carrito está vacío.';
    let units = 0;
    for (const { key, count, name, price, subtotal } of rows()) {
      units += count;
      const line = document.createElement('section');
      const title = document.createElement('b');
      title.textContent = name + ' · ' + money(subtotal);
      const minus = button('−', 'Restar ' + name, () => change(key, -1));
      minus.disabled = count === 1;
      line.append(title, minus, String(count),
        button('+', 'Sumar ' + name, () => change(key, 1)),
        money(price) + ' c/u', button('Quitar', 'Quitar ' + name, () => change(key, -count)));
      lines.append(line);
    }
    if (index >= 0) {
      const next = lines.querySelectorAll('button')[index];
      (next && !next.disabled ? next : next?.nextElementSibling || find('.back')).focus();
    }
    bar.hidden = !units;
    bar.textContent = `Ver carrito (${units})   ·   ${total()}`;
    find('footer strong').textContent = 'Total   ' + total();
    checkout.hidden = !units;
  }

  checkout.onclick = async () => {
    const order = summary();
    checkout.disabled = true;
    notice.textContent = 'Verificando precios…';
    const ok = await refresh();
    checkout.disabled = false;
    if (!ok) {
      notice.textContent = 'No pudimos verificar los precios. Revisa tu conexión y vuelve a intentarlo.';
      return;
    }
    if (notice.textContent === 'Verificando precios…') notice.textContent = '';
    if (!dialog.open || !order || order !== summary()) return;
    const message = `¡Hola! Quiero pedir:\n${order}\n\nTotal: ${total()}\n¿Me confirman el pedido y cómo pagar?`;
    location.assign('https://wa.me/56987402479?text=' + encodeURIComponent(message));
  };
}
