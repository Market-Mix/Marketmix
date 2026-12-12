(() => {
  const ORANGE = '#1e40af';
  const css = `
  #asBtn{position:fixed;right:20px;bottom:20px;width:58px;height:58px;border-radius:50%;border:0;cursor:pointer;z-index:9998;
    background:radial-gradient(circle at 30% 30%,#ffa94d,${ORANGE});color:#fff;font-size:24px;box-shadow:0 8px 24px rgba(255,122,0,.45);
    animation:asPulse 2.6s infinite}
  @keyframes asPulse{0%{box-shadow:0 0 0 0 rgba(255,122,0,.5)}70%{box-shadow:0 0 0 16px rgba(255,122,0,0)}100%{box-shadow:0 0 0 0 rgba(255,122,0,0)}}
  #asPanel{position:fixed;right:20px;bottom:90px;width:min(370px,calc(100vw - 24px));height:min(520px,70vh);background:#fff;border-radius:16px;
    box-shadow:0 16px 48px rgba(0,0,0,.25);z-index:9999;display:flex;flex-direction:column;overflow:hidden;
    transform:translateY(24px) scale(.96);opacity:0;pointer-events:none;transition:.22s ease}
  #asPanel.open{transform:none;opacity:1;pointer-events:auto}
  #asHead{background:${ORANGE};color:#fff;padding:12px 14px;display:flex;justify-content:space-between;align-items:center;font-weight:700}
  #asHead button{background:none;border:0;color:#fff;font-size:20px;cursor:pointer}
  #asMsgs{flex:1;overflow:auto;padding:12px;background:#fafafa;display:flex;flex-direction:column;gap:8px}
  .asM{max-width:85%;padding:9px 12px;border-radius:12px;font-size:.92rem;line-height:1.45;white-space:pre-wrap;color:#111}
  .asM.u{align-self:flex-end;background:${ORANGE};color:#fff}.asM.b{align-self:flex-start;background:#fff;border:1px solid #e5e7eb}
  #asChips{display:flex;flex-wrap:wrap;gap:6px;padding:0 12px 8px;background:#fafafa}
  #asChips button{padding:6px 10px;border:1px solid ${ORANGE};border-radius:999px;background:#fff7ed;color:#c2410c;font-size:.78rem;cursor:pointer}
  #asForm{display:flex;gap:8px;padding:10px;border-top:1px solid #eee}
  #asForm input{flex:1;padding:10px;border:1px solid #d1d5db;border-radius:10px;font:inherit}
  #asForm button{padding:0 14px;border:0;border-radius:10px;background:${ORANGE};color:#fff;font-weight:700;cursor:pointer}
  #asNote{font-size:.7rem;color:#94a3b8;text-align:center;padding:0 10px 8px}`;
  document.head.append(Object.assign(document.createElement('style'), { textContent: css }));

  const root = document.createElement('div');
  root.innerHTML = `
    <button id="asBtn" aria-label="Ask your store" title="Ask your store">✨</button>
    <section id="asPanel" role="dialog" aria-label="Ask your store">
      <div id="asHead"><span>✨ Ask your store</span><button id="asClose" aria-label="Close">×</button></div>
      <div id="asMsgs"></div>
      <div id="asChips"></div>
      <form id="asForm"><input id="asInput" maxlength="300" placeholder="e.g. Which product earned most this month?" autocomplete="off"><button>Ask</button></form>
      <div id="asNote">AI answers from your store's summary stats. Double-check important numbers.</div>
    </section>`;
  document.body.append(root);

  const $ = id => document.getElementById(id);
  const panel = $('asPanel'), msgs = $('asMsgs'), input = $('asInput');
  let busy = false;

  const add = (text, who) => {
    const d = document.createElement('div');
    d.className = `asM ${who}`;
    d.textContent = text;           // textContent: AI output is never injected as HTML
    msgs.append(d); msgs.scrollTop = msgs.scrollHeight;
    return d;
  };

  async function ask(q) {
    q = q.trim();
    if (!q || busy) return;
    busy = true; input.value = '';
    add(q, 'u');
    const wait = add('Looking at your store…', 'b');
    try {
      const res = await StoreManager.apiFetch('/seller/ai/insights', { method: 'POST', body: JSON.stringify({ question: q }) });
      if (res.status !== 'success') throw new Error(res.message);
      wait.textContent = res.data.answer;
    } catch (e) { wait.textContent = e.message || 'Something went wrong. Try again.'; }
    busy = false;
  }

  const toggle = open => {
    panel.classList.toggle('open', open ?? !panel.classList.contains('open'));
    if (panel.classList.contains('open')) {
      if (!msgs.children.length) add('Hi! Ask me about your sales, stock, reviews or refunds for the active store.', 'b');
      input.focus();
    }
  };

  ['Which product earned most this month?', 'How do sales compare to last month?', 'Which products are low on stock?', 'How are my reviews?']
    .forEach(t => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.onclick = () => ask(t); $('asChips').append(b); });

  $('asBtn').onclick = () => toggle();
  $('asClose').onclick = () => toggle(false);
  $('asForm').onsubmit = e => { e.preventDefault(); ask(input.value); };
  document.addEventListener('keydown', e => e.key === 'Escape' && toggle(false));

  // Reset chat when the seller switches store
  window.addEventListener('storeChanged', () => { msgs.replaceChildren(); });
})();
