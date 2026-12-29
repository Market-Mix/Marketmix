(() => {
  const icons = ['cart-shopping','bag-shopping','gift','tag','truck','box','credit-card','wallet',
                 'store','basket-shopping','receipt','percent','shirt','headphones','mobile-screen','heart'];

  document.head.insertAdjacentHTML('beforeend', `<style>
    .doodle-bg{position:fixed;inset:0;z-index:-1;overflow:hidden;pointer-events:none;
      display:grid;grid-template-columns:repeat(auto-fill,minmax(64px,1fr));grid-auto-rows:64px;place-items:center;align-content:start}
    .doodle-bg i{color:#000;font-size:20px;opacity:.07;animation:doodle-spin 20s linear infinite}
    .doodle-bg i:nth-child(even){font-size:15px;animation-duration:28s;animation-direction:reverse;position:relative;top:16px}
    .doodle-bg i:nth-child(3n){font-size:26px;animation-duration:36s}
    @keyframes doodle-spin{to{transform:rotate(360deg)}}
    @media (prefers-reduced-motion:reduce){.doodle-bg i{animation:none}}
    @media (max-width:480px){
      body{padding:20px!important}
      .login-container{min-height:0!important}
      .login-container:not(:has(.login-box)),.login-box,.signup-container{
        border-radius:16px!important;box-shadow:0 8px 30px rgba(0,0,0,.12)!important}
    }
  </style>`);

  const count = Math.ceil(screen.width / 64) * Math.ceil(screen.height / 64);
  const bg = document.createElement('div');
  bg.className = 'doodle-bg';
  bg.setAttribute('aria-hidden', 'true');
  bg.innerHTML = Array.from({ length: count }, (_, i) =>
    `<i class="fas fa-${icons[(i * 5) % icons.length]}"></i>`).join('');
  document.body.prepend(bg);
})();
