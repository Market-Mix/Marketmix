window.AiSuggest = (() => {
  const el = (tag, css, text) => {
    const n = document.createElement(tag);
    n.style.cssText = css;
    if (text) n.textContent = text;
    return n;
  };

  function pick({ title, note, options = [] }) {
    return new Promise(resolve => {
      const back = el('div', 'position:fixed;inset:0;z-index:100001;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:16px');
      const card = el('div', 'background:#fff;color:#111;border-radius:14px;padding:18px;width:100%;max-width:440px;max-height:85vh;overflow:auto');
      card.setAttribute('role', 'dialog');
      card.setAttribute('aria-modal', 'true');
      const done = value => { document.removeEventListener('keydown', onKey); back.remove(); resolve(value); };
      const onKey = e => e.key === 'Escape' && done(null);

      card.append(el('h3', 'margin:0 0 10px', title));
      if (note) card.append(el('p', 'margin:0 0 12px;color:#475569;white-space:pre-wrap', note));
      options.forEach(o => {
        const b = el('button', 'display:block;width:100%;text-align:left;margin-bottom:10px;padding:12px;border:1px solid #FF7A00;border-radius:10px;background:#fff7ed;color:#111;cursor:pointer;font:inherit');
        b.type = 'button';
        b.append(el('strong', 'display:block;color:#c2410c', `Use: ${o.tone}`), el('span', '', o.text));
        b.onclick = () => done(o.text);
        card.append(b);
      });
      const close = el('button', 'padding:9px 16px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;color:#111;cursor:pointer', 'Close');
      close.type = 'button';
      close.onclick = () => done(null);
      card.append(close);

      back.onclick = e => e.target === back && done(null);
      document.addEventListener('keydown', onKey);
      back.append(card);
      document.body.append(back);
      close.focus();
    });
  }

  async function post(path, body) {
    const res = await window.StoreManager.apiFetch(path, { method: 'POST', body: JSON.stringify(body) });
    if (res.status !== 'success') throw new Error(res.message || 'AI unavailable');
    return res.data;
  }

  function button(onClick) {
    const b = el('button', 'padding:8px 14px;border:0;border-radius:8px;background:#FF7A00;color:#fff;font-weight:600;cursor:pointer', '✨ Suggest reply');
    b.type = 'button';
    b.onclick = async () => {
      b.disabled = true;
      b.textContent = 'Thinking…';
      try { await onClick(); }
      catch (e) { await pick({ title: 'Could not suggest a reply', note: e.message }); }
      finally { b.disabled = false; b.textContent = '✨ Suggest reply'; }
    };
    return b;
  }

  return { pick, post, button };
})();
