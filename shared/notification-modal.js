window.openNotification = async (n, { apiBase, token, onRead }) => {
  const safe = u => {
    try {
      const x = new URL(u, location.origin);
      return /^https?:$/.test(x.protocol) ? x.href : null;
    } catch {
      return null;
    }
  };
  const el = (tag, css, text) => Object.assign(document.createElement(tag), {
    textContent: text || '',
    style: css
  });
  const wrap = el('div', 'position:fixed;inset:0;z-index:2000;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:16px');
  const box = el('div', 'background:#fff;color:#111;border-radius:14px;max-width:520px;width:100%;max-height:90vh;overflow:auto;padding:20px');
  const img = n.bannerUrl && safe(n.bannerUrl);

  if (img) {
    box.append(Object.assign(el('img', 'width:100%;border-radius:10px;margin-bottom:12px'), {
      src: img,
      alt: ''
    }));
  }

  box.append(
    el('h3', 'margin:0 0 6px', n.title),
    el('small', 'color:#64748b', new Date(n.createdAt).toLocaleString()),
    el('p', 'white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.6', n.message)
  );

  const btn = 'border:0;border-radius:8px;padding:10px 18px;margin-right:8px;cursor:pointer;';
  const href = n.link && safe(n.link);
  if (href) {
    const go = el('button', btn + 'background:#FF7A00;color:#fff', 'View');
    go.onclick = () => location.assign(href);
    box.append(go);
  }

  const close = el('button', btn, 'Close');
  close.onclick = () => wrap.remove();
  box.append(close);
  wrap.onclick = e => {
    if (e.target === wrap) wrap.remove();
  };
  wrap.append(box);
  document.body.append(wrap);

  if (!n.isRead) {
    try {
      const response = await fetch(`${apiBase}/notifications/${n.id}/read`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}` }
      });

      if (response.ok) {
        n.isRead = true;
        onRead?.();
      } else {
        console.error(`Failed to mark notification ${n.id} as read: HTTP ${response.status}`);
      }
    } catch (error) {
      console.error(`Failed to mark notification ${n.id} as read:`, error);
    }
  }
};
