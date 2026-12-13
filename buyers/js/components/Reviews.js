// Reviews Component
// Displays ratings and customer reviews with the ability to write new reviews

function createReviews(product) {
  const container = document.getElementById('reviews-section');
  if (!container) return;

  const rating = product.rating || 0;
  const reviewCount = product.review_count || 0;
  const reviews = product.reviews || [];

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, character => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    })[character]);
  }

  function safeMediaUrl(value) {
    if (typeof value !== 'string' || !value.trim()) return '';
    try {
      const url = new URL(value, window.location.origin);
      return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
    } catch {
      return '';
    }
  }

  function voteCount(value) {
    const count = Number(value);
    return Number.isFinite(count) && count > 0 ? Math.floor(count) : 0;
  }

  // Generate star rating
  function renderStars(rating, size = '16') {
    let stars = '';
    for (let i = 1; i <= 5; i++) {
      if (i <= Math.floor(rating)) {
        stars += `<span style="color:#f97316;font-size:${size}px">★</span>`;
      } else if (i - rating < 1 && i - rating > 0) {
        stars += `<span style="color:#f97316;font-size:${size}px">★</span>`;
      } else {
        stars += `<span style="color:#cbd5e1;font-size:${size}px">★</span>`;
      }
    }
    return stars;
  }

  const html = `
    <div style="padding:16px;border:1px solid #e2e8f0;border-radius:12px;background:#fafafa">
      <!-- Rating Summary -->
      <div style="display:flex;align-items:center;justify-content:flex-start;margin-bottom:20px;padding-bottom:20px;border-bottom:1px solid #e2e8f0">
        <div style="text-align:center">
          <div style="font-size:36px;font-weight:700;color:#1e293b">${rating.toFixed(1)}</div>
          <div style="display:flex;gap:2px">${renderStars(rating, '14')}</div>
          <div style="font-size:12px;color:#64748b;margin-top:4px">${reviewCount} reviews</div>
        </div>
      </div>

      <!-- Reviews List -->
      <div>
        <h3 style="margin:0 0 16px;font-size:16px;font-weight:700;color:#1e293b">Customer Reviews</h3>
        <div id="ai-review-summary"></div>
        <p style="margin:0 0 12px;color:#64748b;font-size:13px">To leave a review you must be a buyer who received this product; use your <a href="/buyers/purchase%20history.html">Purchase History</a> or <a href="/buyers/reviews%20ratings.html">My Reviews</a> page.</p>
        
        ${reviews.length > 0 ? `
          ${reviews.slice(0, 5).map(review => {
            const buyerName = [review.firstName, review.lastName].filter(Boolean).join(' ') || 'Anonymous';
            const comment = review.body || review.comment || 'Comment unavailable';
            const reviewDate = new Date(review.createdAt || review.created_at);
            const dateLabel = Number.isNaN(reviewDate.getTime()) ? 'Date unavailable' : reviewDate.toLocaleDateString();
            const media = Array.isArray(review.media) ? review.media : [];
            const replies = Array.isArray(review.replies) ? review.replies : [];
            const mediaHtml = media.map(item => {
              const url = safeMediaUrl(item?.url);
              if (!url) return '';
              const escapedUrl = escapeHtml(url);
              if (item.type === 'video') {
                return `<video controls preload="metadata" src="${escapedUrl}" style="display:block;max-width:100%;max-height:240px;margin-top:10px"></video>`;
              }
              if (item.type === 'image') {
                return `<img src="${escapedUrl}" alt="Review photo" loading="lazy" style="display:block;max-width:100%;max-height:240px;object-fit:contain;margin-top:10px">`;
              }
              return '';
            }).join('');
            const repliesHtml = replies.map(reply => {
              if (!reply || typeof reply.text !== 'string' || !reply.text.trim()) return '';
              const replyDate = reply.createdAt ? new Date(reply.createdAt) : null;
              const replyDateLabel = replyDate && !Number.isNaN(replyDate.getTime())
                ? replyDate.toLocaleDateString()
                : '';

              return `
                <div style="margin-top:12px;padding:10px 12px;border-left:3px solid #f97316;border-radius:6px;background:#fff7ed">
                  <div style="font-size:13px;font-weight:600;color:#9a3412">Seller reply</div>
                  <p style="margin:4px 0 0;font-size:13px;color:#475569;line-height:1.5;white-space:pre-wrap">${escapeHtml(reply.text)}</p>
                  ${replyDateLabel ? `<div style="font-size:12px;color:#94a3b8;margin-top:4px">${escapeHtml(replyDateLabel)}</div>` : ''}
                </div>
              `;
            }).join('');
            const reviewId = review.id == null ? '' : String(review.id);

            return `
            <div style="padding:12px 0;border-bottom:1px solid #e2e8f0" data-review-card>
              <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:8px">
                <div style="font-weight:600;color:#334155">${escapeHtml(buyerName)}</div>
                <div style="display:flex;gap:2px;font-size:12px">${renderStars(review.rating || 0, '12')}</div>
              </div>
              <p style="margin:0;font-size:14px;color:#475569;line-height:1.5;white-space:pre-wrap">${escapeHtml(comment)}</p>
              <div style="font-size:12px;color:#94a3b8;margin-top:4px">${escapeHtml(dateLabel)}</div>
              ${mediaHtml}
              ${repliesHtml}
              ${reviewId ? `
                <div class="review-vote-controls" style="display:flex;align-items:center;gap:8px;margin-top:12px">
                  <button type="button" data-review-id="${escapeHtml(reviewId)}" data-review-vote="helpful" aria-label="Like this review" aria-pressed="false" style="border:1px solid #cbd5e1;border-radius:6px;background:#fff;padding:5px 9px;color:#475569;cursor:pointer">Like (<span data-vote-count="helpful">${voteCount(review.helpfulCount)}</span>)</button>
                  <button type="button" data-review-id="${escapeHtml(reviewId)}" data-review-vote="not_helpful" aria-label="Dislike this review" aria-pressed="false" style="border:1px solid #cbd5e1;border-radius:6px;background:#fff;padding:5px 9px;color:#475569;cursor:pointer">Dislike (<span data-vote-count="notHelpful">${voteCount(review.notHelpfulCount)}</span>)</button>
                  <span data-vote-feedback role="status" aria-live="polite" style="font-size:12px;color:#64748b"></span>
                </div>
              ` : ''}
            </div>
          `;}).join('')}
          ${reviewCount > 5 ? `
            <div style="text-align:center;margin-top:12px;padding-top:12px;border-top:1px solid #e2e8f0">
              <button id="view-all-reviews-btn" style="
                padding:8px 16px;
                background:#f5f5f5;
                color:#f97316;
                border:1px solid #f97316;
                border-radius:6px;
                font-size:13px;
                font-weight:600;
                cursor:pointer;
                transition:all 0.2s ease;
              ">View All Reviews (${reviewCount})</button>
            </div>
          ` : ''}
        ` : `
          <p style="color:#94a3b8;font-size:14px;text-align:center;padding:20px">No reviews yet. Be the first to review!</p>
        `}
      </div>
    </div>
  `;

  container.innerHTML = html;
  mountReviewSummary(container.querySelector('#ai-review-summary'), product.id);

  container.querySelectorAll('[data-review-vote]').forEach(button => {
    button.addEventListener('click', async () => {
      const token = localStorage.getItem('token');
      if (!token) {
        localStorage.setItem('after_login_redirect', `${window.location.pathname}${window.location.search}${window.location.hash}`);
        window.location.href = '/buyers/login%20for%20buyers.html';
        return;
      }

      const controls = button.closest('.review-vote-controls');
      const feedback = controls?.querySelector('[data-vote-feedback]');
      const voteButtons = controls ? Array.from(controls.querySelectorAll('[data-review-vote]')) : [button];
      voteButtons.forEach(voteButton => { voteButton.disabled = true; });
      if (feedback) feedback.textContent = 'Saving vote…';

      try {
        const response = await fetch(`${API_BASE}/reviews/${encodeURIComponent(button.dataset.reviewId)}/vote`, {
          method: 'POST',
          headers: scopedHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({ voteType: button.dataset.reviewVote })
        });
        const result = await response.json();
        if (!response.ok || result.status !== 'success') {
          throw new Error(result.message || 'Your vote could not be saved.');
        }

        const helpfulCount = controls?.querySelector('[data-vote-count="helpful"]');
        const notHelpfulCount = controls?.querySelector('[data-vote-count="notHelpful"]');
        if (helpfulCount) helpfulCount.textContent = voteCount(result.data?.helpfulCount);
        if (notHelpfulCount) notHelpfulCount.textContent = voteCount(result.data?.notHelpfulCount);
        voteButtons.forEach(voteButton => {
          voteButton.setAttribute('aria-pressed', String(voteButton === button));
        });
        if (feedback) feedback.textContent = 'Your vote was saved.';
      } catch (error) {
        console.error('Review vote failed:', error);
        if (feedback) feedback.textContent = error.message || 'Your vote could not be saved. Please try again.';
      } finally {
        voteButtons.forEach(voteButton => { voteButton.disabled = false; });
      }
    });
  });

  // Setup event listeners
  const writeReviewBtn = document.getElementById('write-review-btn');
  const viewAllReviewsBtn = document.getElementById('view-all-reviews-btn');
  
  if (writeReviewBtn) {
    writeReviewBtn.addEventListener('click', () => openProductReviewModal(product));
    writeReviewBtn.addEventListener('mouseenter', function() {
      this.style.background = '#EA580C';
      this.style.transform = 'translateY(-2px)';
    });
    writeReviewBtn.addEventListener('mouseleave', function() {
      this.style.background = '#f97316';
      this.style.transform = 'translateY(0)';
    });
  }

  if (viewAllReviewsBtn) {
    viewAllReviewsBtn.addEventListener('click', () => {
      // Open reviews page in new tab or navigate
      window.location.href = `../reviews%20ratings.html?product=${product.id}`;
    });
  }
}

