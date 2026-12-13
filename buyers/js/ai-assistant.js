(() => {
  const API = 'https://marketmix-backend.onrender.com/api';
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const panel = $('aiAssistant');
  const toggle = $('aiAssistantToggle');
  const close = $('aiAssistantClose');
  let prevFilters = null, busy = false;

  function setOpen(open) {
    panel.hidden = !open;
    panel.setAttribute('aria-hidden', String(!open));
    toggle.setAttribute('aria-expanded', String(open));
    if (open) $('aiInput').focus();
    else toggle.focus();
  }

  async function ask(text) {
    if (busy || text.trim().length < 3) return;
    const token = localStorage.getItem('token');
    if (!token) return (location.href = 'login for buyers.html');
    busy = true; $('aiAsk').disabled = true;
    $('aiOut').innerHTML = '<p>Searching MarketMix…</p>';
    try {
      const r = await fetch(`${API}/buyer/ai/assistant`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ message: text, prev_filters: prevFilters }),
        signal: AbortSignal.timeout(35000)
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.message || 'Something went wrong');
      prevFilters = d.data.filters || null;
      render(d.data);
    } catch (e) {
      $('aiOut').innerHTML = `<p style="color:#fca5a5">${esc(e.message)}</p>`;
    }
    busy = false; $('aiAsk').disabled = false;
  }

  function render({ summary, products }) {
    $('aiOut').innerHTML = `<p style="margin-bottom:10px">${esc(summary)}</p>` + products.map(p => `
      <div style="display:flex;gap:12px;background:#1c1c1c;border-radius:12px;padding:10px;margin-bottom:10px">
        <img src="${esc(p.image || 'marketplace.png')}" style="width:84px;height:84px;object-fit:cover;border-radius:8px" alt="">
        <div style="flex:1;min-width:0">
          <strong>${esc(p.name)}</strong>
          <div style="color:#FF7A00;font-weight:700">₦${Number(p.price).toLocaleString()}</div>
          <div style="font-size:12px;color:#aaa">${esc(p.store || '')}${p.verified ? ' ✓ Verified' : ''}${p.rating ? ` · ★ ${esc(p.rating)} (${esc(p.reviews)})` : ''} · ${esc(p.stock)} in stock</div>
          <p style="font-size:13px;margin:6px 0"><em>Why:</em> ${esc(p.reason)}</p>
          <button data-view="${esc(p.id)}" style="background:#333;color:#fff;border:0;padding:6px 12px;border-radius:6px">View</button>
          <button data-cart="${esc(p.id)}" data-opt="${Boolean(p.needsOptions)}" data-name="${esc(p.name)}" data-price="${esc(p.price)}" data-image="${esc(p.image || 'marketplace.png')}" style="background:#FF7A00;color:#fff;border:0;padding:6px 12px;border-radius:6px">${p.needsOptions ? 'Choose options' : 'Add to cart'}</button>
        </div>
      </div>`).join('');
  }

  $('aiOut').addEventListener('click', async e => {
    const target = e.target instanceof Element ? e.target : null;
    const v = target && target.closest('[data-view]'), c = target && target.closest('[data-cart]');
    if (v) return (location.href = `product.html?id=${encodeURIComponent(v.dataset.view)}`);
    if (!c) return;
    if (c.dataset.opt === 'true') return (location.href = `product.html?id=${encodeURIComponent(c.dataset.cart)}`);
    c.disabled = true;
    let added = false;
    try {
      const res = await fetch(`${API}/cart/add`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('token')}` },
        body: JSON.stringify({ product_id: c.dataset.cart, quantity: 1 })
      });
      if (!res.ok) {
        const result = await res.json();
        throw new Error(result && result.message || 'Could not add item to cart.');
      }
      added = true;

      const headers = { Authorization: `Bearer ${localStorage.getItem('token')}` };
      const cartResponse = await fetch(`${API}/cart`, { headers });
      if (!cartResponse.ok) throw new Error('Could not refresh your cart.');
      const cartResult = await cartResponse.json();
      if (!Array.isArray(cartResult.data?.items)) throw new Error('Could not refresh your cart.');
      localStorage.setItem('cart', JSON.stringify(cartResult.data.items.map(i => ({
        id: i.id,
        productId: i.productId || i.product_id,
        product_id: i.productId || i.product_id,
        name: i.name || i.productName || '',
        price: i.price || i.unitPrice || 0,
        image: i.image || i.main_image_url || '',
        quantity: i.quantity || 1,
        selected_specifications: i.selected_specifications || i.selectedSpecifications || i.specifications || {}
      }))));
      window.dispatchEvent(new CustomEvent('cartUpdated'));
      c.textContent = 'Added ✓';
    } catch (err) {
      c.textContent = added ? 'Added ✓' : 'Failed';
      const message = added
        ? 'Item was added, but your cart could not be refreshed. Open your cart to confirm.'
        : err.message || 'Could not add item to cart.';
      $('aiOut').insertAdjacentHTML('beforeend', `<p role="alert" style="color:#fca5a5">${esc(message)}</p>`);
    } finally {
      setTimeout(() => { c.disabled = false; }, 1500);
    }
  });
  $('aiAsk').onclick = () => ask($('aiInput').value);
  toggle.onclick = () => setOpen(panel.hidden);
  close.onclick = () => setOpen(false);
  $('aiInput').addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      ask($('aiInput').value);
    }
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !panel.hidden) setOpen(false);
  });
  document.querySelectorAll('#aiAssistant [data-q]').forEach(b => b.onclick = () => { $('aiInput').value = b.dataset.q; prevFilters = null; ask(b.dataset.q); });
})();
