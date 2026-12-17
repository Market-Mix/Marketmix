(() => {
  const esc = value => String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[character]));
  const ICON = { success: 'fa-circle-check', error: 'fa-circle-xmark', warning: 'fa-triangle-exclamation', info: 'fa-circle-info' };
  const TITLE = { success: 'Success', error: 'Something went wrong', warning: 'Heads up', info: 'Notice' };

  window.mmToast = (message, type = 'info', options = {}) => {
    if (!ICON[type]) type = 'info';
    let box = document.getElementById('mmToasts');
    if (!box) {
      box = document.createElement('div');
      box.id = 'mmToasts';
      document.body.appendChild(box);
    }
    const text = String(message ?? '');
    const key = type + text;
    [...box.children].filter(toast => toast.dataset.k === key).forEach(toast => toast.remove());
    while (box.children.length >= 4) box.firstChild.remove();
    const toast = document.createElement('div');
    toast.className = `mm-toast mm-${type}`;
    toast.dataset.k = key;
    toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
    toast.innerHTML = `<i class="fas ${ICON[type]}"></i><div class="mm-body"><b>${esc(options.title || TITLE[type])}</b><p>${esc(text)}</p></div><button class="mm-x" aria-label="Dismiss">&times;</button>`;
    let timer;
    const close = () => {
      clearTimeout(timer);
      toast.classList.add('mm-out');
      setTimeout(() => toast.remove(), 180);
    };
    if (options.actions?.length) {
      const actions = document.createElement('div');
      actions.className = 'mm-actions';
      options.actions.forEach((action, index) => {
        const button = document.createElement('button');
        button.textContent = action.label;
        if (action.primary ?? index === 0) button.className = 'mm-primary';
        button.onclick = () => {
          close();
          action.onClick?.();
        };
        actions.appendChild(button);
      });
      toast.querySelector('.mm-body').appendChild(actions);
    }
    toast.querySelector('.mm-x').onclick = close;
    const duration = options.duration ?? (options.actions?.length ? 10000 : type === 'error' ? 6500 : 4000);
    const arm = () => { if (duration) timer = setTimeout(close, duration); };
    toast.onmouseenter = () => clearTimeout(timer);
    toast.onmouseleave = arm;
    box.appendChild(toast);
    arm();
    return close;
  };
  window.showToast = (message, type = 'success', options) => window.mmToast(message, type, options);
  window.alert = message => window.mmToast(message, 'info', { duration: 7000 });

  const dialog = html => new Promise(resolve => {
    const wrap = document.createElement('div');
    wrap.className = 'mm-dialog';
    wrap.innerHTML = `<form class="mm-box" role="dialog" aria-modal="true">${html}</form>`;
    const form = wrap.firstChild;
    const onKey = event => { if (event.key === 'Escape') finish(null); };
    const finish = value => {
      document.removeEventListener('keydown', onKey);
      wrap.remove();
      resolve(value);
    };
    document.addEventListener('keydown', onKey);
    wrap.onclick = event => { if (event.target === wrap) finish(null); };
    form.onsubmit = event => {
      event.preventDefault();
      finish(form);
    };
    form.querySelector('[data-cancel]').onclick = () => finish(null);
    document.body.appendChild(wrap);
    form.querySelector('input,select,textarea,[data-ok]').focus();
  });

  window.mmConfirm = options => {
    options = typeof options === 'string' ? { message: options } : options;
    const danger = options.danger ?? /delete|remove|reject|suspend|deny/i.test(`${options.title} ${options.confirmText} ${options.message}`);
    return dialog(`<h3>${esc(options.title || 'Are you sure?')}</h3><p>${esc(options.message || '')}</p>
      <div class="mm-foot"><button type="button" class="mm-btn" data-cancel>${esc(options.cancelText || 'Cancel')}</button>
      <button class="mm-btn ${danger ? 'danger' : 'primary'}" data-ok>${esc(options.confirmText || 'Confirm')}</button></div>`).then(Boolean);
  };

  window.mmPrompt = options => {
    options = typeof options === 'string' ? { message: options } : options;
    const required = options.required === false ? '' : 'required';
    const minLength = options.minLength ? `minlength="${options.minLength}"` : '';
    const field = options.options
      ? `<select name="v" ${required}>${options.options.map(option => {
        const [value, label] = Array.isArray(option) ? option : [option, option];
        return `<option value="${esc(value)}" ${String(value) === String(options.value) ? 'selected' : ''}>${esc(label)}</option>`;
      }).join('')}</select>`
      : options.multiline
        ? `<textarea name="v" rows="3" ${required} ${minLength} placeholder="${esc(options.placeholder || '')}">${esc(options.value || '')}</textarea>`
        : `<input name="v" type="${esc(options.type || 'text')}" ${required} ${minLength} value="${esc(options.value || '')}" placeholder="${esc(options.placeholder || '')}">`;
    return dialog(`<h3>${esc(options.title || 'Enter a value')}</h3>${options.message ? `<p>${esc(options.message)}</p>` : ''}${field}
      <div class="mm-foot"><button type="button" class="mm-btn" data-cancel>Cancel</button>
      <button class="mm-btn ${/reject|delete|suspend/i.test(options.confirmText || '') ? 'danger' : 'primary'}" data-ok>${esc(options.confirmText || 'OK')}</button></div>`)
      .then(form => form ? form.elements.v.value.trim() : null);
  };
})();
