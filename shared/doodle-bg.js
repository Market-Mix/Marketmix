(() => {
  const card = document.querySelector('.login-box') ||
               document.querySelector('.signup-container, .login-container');
  if (!card) return;

  const icons = ['cart-shopping','bag-shopping','gift','tag','truck','box','credit-card','wallet',
                 'store','basket-shopping','receipt','percent','shirt','headphones','mobile-screen','heart'];

  document.head.insertAdjacentHTML('beforeend', `<style>
    .doodle-host{position:relative;isolation:isolate}
    .doodle-bg{position:absolute;inset:0;z-index:-1;overflow:hidden;border-radius:inherit;pointer-events:none;
      display:grid;grid-template-columns:repeat(auto-fill,minmax(52px,1fr));grid-auto-rows:52px;place-items:center;align-content:start}
    .doodle-bg i{color:#000;opacity:.06;animation:doodle-spin 20s linear infinite}
    .doodle-bg i:nth-child(even){font-size:14px;animation-duration:28s;animation-direction:reverse;position:relative;top:12px}
    .doodle-bg i:nth-child(3n){font-size:24px;animation-duration:36s}
    @keyframes doodle-spin{to{transform:rotate(360deg)}}
    @media (prefers-reduced-motion:reduce){.doodle-bg i{animation:none}}
  </style>`);

  const bg = document.createElement('div');
  bg.className = 'doodle-bg';
  bg.setAttribute('aria-hidden', 'true');
  bg.innerHTML = Array.from({ length: 200 }, (_, i) =>
    `<i class="fas fa-${icons[(i * 5) % icons.length]}"></i>`).join('');

  card.classList.add('doodle-host');
  card.prepend(bg);
})();
