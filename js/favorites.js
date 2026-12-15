// favorites.js — Trang danh sách sản phẩm yêu thích.

(function () {
  const grid = document.getElementById("grid");

  function render() {
    if (!Auth.isRenter()) {
      if (Auth.isAdmin()) {
        grid.innerHTML = `<div class="empty"><div class="big">🔒</div><p>Cấu hình đã lưu chỉ dành cho tài khoản người thuê.</p><p><a href="admin.html" class="text-link">← Mở console Admin</a></p></div>`;
        return;
      }
      grid.innerHTML = `<div class="empty">
        <div class="big">♡</div>
        <p>Đăng nhập để lưu và xem cấu hình yêu thích.</p>
        <p><a href="auth.html?mode=login" class="text-link">Đăng nhập</a> · <a href="auth.html?mode=register" class="text-link">Đăng ký tài khoản</a></p>
      </div>`;
      return;
    }

    const items = Store.getFavorites()
      .map((id) => Store.getProduct(id))
      .filter(Boolean);

    if (!items.length) {
      grid.innerHTML = `<div class="empty">
        <div class="big">♡</div>
        <p>Bạn chưa có sản phẩm yêu thích nào.</p>
        <p><a href="index.html" style="color:var(--primary);font-weight:600">← Khám phá sản phẩm</a></p>
      </div>`;
      return;
    }
    grid.innerHTML = items.map(Card.html).join("");
  }

  document.addEventListener("DOMContentLoaded", () => {
    UI.mount("favorites");
    render();
    // Khi bỏ yêu thích ngay trên trang này thì render lại danh sách.
    Card.bind(grid, render);
  });
})();
