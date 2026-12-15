// ui.js — Thành phần dùng chung: header, footer, toast, cập nhật badge giỏ hàng.

const UI = (() => {
  function escapeHtml(value) {
    return String(value || "").replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    }[character]));
  }

  function renderHeader(active) {
    const user = typeof Auth !== "undefined" ? Auth.currentUser() : null;
    const isAdmin = user && Auth.isAdmin();
    const isStaff = user && Auth.isStaff();
    const isRenter = user && Auth.isRenter();
    const isOperatorPage = (isAdmin && active === "admin") || (isStaff && active === "staff");
    const cartCount = isRenter ? Store.getCart().filter((id) => Store.getProduct(id)).length : 0;
    const favCount = isRenter ? Store.getFavorites().length : 0;
    const navLinks = isAdmin && active === "admin"
      ? `<a href="#adminMetrics" data-admin-view="overview">Tổng quan</a><a href="#paymentReviewPanel" data-admin-view="payments">Thanh toán</a><a href="#staffManagementRows" data-admin-view="people">Nhân sự</a><a href="#remoteSessionsPanel" data-admin-view="connections">Kết nối PC</a><a href="index.html">Xem trang bán</a>`
      : isStaff && active === "staff"
        ? `<a href="#staffTicketRows">Ticket</a><a href="#staffOrderRows">Đơn thanh toán</a><a href="#staffRentalRows">Phiên thuê</a><a href="index.html">Xem trang bán</a>`
        : `<a class="${active === "home" ? "active" : ""}" href="index.html">Trang chủ</a><a href="index.html#cloud-pcs">Cấu hình PC</a><a href="index.html#how-to-rent">Cách thuê</a><a href="index.html#faq">Trợ giúp</a>`;
    return `
    <header class="site-header ${isOperatorPage ? "site-header-ops" : ""}">
      <div class="header-inner">
        <a class="logo" href="index.html" aria-label="PlayCloud, về trang chủ"><span class="logo-mark">P</span><span class="logo-word">PLAY<span>CLOUD</span></span></a>
        ${active === "home" ? `<form class="search-bar" id="globalSearch" role="search"><input type="search" name="q" placeholder="Tìm cấu hình, GPU, game…" aria-label="Tìm cấu hình" /><button type="submit" aria-label="Tìm kiếm">⌕</button></form>` : ""}
        <div class="header-actions">
          ${user
            ? isAdmin
              ? `<a class="header-role-link" href="admin.html">Bảng quản lý</a><span class="account-name"><span class="account-avatar">${escapeHtml((user.name || "A").slice(0, 1).toUpperCase())}</span><span><small>Quản trị viên</small><strong>${escapeHtml(user.name)}</strong></span></span><button type="button" class="btn-outline logout-btn" id="logoutBtn">Đăng xuất</button>`
              : isStaff
                ? `<a class="header-role-link" href="staff.html">Khu vực nhân viên</a><span class="account-name"><span class="account-avatar">${escapeHtml((user.name || "S").slice(0, 1).toUpperCase())}</span><span><small>Nhân viên</small><strong>${escapeHtml(user.name)}</strong></span></span><button type="button" class="btn-outline logout-btn" id="logoutBtn">Đăng xuất</button>`
                : isRenter
                  ? `<a class="header-quick-link" href="favorites.html">Đã lưu${favCount ? `<span class="badge">${favCount}</span>` : ""}</a><a class="header-quick-link" href="cart.html">Phiên thuê<span class="badge" id="cartBadge" ${cartCount ? "" : 'style="display:none"'}>${cartCount || ""}</span></a><a class="header-quick-link" href="dashboard.html">Dashboard</a><span class="account-name"><span class="account-avatar">${escapeHtml((user.name || "U").slice(0, 1).toUpperCase())}</span><span><small>Xin chào</small><strong>${escapeHtml(user.name)}</strong></span></span><button type="button" class="btn-outline logout-btn" id="logoutBtn">Thoát</button><a class="btn-primary" href="dashboard.html">Thuê máy</a>`
                  : `<span class="account-name">Tài khoản</span><button type="button" class="btn-outline logout-btn" id="logoutBtn">Thoát</button>`
            : `<span class="guest-label">Khám phá cấu hình cloud PC</span><a class="header-login" href="auth.html?mode=login">Đăng nhập</a><a class="btn-primary" href="auth.html?mode=register">Tạo tài khoản</a>`}
        </div>
      </div>
      <nav class="store-nav ${isOperatorPage ? "operations-nav" : ""}" aria-label="Điều hướng chính">${navLinks}</nav>
    </header>`;
  }
  function renderFooter() {
    return `
    <footer class="site-footer">
      <div class="container">
        <p><strong>PLAYCLOUD</strong> — Cloud gaming, chơi game theo cách của bạn.</p>
        <p>Tài khoản, ticket và đơn chuyển khoản được lưu trên máy chủ; chưa kết nối máy cloud hoặc streaming game.</p>
      </div>
    </footer>`;
  }

  function mount(active) {
    const header = document.getElementById("app-header");
    const footer = document.getElementById("app-footer");
    if (header) header.innerHTML = renderHeader(active);
    if (footer) footer.innerHTML = renderFooter();
    if (typeof Assistant !== "undefined") Assistant.mount(active);

    const logoutButton = document.getElementById("logoutBtn");
    if (logoutButton) {
      logoutButton.addEventListener("click", async () => {
        try {
          await Auth.logout();
          location.href = "index.html";
        } catch (error) {
          console.error("Logout failed:", error);
          toast("Không thể đăng xuất. Hãy thử lại.");
        }
      });
    }

    const form = document.getElementById("globalSearch");
    if (form) {
      const params = new URLSearchParams(location.search);
      const q = params.get("q");
      if (q) form.q.value = q;
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        const query = form.q.value.trim();
        location.href = "index.html?q=" + encodeURIComponent(query);
      });
    }
  }

  function updateCartBadge() {
    const badge = document.getElementById("cartBadge");
    if (!badge) return;
    const count = Store.getCart().filter((id) => Store.getProduct(id)).length;
    if (count) {
      badge.textContent = count;
      badge.style.display = "";
    } else {
      badge.style.display = "none";
    }
  }

  let toastTimer;
  function toast(msg) {
    let el = document.getElementById("toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "toast";
      el.className = "toast";
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2200);
  }

  return { mount, updateCartBadge, toast };
})();