// Product-page submissions must use the eligible delivered-order flow in My Reviews.
function openProductReviewModal(product) {
  const productId = product?.id;
  alert('To review this product, use My Reviews. It will show only products from your eligible delivered orders.');
  window.location.href = `reviews%20ratings.html${productId ? `?product=${encodeURIComponent(productId)}` : ''}`;
}

function mountReviewSummary(box, productId) {
  if (!box || !productId) return;

  if (!document.getElementById('airs-css')) {
    const style = document.createElement('style');
    style.id = 'airs-css';
    style.textContent = `
      #ai-review-summary{margin:0 0 16px}
      .airs-btn{display:inline-flex;gap:8px;align-items:center;padding:11px 18px;border:0;border-radius:999px;background:linear-gradient(135deg,#FF9A3C,#FF7A00);color:#fff;font-weight:700;font-size:14px;cursor:pointer;box-shadow:0 6px 16px rgba(255,122,0,.3)}
      .airs-card{background:#fff;border:1px solid #fed7aa;border-radius:16px;overflow:hidden;box-shadow:0 8px 24px rgba(255,122,0,.1);animation:airsIn .35s ease}
      .airs-head{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding:14px 16px;background:linear-gradient(135deg,#111,#2b1a0b);color:#fff;font-weight:700}
      .airs-pill{background:#FF7A00;border-radius:999px;padding:4px 10px;font-size:12px}
      .airs-overall{padding:16px;font-size:15px;line-height:1.6;color:#1e293b;background:#fff7ed}
      .airs-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;padding:16px}
      .airs-sec{border-radius:12px;padding:12px 14px;font-size:13px;line-height:1.5;color:#334155}
      .airs-sec h4{font-size:13px;margin-bottom:8px}
      .airs-sec ul{padding-left:18px}.airs-sec li{margin-bottom:5px}
      .airs-good{background:#f0fdf4}.airs-good h4{color:#15803d}
      .airs-bad{background:#fef2f2}.airs-bad h4{color:#b91c1c}
      .airs-tip{background:#fffbeb;grid-column:1/-1}.airs-tip h4{color:#b45309}
      .airs-foot{padding:0 16px 14px;font-size:11px;color:#94a3b8}
      .airs-note{font-size:13px;color:#64748b;background:#fff7ed;border:1px dashed #fdba74;border-radius:10px;padding:10px 12px;margin-bottom:10px}
      .airs-load{border:1px solid #fed7aa;border-radius:16px;padding:16px;background:#fff;font-size:13px;color:#9a3412}
      .airs-bar{height:12px;border-radius:6px;margin-top:10px;background:linear-gradient(90deg,#ffedd5 25%,#fff7ed 50%,#ffedd5 75%);background-size:200% 100%;animation:airsShine 1.2s infinite}
      @keyframes airsShine{from{background-position:200% 0}to{background-position:-200% 0}}
      @keyframes airsIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
      @media (prefers-reduced-motion:reduce){.airs-card,.airs-bar{animation:none}}`;
    document.head.appendChild(style);
  }

  const esc = value => String(value ?? '').replace(/[&<>"']/g, character => `&#${character.charCodeAt(0)};`);
  const section = (className, title, items = []) => `
    <div class="airs-sec ${className}"><h4>${title}</h4>
      ${items.length ? `<ul>${items.map(item => `<li>${esc(item)}</li>`).join('')}</ul>` : '<p>Nothing mentioned often enough.</p>'}
    </div>`;

  function showButton(label, note = '') {
    box.innerHTML = `${note ? `<p class="airs-note" role="alert">${esc(note)}</p>` : ''}
      <button type="button" class="airs-btn">✨ ${label}</button>`;
    box.querySelector('button').onclick = load;
  }

  async function load() {
    if (!localStorage.getItem('token')) {
      localStorage.setItem('after_login_redirect', location.pathname + location.search);
      location.href = '/buyers/login%20for%20buyers.html';
      return;
    }
    box.innerHTML = `<div class="airs-load" role="status">✨ Reading reviews…
      <div class="airs-bar"></div><div class="airs-bar" style="width:80%"></div><div class="airs-bar" style="width:60%"></div></div>`;

    try {
      const response = await fetch(`${API_BASE}/buyer/ai/review-summary`, {
        method: 'POST',
        headers: scopedHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ product_id: productId })
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.message || 'Could not summarize reviews');
      const data = body.data;

      if (!data.enough_data) {
        box.innerHTML = `<p class="airs-note">Not enough reviews for a summary yet (${Number(data.count)} of 5 needed).</p>`;
        return;
      }

      const date = new Date(data.generated_at).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' });
      box.innerHTML = `
        <div class="airs-card" aria-live="polite">
          <div class="airs-head"><span>✨ AI Review Summary</span>
            <span class="airs-pill">★ ${Number(data.avg_rating).toFixed(1)} · ${Number(data.review_count)} reviews</span></div>
          <p class="airs-overall">${esc(data.summary.overall)}</p>
          <div class="airs-grid">
            ${section('airs-good', '👍 What buyers like', data.summary.positives)}
            ${section('airs-bad', '👎 Common complaints', data.summary.negatives)}
            ${section('airs-tip', '💡 Consider before buying', data.summary.consider_before_buying)}
          </div>
          <p class="airs-foot">AI-generated from ${Number(data.analyzed)} reviews on ${date}. It can be wrong, so check the reviews below.</p>
        </div>`;
    } catch (error) {
      showButton('Try again', error.message);
    }
  }

  showButton('Summarize reviews with AI');
}
