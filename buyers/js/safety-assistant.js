(() => {
  const API = 'https://marketmix-backend.onrender.com/api';
  let ctx = {}, busy = false, panel, log, input;

  const el = (tag, css, text) => {
    const node = document.createElement(tag);
    if (css) node.style.cssText = css;
    if (text) node.textContent = text;
    return node;
  };
  const add = node => { log.appendChild(node); log.scrollTop = log.scrollHeight; return node; };
  const bubble = (text, mine) => add(el('div',
    `margin:6px 0;padding:10px;border-radius:10px;white-space:pre-wrap;background:${mine ? '#FF7A00' : '#f3f4f6'};color:${mine ? '#fff' : '#111'}`, text));

  function build() {
    panel = el('div', 'position:fixed;right:12px;bottom:12px;width:min(380px,calc(100vw - 24px));height:min(520px,80vh);z-index:10000;background:#fff;border:1px solid #e5e7eb;border-radius:14px;box-shadow:0 12px 40px rgba(0,0,0,.25);display:flex;flex-direction:column;font:14px system-ui');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Safety Assistant');
    const head = el('div', 'display:flex;justify-content:space-between;padding:12px;background:#000;color:#fff;border-radius:14px 14px 0 0', 'Safety Assistant');
    const close = el('button', 'background:none;border:0;color:#fff;cursor:pointer', '✕');
    close.type = 'button';
    close.setAttribute('aria-label', 'Close Safety Assistant');
    close.onclick = () => { panel.style.display = 'none'; };
    head.appendChild(close);
    log = el('div', 'flex:1;overflow-y:auto;padding:10px');
    log.setAttribute('aria-live', 'polite');
    const form = el('form', 'display:flex;gap:6px;padding:10px');
    input = el('input', 'flex:1;padding:10px;border:1px solid #ddd;border-radius:8px');
    input.placeholder = 'Ask a question…';
    input.maxLength = 400;
    input.setAttribute('aria-label', 'Ask the Safety Assistant');
    const send = el('button', 'background:#FF7A00;color:#fff;border:0;border-radius:8px;padding:0 14px', 'Send');
    send.type = 'submit';
    form.append(input, send);
    form.onsubmit = e => { e.preventDefault(); ask(input.value.trim()); };
    panel.append(head, log, form);
    document.body.appendChild(panel);
  }

  async function ask(question) {
    if (busy || question.length < 3) return;
    const token = localStorage.getItem('token');
    if (!token) return (location.href = 'login for buyers.html');
    busy = true;
    input.value = '';
    bubble(question, true);
    const wait = bubble('Checking…');
    try {
      const response = await fetch(`${API}/buyer/ai/safety`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ question, order_id: ctx.orderId, seller_store_id: ctx.storeId }),
        signal: AbortSignal.timeout(35000)
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.message || 'Something went wrong');
      render(wait, body.data);
    } catch (error) {
      wait.textContent = error.message || 'Could not get a safety answer.';
    } finally {
      busy = false;
    }
  }

  function safeActionUrl(value) {
    try {
      const url = new URL(value, window.location.href);
      if (!['http:', 'https:'].includes(url.protocol) || url.origin !== window.location.origin) return null;
      return `${url.pathname}${url.search}${url.hash}`;
    } catch {
      return null;
    }
  }

  function render(box, data) {
    box.textContent = data.answer || '';
    if (Array.isArray(data.steps) && data.steps.length) {
      const list = el('ol', 'padding-left:18px;margin:8px 0');
      data.steps.forEach(step => list.appendChild(el('li', '', step)));
      box.appendChild(list);
    }
    if (data.draft_complaint) {
      const copy = el('button', 'display:block;margin:6px 0', 'Copy complaint');
      copy.type = 'button';
      copy.onclick = async () => {
        try {
          await navigator.clipboard.writeText(data.draft_complaint);
          copy.textContent = 'Copied';
        } catch {
          copy.textContent = 'Copy failed';
        }
      };
      box.append(el('blockquote', 'margin:8px 0;padding:8px;background:#fff;border-left:3px solid #FF7A00', data.draft_complaint), copy);
    }
    if (data.suggested_action) {
      const url = safeActionUrl(data.suggested_action.url);
      if (url) {
        const action = el('a', 'display:inline-block;margin-top:6px;color:#FF7A00;font-weight:700', data.suggested_action.label);
        action.href = url;
        box.appendChild(action);
      }
    }
    log.scrollTop = log.scrollHeight;
  }

  window.openSafety = (options = {}) => {
    if (!panel) build();
    ctx = options || {};
    log.textContent = '';
    panel.style.display = 'flex';
    if (ctx.question) ask(ctx.question);
  };
})();
