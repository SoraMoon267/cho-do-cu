// card.js — Render thẻ sản phẩm và gắn sự kiện (yêu thích, thêm giỏ hàng).

const Card = (() => {
  function html(p, options = {}) {
    const user = Auth.isRenter() ? Auth.currentUser() : null;
    const isAdmin = Auth.isAdmin();
    const inCart = user && Store.getCart().includes(p.id);
    const isFav = user && Store.getFavorites().includes(p.id);
    const specs = [
      ["CPU", p.cpu],
      ["GPU", p.gpu],
      ["RAM", p.ram],
      ["SSD", p.storage],
    ].filter(([, value]) => value);
    const isReady = (p.condition || "ready") === "ready";
    return `
    <article class="card ${!isReady ? "card-unavailable" : ""}" data-id="${p.id}">
      <div class="card-img">
        <a class="image-link" href="product.html?id=${p.id}">
          <img src="${p.image}" alt="${escapeHtml(p.title)}" loading="lazy" />
        </a>
        ${p.badge ? `<span class="card-badge-pill">${escapeHtml(p.badge)}</span>` : ""}
        ${user ? `<button class="fav-btn ${isFav ? "active" : ""}" data-fav="${p.id}" title="Lưu cấu hình" aria-label="Lưu cấu hình">${isFav ? "♥" : "♡"}</button>` : ""}
      </div>
      <div class="card-body">
        <a class="card-title" href="product.html?id=${p.id}">${escapeHtml(p.title)}</a>
        <div class="card-prices">
          <div class="card-price">${Store.formatPrice(p.price)}<small> / giờ</small></div>
        </div>
        <ul class="spec-list">${specs.filter(([label]) => ["GPU", "RAM", "SSD"].includes(label)).map(([label, value]) => `<li><span>${label}</span><strong>${escapeHtml(value)}</strong></li>`).join("")}</ul>
        ${(p.fpsBenchmarks && p.fpsBenchmarks.length) ? `
          <div class="card-fps-preview" title="${escapeHtml(p.fpsBenchmarks.map(b => `${b.game}: ${b.fps} (${b.setting})`).join(" · "))}">
            <span class="fps-icon">⚡</span>
            <span><strong>${escapeHtml(p.fpsBenchmarks[0].game)}</strong>: ${escapeHtml(p.fpsBenchmarks[0].fps)} <small>(${escapeHtml(p.fpsBenchmarks[0].setting)})</small></span>
          </div>` : ""}
        <div class="games-preview">🎮 ${(p.games || []).length ? `${(p.games || []).slice(0, 2).map(escapeHtml).join(" · ")}${p.games.length > 2 ? ` +${p.games.length - 2}` : ""}` : "Xem danh sách game"}</div>
        <div class="card-meta">
          <span class="tag ${p.condition === "ready" ? "tag-ready" : p.condition === "maintenance" ? "tag-maintenance" : "tag-soon"}">${Store.conditionName(p.condition) || "Sẵn sàng"}</span>
          <span>⌖ ${escapeHtml(p.location || "Cloud server")}</span>
        </div>
        ${p.activeRentalCount ? `<div class="card-rental-status" aria-live="polite">Đang được thuê · ${p.activeRentalCount} phiên</div>` : ""}
        <a class="card-details-link" href="product.html?id=${p.id}">Xem cấu hình đầy đủ →</a>
        <div class="card-actions">
          ${options && options.compare ? `<button type="button" class="compare-toggle" data-compare="${p.id}" aria-pressed="false">＋ So sánh</button>` : ""}
          ${isAdmin
            ? `<span class="guest-label">Admin · chỉ xem</span>`
            : !isReady
              ? `<button class="add-cart" disabled style="opacity:0.6;cursor:not-allowed">Đang bảo trì</button>`
              : `<button class="add-cart ${inCart ? "in-cart" : ""}" data-cart="${p.id}">
                   ${user ? (inCart ? "✓ Đã chọn máy" : "＋ Chọn cấu hình") : "Đăng nhập để thuê"}
                 </button>`}
        </div>
      </div>
    </article>`;
  }

  function escapeHtml(str) {
    return String(str || "").replace(/[&<>"']/g, (c) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    }[c]));
  }

  // Gắn sự kiện chung cho một container chứa nhiều thẻ.
  function bind(container, onChange) {
    container.addEventListener("click", (e) => {
      const favBtn = e.target.closest("[data-fav]");
      if (favBtn) {
        e.preventDefault();
        if (!Auth.isRenter()) {
          if (Auth.isAdmin()) {
            UI.toast("Chức năng này chỉ dành cho tài khoản người thuê.");
            return;
          }
          location.href = "auth.html?mode=login";
          return;
        }
        const active = Store.toggleFavorite(favBtn.dataset.fav);
        favBtn.classList.toggle("active", active);
        favBtn.textContent = active ? "♥" : "♡";
        UI.toast(active ? "Đã thêm vào yêu thích" : "Đã bỏ yêu thích");
        if (onChange) onChange();
        return;
      }
      const cartBtn = e.target.closest("[data-cart]");
      if (cartBtn) {
        e.preventDefault();
        if (!Auth.isRenter()) {
          if (Auth.isAdmin()) {
            UI.toast("Chức năng này chỉ dành cho tài khoản người thuê.");
            return;
          }
          location.href = "auth.html?mode=login";
          return;
        }
        const added = Store.toggleCart(cartBtn.dataset.cart);
        cartBtn.classList.toggle("in-cart", added);
        cartBtn.textContent = added ? "✓ Đã chọn máy" : "＋ Chọn cấu hình";
        UI.updateCartBadge();
        UI.toast(added ? "Đã thêm vào giỏ hàng" : "Đã bỏ khỏi giỏ hàng");
        if (onChange) onChange();
      }
    });
  }

  return { html, bind, escapeHtml };
})();
