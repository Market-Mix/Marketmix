(() => {
  const API = 'https://marketmix-backend.onrender.com/api';
  const CLIENT_ID = '849940344676-n4kcsnk7ueqj3jlnbfm51nts7csg915r.apps.googleusercontent.com';

  window.initGoogleAuth = ({ role, intent, onSuccess, onError }) =>
    window.addEventListener('load', () => {
      const box = document.getElementById('google-signin-container');
      if (!window.google) return onError('Google Sign-In unavailable');
      google.accounts.id.initialize({
        client_id: CLIENT_ID,
        callback: async ({ credential }) => {
          try {
            const res = await fetch(`${API}/auth/google`, {
              method: 'POST', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ credential, role, intent })
            });
            const json = await res.json();
            if (!res.ok) return onError(json.message);
            await onSuccess(json.data);
          } catch { onError('Network error. Try again.'); }
        }
      });
      google.accounts.id.renderButton(box, {
        theme: 'outline', size: 'large', logo_alignment: 'center',
        text: intent === 'signup' ? 'signup_with' : 'signin_with',
        width: Math.min(400, box.offsetWidth)
      });
    });

  window.finishBuyer = async ({ user, token }) => {
    ['token', 'buyer_token'].forEach(k => localStorage.setItem(k, token));
    ['user', 'buyer_user'].forEach(k => localStorage.setItem(k, JSON.stringify(user)));
    localStorage.setItem('userRole', 'buyer');

    const post = (path, body) => fetch(API + path, {
      method: 'POST', body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }
    }).catch(() => null);
    const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch { return d; } };

    const left = [];
    for (const item of read('wishlist', [])) {
      const r = await post('/wishlist/add', { product_id: item.id || item.product_id || item });
      if (!r?.ok) left.push(item);
    }
    localStorage.setItem('wishlist', JSON.stringify(left));

    const ctx = read('post_auth_return_context', null);
    if (ctx?.productId) await post('/cart/add', { product_id: ctx.productId, quantity: 1 });

    const target = localStorage.getItem('after_login_redirect') ||
      localStorage.getItem('post_login_redirect') || '/buyers/buyers%20homepage.html';
    ['after_login_redirect', 'post_login_redirect', 'post_auth_return_context']
      .forEach(k => localStorage.removeItem(k));
    location.href = target;
  };

  window.finishSeller = async ({ user, token }) => {
    ['token', 'seller_token'].forEach(k => localStorage.setItem(k, token));
    ['user', 'seller_user'].forEach(k => localStorage.setItem(k, JSON.stringify(user)));
    localStorage.setItem('userRole', 'seller');
    localStorage.setItem('signupDetails', JSON.stringify({
      fullName: `${user.firstName} ${user.lastName}`, email: user.email }));
    const json = await fetch(`${API}/seller/stores`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json()).catch(() => null);
    location.href = json?.data?.stores?.length === 0 ? 'setup-store.html' : 'sellers layout.html';
  };
})();
