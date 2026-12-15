// product.js — Trang chi tiết một sản phẩm.

(function () {
  const root = document.getElementById("detailRoot");

  function render() {
    const id = new URLSearchParams(location.search).get("id");
    const p = id ? Store.getProduct(id) : null;

    if (!p) {
      root.innerHTML = `<div class="empty">
        <div class="big">😕</div>
        <p>Không tìm thấy sản phẩm này.</p>
        <p><a href="index.html" style="color:var(--primary);font-weight:600">← Về trang chủ</a></p>
      </div>`;
      return;
    }

    document.getElementById("crumb").textContent = p.title;
    document.title = p.title + " — PlayCloud";

    const user = Auth.isRenter() ? Auth.currentUser() : null;
    const isAdmin = Auth.isAdmin();
    const inCart = user && Store.getCart().includes(p.id);
    const isFav = user && Store.getFavorites().includes(p.id);
    const esc = Card.escapeHtml;
    const dailyPrice = p.dailyPrice || Number(p.price) * 18;
    const specs = [
      ["CPU", p.cpu],
      ["GPU", p.gpu],
      ["RAM", p.ram],
      ["Ổ cứng", p.storage],
    ];
    const games = p.games || [];

    root.innerHTML = `
    <div class="detail">
      <div class="detail-img">
        <img src="${p.image}" alt="${esc(p.title)}" />
      </div>
      <div>
        <h1>${esc(p.title)}</h1>
        <div class="detail-price">${Store.formatPrice(p.price)}<small> / giờ</small><span class="detail-daily-price">${Store.formatPrice(dailyPrice)} / ngày</span></div>

        <ul class="detail-info">
          <li><span>Gói cấu hình</span><span>${Store.categoryName(p.category)}</span></li>
          <li><span>Trạng thái máy</span><span>${Store.conditionName(p.condition) || "Sẵn sàng"}</span></li>
          <li><span>Lượt thuê hiện tại</span><span>${p.activeRentalCount ? `Đang được thuê · ${p.activeRentalCount} phiên` : "Hiện không có phiên thuê"}</span></li>
          <li><span>Máy chủ</span><span>⌖ ${esc(p.location || "Cloud server")}</span></li>
        </ul>

        <h3 class="detail-section-title">Thông số máy</h3>
        <ul class="hardware-list">${specs.map(([label, value]) => `<li><span>${label}</span><strong>${esc(value || "Chưa cập nhật")}</strong></li>`).join("")}</ul>
        ${(p.fpsBenchmarks && p.fpsBenchmarks.length) ? `
        <h3 class="detail-section-title">⚡ Hiệu năng Benchmark FPS thực tế</h3>
        <ul class="installed-games" style="display:grid;grid-template-columns:repeat(auto-fill, minmax(220px, 1fr));gap:10px;margin-bottom:16px;">
          ${p.fpsBenchmarks.map(b => `<li style="display:flex;justify-content:space-between;align-items:center;padding:10px 14px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;">
            <span><strong>${esc(b.game)}</strong> <small style="color:var(--muted)">(${esc(b.setting)})</small></span>
            <strong style="color:#059669;font-size:14px;">${esc(b.fps)}</strong>
          </li>`).join("")}
        </ul>` : ""}
        <h3 class="detail-section-title">Game đã cài sẵn</h3>
        ${games.length ? `<ul class="installed-games">${games.map((game) => `<li>🎮 ${esc(game)}</li>`).join("")}</ul>` : `<p class="detail-desc">Danh sách game chưa được cập nhật.</p>`}
        <p class="detail-desc">${esc(p.description || "")}</p>

        <div class="seller-box">
          <div class="name">☁️ Hạ tầng cloud gaming PlayCloud</div>
          <div class="cloud-disclaimer">Bản giao diện demo — chưa kết nối máy chủ stream thực tế.</div>
        </div>

        ${user
          ? `<div class="detail-actions">
               <button class="btn-primary" id="cartBtn" style="flex:1">${inCart ? "✓ Đã chọn cấu hình" : "＋ Chọn cấu hình"}</button>
               <button class="btn-outline" id="favBtn">${isFav ? "♥ Đã lưu" : "♡ Lưu cấu hình"}</button>
             </div>`
          : isAdmin
            ? `<div class="detail-actions guest-actions"><a class="btn-primary" href="admin.html">Mở console Admin</a></div>`
            : `<div class="detail-actions guest-actions">
               <a class="btn-primary" href="auth.html?mode=register">Đăng ký để thuê máy</a>
               <a class="btn-outline" href="auth.html?mode=login">Đăng nhập</a>
             </div>`}
      </div>
    </div>`;

    if (!user) return;

    const cartBtn = document.getElementById("cartBtn");
    cartBtn.addEventListener("click", () => {
      const added = Store.toggleCart(p.id);
      cartBtn.textContent = added ? "✓ Đã chọn cấu hình" : "＋ Chọn cấu hình";
      UI.updateCartBadge();
      UI.toast(added ? "Đã thêm cấu hình vào phiên thuê" : "Đã bỏ cấu hình khỏi phiên thuê");
    });

    const favBtn = document.getElementById("favBtn");
    favBtn.addEventListener("click", () => {
      const active = Store.toggleFavorite(p.id);
      favBtn.textContent = active ? "♥ Đã lưu" : "♡ Lưu cấu hình";
      UI.toast(active ? "Đã lưu cấu hình" : "Đã bỏ cấu hình đã lưu");
    });
  }

  document.addEventListener("DOMContentLoaded", async () => {
    UI.mount("product");
    render();
    if (typeof Store.fetchConfigs === "function") {
      await Store.fetchConfigs();
      render();
    }
  });
})();
