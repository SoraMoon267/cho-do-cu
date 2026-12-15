// Rental checkout with manual bank-transfer review.

(function () {
  const root = document.getElementById("cartRoot");
  let durationSelection = "hour:3";

  function parseDurationSelection(value = durationSelection) {
    const [mode, rawDuration] = value.split(":");
    return { mode, duration: Number(rawDuration) };
  }

  function durationLabel(mode, duration) {
    if (mode === "minute") return `${duration} phút`;
    if (mode === "month") return `${duration} tháng`;
    return `${duration} giờ`;
  }

  function escapeHtml(value) {
    return String(value || "").replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    }[character]));
  }

  function getItems() {
    return Store.getCart().map((id) => Store.getProduct(id)).filter(Boolean);
  }

  function renderPayment(order, payment, paymentSubmittedAt = null) {
    const durationText = durationLabel(order.mode, order.duration);
    root.innerHTML = `
      <section class="payment-card bank-transfer-card">
        <h2>Chuyển khoản ngân hàng · ${escapeHtml(order.id.slice(0, 8).toUpperCase())}</h2>
        <p>${escapeHtml(order.configTitle)} · ${durationText} · ${escapeHtml(order.nodeName)}</p>
        <p class="payment-total">Số tiền: <strong>${Store.formatPrice(order.amount)}</strong></p>
        <p>Nội dung chuyển khoản (bắt buộc): <strong class="transfer-reference">${escapeHtml(order.transferReference)}</strong></p>
        ${paymentSubmittedAt ? "" : '<button class="btn-outline" type="button" id="cancelPendingOrderBtn">Hủy đơn để tạo đơn mới</button>'}
        ${payment?.qrImageUrl
          ? `<img class="bank-transfer-qr" src="${escapeHtml(payment.qrImageUrl)}" alt="QR chuyển khoản Vietcombank" />`
          : `<p class="payment-warning">Chưa cấu hình QR chuyển khoản. Vui lòng liên hệ hỗ trợ.</p>`}
        <p class="panel-note">QR tĩnh có thể không tự điền số tiền/nội dung; hãy kiểm tra đúng số tiền và mã chuyển khoản trên trước khi gửi. Sau khi chuyển khoản xong, báo hoàn thành để Admin/nhân viên kiểm tra giao dịch.</p>
        ${paymentSubmittedAt
          ? `<p class="auth-success">Đã báo hoàn thành thanh toán. Đơn đang chờ Admin/nhân viên đối soát.</p>`
          : `<button class="btn-primary" type="button" id="paymentCompleteBtn">Tôi đã chuyển khoản · Báo hoàn thành</button>`}
        <a class="btn-outline" href="dashboard.html">Theo dõi đơn thuê</a>
      </section>`;
    const cancelButton = document.getElementById("cancelPendingOrderBtn");
    if (cancelButton) {
      cancelButton.addEventListener("click", async () => {
        if (!window.confirm("Hủy đơn đang chờ này? Chỉ tiếp tục nếu bạn chưa chuyển khoản. Đơn đã hủy không thể khôi phục.")) return;
        cancelButton.disabled = true;
        try {
          await Auth.request(`/api/rentals/orders/${encodeURIComponent(order.id)}/cancel`, { method: "POST" });
          Store.toggleCart(order.configId);
          durationSelection = `${order.mode}:${order.duration}`;
          UI.updateCartBadge();
          render();
          UI.toast("Đã hủy đơn. Bạn có thể đổi thời lượng và tạo đơn mới.");
        } catch (error) {
          cancelButton.disabled = false;
          UI.toast(error.message || "Không thể hủy đơn thuê.");
        }
      });
    }
    const completeButton = document.getElementById("paymentCompleteBtn");
    if (completeButton) {
      completeButton.addEventListener("click", async () => {
        if (!window.confirm("Chỉ báo hoàn thành nếu bạn đã chuyển đúng số tiền và nội dung chuyển khoản. Tiếp tục?")) return;
        completeButton.disabled = true;
        try {
          const result = await Auth.request(`/api/rentals/orders/${encodeURIComponent(order.id)}/payment-complete`, {
            method: "POST",
          });
          renderPayment(order, payment, result.paymentSubmittedAt);
          UI.toast("Đã báo thanh toán; Admin/nhân viên sẽ đối soát.");
        } catch (error) {
          completeButton.disabled = false;
          UI.toast(error.message || "Không thể báo hoàn thành thanh toán.");
          console.error("Payment completion report failed:", error);
        }
      });
    }
  }

  async function showPendingPayment() {
    const { orders } = await Auth.request("/api/rentals/orders");
    const pendingOrder = orders.find((order) => order.status === "pending");
    if (!pendingOrder) return false;
    const payment = await Auth.request("/api/payment-info");
    renderPayment({
      id: pendingOrder.id,
      configId: pendingOrder.config_id,
      configTitle: pendingOrder.config_title,
      nodeName: pendingOrder.node_name,
      duration: pendingOrder.duration,
      mode: pendingOrder.mode,
      amount: pendingOrder.amount,
      transferReference: pendingOrder.transfer_reference,
    }, payment, pendingOrder.payment_submitted_at);
    return true;
  }

  function render() {
    if (!Auth.isRenter()) {
      root.innerHTML = Auth.isAdmin()
        ? `<div class="empty"><div class="big">🔒</div><p>Đặt thuê chỉ dành cho tài khoản người thuê.</p><p><a href="admin.html" class="text-link">← Mở console Admin</a></p></div>`
        : `<div class="empty"><div class="big">☁️</div><p>Đăng nhập hoặc đăng ký tài khoản để tạo đơn thuê.</p><p><a href="auth.html?mode=login&next=cart.html" class="text-link">Đăng nhập</a> · <a href="auth.html?mode=register" class="text-link">Đăng ký</a></p></div>`;
      return;
    }

    const items = getItems();
    if (!items.length) {
      Store.clearCart();
      UI.updateCartBadge();
      root.innerHTML = `<div class="empty"><div class="big">🛒</div><p>Chưa chọn cấu hình thuê.</p><p><a href="index.html" class="text-link">← Chọn cấu hình cloud</a></p></div>`;
      showPendingPayment().catch((error) => {
        console.error("Could not load pending bank transfer:", error);
      });
      return;
    }

    const { mode: selectedMode, duration: selectedDuration } = parseDurationSelection();
    const total = items.reduce((sum, product) => {
      const unitPrice = Number(product.price);
      return sum + (selectedMode === "minute"
        ? Math.ceil(unitPrice * selectedDuration / 60)
        : unitPrice * selectedDuration);
    }, 0);
    root.innerHTML = `
      <div class="cart-layout">
        <div id="cartItems">
          ${items.map((product) => `
            <div class="cart-item" data-id="${escapeHtml(product.id)}">
              <a href="product.html?id=${encodeURIComponent(product.id)}"><img src="${escapeHtml(product.image)}" alt="${escapeHtml(product.title)}" /></a>
              <div><a class="ci-title" href="product.html?id=${encodeURIComponent(product.id)}">${escapeHtml(product.title)}</a>
                <div class="ci-price">${Store.formatPrice(product.price)} / giờ</div>
                <div class="panel-note">${escapeHtml(product.location || "Cloud server")}</div></div>
              <button class="link-danger" type="button" data-remove="${escapeHtml(product.id)}" title="Xoá">🗑️</button>
            </div>`).join("")}
        </div>
        <aside class="cart-summary">
          <h3>Thời lượng thuê</h3>
          <label class="duration-label" for="durationHours">Thuê trong</label>
          <select id="durationHours" class="duration-select">
            ${[2, 5, 10, 20, 30, 40, 60].map((minutes) => `<option value="minute:${minutes}" ${selectedMode === "minute" && minutes === selectedDuration ? "selected" : ""}>${minutes} phút · treo nhanh</option>`).join("")}
            ${[1, 3, 6, 12].map((hours) => `<option value="hour:${hours}" ${selectedMode === "hour" && hours === selectedDuration ? "selected" : ""}>${hours} giờ</option>`).join("")}
          </select>
          <div class="line"><span>Số cấu hình</span><span>${items.length}</span></div>
          <div class="line"><span>Thời lượng</span><span>${durationLabel(selectedMode, selectedDuration)}</span></div>
          <div class="line total"><span>Tổng chuyển khoản</span><span>${Store.formatPrice(total)}</span></div>
          <p class="panel-note">${selectedMode === "minute" ? "Gói treo nhanh tính theo giá giờ; 60 phút bằng giá 1 giờ." : "Giá tính theo số giờ thuê."}</p>
          ${items.length > 1 ? `<p class="payment-warning">Mỗi đơn thuê dùng một máy. Vui lòng chỉ chọn một cấu hình để tiếp tục.</p>` : ""}
          <button class="btn-primary" id="checkoutBtn" type="button" style="width:100%;margin-top:14px;justify-content:center" ${items.length > 1 ? "disabled" : ""}>Tạo đơn chuyển khoản</button>
        </aside>
      </div>
      <div id="cartPaymentRoot" class="rental-payment-root"></div>`;

    root.querySelectorAll("[data-remove]").forEach((button) => {
      button.addEventListener("click", () => {
        Store.removeFromCart(button.dataset.remove);
        UI.updateCartBadge();
        render();
      });
    });
    document.getElementById("durationHours").addEventListener("change", (event) => {
      durationSelection = event.target.value;
      render();
    });
    document.getElementById("checkoutBtn").addEventListener("click", async () => {
      const product = items[0];
      const button = document.getElementById("checkoutBtn");
      button.disabled = true;
      try {
        const result = await Auth.request("/api/rentals/orders", {
          method: "POST",
          body: JSON.stringify({
            configId: product.id,
            node: "singapore",
            mode: selectedMode,
            duration: selectedDuration,
          }),
        });
        Store.clearCart();
        UI.updateCartBadge();
        const target = document.getElementById("cartPaymentRoot");
        root.querySelector(".cart-layout").hidden = true;
        target.innerHTML = "";
        renderPayment(result.order, result.payment);
      } catch (error) {
        button.disabled = false;
        UI.toast(error.message || "Không thể tạo đơn thuê.");
        console.error("Rental checkout failed:", error);
      }
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    UI.mount("cart");
    render();
  });
})();
