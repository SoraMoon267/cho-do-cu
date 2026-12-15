// dashboard.js — Renter account: server-backed rental and payment history.

(function () {
  const root = document.getElementById("dashboardRoot");
  const user = Auth.currentUser();
  if (!user || !Auth.isRenter()) {
    document.addEventListener("DOMContentLoaded", () => {
      UI.mount("dashboard");
      root.innerHTML = user
        ? `<div class="empty"><div class="big">🔒</div><p>Tài khoản nhân viên không có chức năng renter.</p><p><a class="text-link" href="${Auth.isAdmin() ? "admin.html" : "staff.html"}">← Mở khu vực vận hành</a></p></div>`
        : `<div class="empty"><div class="big">🔐</div><p>Đăng nhập để mở dashboard gamer.</p><p><a class="text-link" href="auth.html?mode=login&next=dashboard.html">Đăng nhập</a> · <a class="text-link" href="auth.html?mode=register&next=dashboard.html">Đăng ký</a></p></div>`;
    });
    return;
  }
  const NETWORK_RESULT_KEY = "playcloud_network_result";
  const SHORT_RENTAL_DURATIONS = [2, 5, 10, 20, 30, 40, 60];
  const HOURLY_DURATIONS = [1, 3, 6, 12];
  const MONTHLY_DURATIONS = [1, 3, 6];
  const NODES = {
    singapore: "Singapore",
    hongkong: "Hong Kong",
    tokyo: "Tokyo",
  };
  const RENTABLE_CONFIG_IDS = new Set([
    "cloud-rtx-3060", "cloud-rtx-4070", "cloud-rtx-4090",
    "cloud-rtx-3080", "cloud-rtx-4060", "cloud-rtx-4080",
  ]);
  const emptyData = () => ({
    instance: null,
    installs: [],
    driveRequests: [],
    supportRequests: [],
  });

  function escapeHtml(value) {
    return String(value || "").replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    }[character]));
  }

  function getDataKey() {
    return `playcloud_renter_${encodeURIComponent(user.email.toLowerCase())}`;
  }

  function loadData() {
    const raw = localStorage.getItem(getDataKey());
    if (!raw) return emptyData();
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      !Array.isArray(parsed.installs) ||
      !Array.isArray(parsed.driveRequests) ||
      !Array.isArray(parsed.supportRequests)
    ) {
      throw new Error("Dữ liệu dashboard không hợp lệ. Hãy kiểm tra localStorage của tài khoản này.");
    }
    return { ...emptyData(), ...parsed };
  }

  let data;
  let instanceTimer;
  try {
    data = loadData();
  } catch (error) {
    UI.mount("dashboard");
    root.innerHTML = `<div class="empty"><div class="big">⚠</div><p>${escapeHtml(error.message)}</p></div>`;
    console.error("PlayCloud dashboard data error:", error);
    return;
  }

  function saveData() {
    localStorage.setItem(getDataKey(), JSON.stringify(data));
  }

  function formatDate(timestamp) {
    return new Date(timestamp).toLocaleString("vi-VN", {
      dateStyle: "short",
      timeStyle: "short",
    });
  }

  function addMonths(timestamp, months) {
    const date = new Date(timestamp);
    const day = date.getDate();
    date.setDate(1);
    date.setMonth(date.getMonth() + months);
    const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
    date.setDate(Math.min(day, lastDay));
    return date.getTime();
  }

  function getConfig(id) {
    return Store.getProducts().find((product) => product.id === id) || null;
  }

  function hourlyRate(config) {
    return Number(config.price);
  }

  function monthlyRate(config) {
    return Math.round(Number(config.dailyPrice || Number(config.price) * 18) * 30 * 0.7);
  }

  function durationLabel(mode, duration) {
    if (mode === "month") return `${duration} tháng`;
    if (mode === "minute") return `${duration} phút`;
    return `${duration} giờ`;
  }

  function selectedQuote() {
    const config = getConfig(document.getElementById("rentConfig").value);
    if (!config) return null;
    const period = document.getElementById("rentPeriod").value;
    const duration = Number(document.getElementById("rentDuration").value);
    const node = document.getElementById("rentNode");
    const nodeOption = node.options[node.selectedIndex];
    const unitPrice = period === "month" ? monthlyRate(config) : hourlyRate(config);
    const total = period === "minute"
      ? Math.ceil(unitPrice * duration / 60)
      : unitPrice * duration;
    return {
      config,
      period,
      duration,
      node: node.value,
      nodeName: NODES[node.value],
      estimatedPing: Number(nodeOption.dataset.ping),
      total,
      unitPrice,
      unit: period === "month" ? "tháng" : "giờ",
    };
  }

  function fillConfigs() {
    const select = document.getElementById("rentConfig");
    const products = Store.getProducts().filter((product) => RENTABLE_CONFIG_IDS.has(product.id));
    select.innerHTML = products.map((product) =>
      `<option value="${escapeHtml(product.id)}">${escapeHtml(product.title)} · ${Store.formatPrice(product.price)}/giờ</option>`
    ).join("");
    if (!products.length) {
      select.innerHTML = '<option value="">Chưa có cấu hình khả dụng</option>';
      document.getElementById("spinUpButton").disabled = true;
    }
  }

  function updateDurationOptions() {
    const period = document.getElementById("rentPeriod").value;
    const duration = document.getElementById("rentDuration");
    const choices = period === "minute"
      ? SHORT_RENTAL_DURATIONS
      : period === "month" ? MONTHLY_DURATIONS : HOURLY_DURATIONS;
    duration.innerHTML = choices
      .map((value) => `<option value="${value}">${durationLabel(period, value)}</option>`)
      .join("");
    updateQuote();
  }

  function updateQuote() {
    const quoteElement = document.getElementById("rentQuote");
    const quote = selectedQuote();
    if (!quote) {
      quoteElement.textContent = "Hiện chưa có cấu hình để thuê.";
      return;
    }
    const periodPrice = quote.period === "month"
      ? `${Store.formatPrice(quote.unitPrice)} / tháng`
      : quote.period === "minute"
        ? `${Store.formatPrice(quote.unitPrice)} / giờ · tính theo phút`
        : `${Store.formatPrice(quote.unitPrice)} / giờ`;
    quoteElement.innerHTML = `
      <span>Giá gói</span><strong>${periodPrice}</strong>
      <span>Node</span><strong>${escapeHtml(quote.nodeName)} · ping ước tính ~${quote.estimatedPing} ms</strong>
      <span>Tổng dự kiến</span><strong class="quote-total">${Store.formatPrice(quote.total)}</strong>
      <small>${quote.period === "month"
        ? "Gói tháng áp dụng mức giảm 30% so với giá ngày."
        : quote.period === "minute"
          ? "Gói treo nhanh tính theo đơn giá giờ; 60 phút bằng đúng giá 1 giờ. Đơn được kích hoạt sau khi xác nhận thanh toán."
          : "Đơn chỉ được kích hoạt sau khi Admin xác nhận chuyển khoản."}</small>`;
  }

  function renderOverview() {
    document.getElementById("renterName").textContent = user.name;
    document.getElementById("driveCapacity").textContent = "Chưa cấp phát";
  }

  function renderInstance() {
    clearInterval(instanceTimer);
    const container = document.getElementById("instanceRoot");
    const badge = document.getElementById("instanceStatus");
    const instance = data.instance;
    const active = instance && instance.status === "running" && instance.endsAt > Date.now();
    const canRenew = instance && instance.status !== "stopped";
    const expiryNotice = document.getElementById("instanceExpiryNotice");

    if (!instance) {
      badge.textContent = "Chưa có phiên";
      container.innerHTML = `<div class="instance-empty"><strong>Chưa có phiên thuê đang chạy</strong><p>Phiên được ghi nhận sau khi Admin xác nhận thanh toán. Streaming game chưa được tích hợp.</p></div>`;
      expiryNotice.hidden = true;
      expiryNotice.innerHTML = "";
      return;
    }

    if (instance.status === "running" && instance.endsAt <= Date.now()) {
      instance.status = "expired";
    }
    badge.textContent = active ? "Đang thuê" : instance.status === "stopped" ? "Đã dừng" : "Đã hết hạn";
    container.innerHTML = `
      <div class="instance-card">
        <div class="instance-machine">
          <span class="instance-live-dot ${active ? "is-live" : ""}"></span>
          <div><strong>${escapeHtml(instance.configTitle)}</strong><small>${escapeHtml(instance.nodeName)} · ${instance.mode === "minute" ? "Treo nhanh · theo phút" : instance.mode === "month" ? "Gói tháng" : "Thuê theo giờ"}</small></div>
        </div>
        <div class="instance-countdown"><span>${active ? "Thời gian còn lại" : "Kết thúc lúc"}</span><strong id="instanceTime"></strong></div>
        <div class="instance-controls">
          ${active ? `<a class="btn-primary" href="session.html">▶ Kết nối máy chủ</a>` : ""}
          <button type="button" class="btn-outline" id="renewInstance" ${canRenew ? "" : "disabled"}>↻ Gia hạn phiên</button>
          <button type="button" class="btn-outline" disabled title="Chưa tích hợp WebRTC">WebRTC chưa kết nối</button>
          <button type="button" class="btn-outline" disabled title="Ứng dụng client chưa sẵn sàng">Client chưa sẵn sàng</button>
          <button type="button" class="link-danger" id="stopInstance" ${active ? "" : "disabled"}>Dừng máy</button>
        </div>
        <p class="cloud-disclaimer">${active ? "Nút kết nối mở giao diện desktop mô phỏng; nền tảng streaming game thật chưa được kết nối." : "Phiên được kích hoạt sau khi Admin xác nhận chuyển khoản. Nền tảng streaming game chưa được kết nối."}</p>
      </div>`;

    const timeElement = document.getElementById("instanceTime");
    let expiryNoticeState = null;
    function tick() {
      const remainingMs = instance.endsAt - Date.now();
      if (remainingMs <= 0) {
        instance.status = "expired";
        renderInstance();
        return;
      }
      const warningThreshold = instance.mode === "month" ? 24 * 60 * 60 * 1000 : 10 * 60 * 1000;
      const isExpiring = remainingMs <= warningThreshold;
      if (expiryNoticeState !== isExpiring) {
        expiryNotice.hidden = !isExpiring;
        expiryNotice.innerHTML = isExpiring
          ? `<strong>Thời gian thuê sắp hết.</strong><span>Tạo đơn gia hạn và chờ Admin xác nhận thanh toán để nối thêm thời gian thuê.</span><button type="button" class="btn-primary" id="renewFromExpiry">Tạo đơn gia hạn</button>`
          : "";
        expiryNoticeState = isExpiring;
      }
      if (instance.mode === "month") {
        const days = Math.floor(remainingMs / 86400000);
        const hours = Math.floor((remainingMs % 86400000) / 3600000);
        timeElement.textContent = `${days} ngày ${hours} giờ`;
      } else {
        const hours = Math.floor(remainingMs / 3600000);
        const minutes = Math.floor((remainingMs % 3600000) / 60000);
        const seconds = Math.floor((remainingMs % 60000) / 1000);
        timeElement.textContent = `${hours.toString().padStart(2, "0")}:${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
      }
    }
    if (active) {
      tick();
      instanceTimer = setInterval(() => {
        if (document.getElementById("instanceTime")) tick();
      }, 1000);
    } else {
      timeElement.textContent = formatDate(instance.endsAt);
      if (instance.status === "expired") {
        expiryNotice.hidden = false;
        expiryNotice.innerHTML = `<strong>Thời gian thuê đã hết.</strong><span>Phiên ứng dụng đã kết thúc; streaming game chưa được tích hợp.</span><button type="button" class="btn-primary" id="renewFromExpiry">Tạo đơn gia hạn</button>`;
      } else {
        expiryNotice.hidden = true;
        expiryNotice.innerHTML = "";
      }
    }

    const renew = () => {
      runAction(() => {
        const config = getConfig(instance.configId);
        if (!config) throw new Error("Không tìm thấy cấu hình để gia hạn.");
        document.getElementById("rentConfig").value = instance.configId;
        document.getElementById("rentNode").value = instance.node;
        document.getElementById("rentPeriod").value = instance.mode;
        updateDurationOptions();
        document.getElementById("rentDuration").value = String(instance.duration);
        updateQuote();
        document.getElementById("rentForm").scrollIntoView({ behavior: "smooth", block: "center" });
        return submitRentalOrder();
      });
    };

    document.getElementById("renewInstance").addEventListener("click", renew);
    const renewFromExpiry = document.getElementById("renewFromExpiry");
    if (renewFromExpiry) renewFromExpiry.addEventListener("click", renew);

    document.getElementById("stopInstance").addEventListener("click", () => {
      runAction(async () => {
        try {
          const stopped = await Auth.request("/api/rentals/current/stop", { method: "POST" });
          await refreshRentalData();
          UI.toast(stopped.refundAmount > 0
            ? `Đã dừng phiên. Khoản hoàn dự kiến ${Store.formatPrice(stopped.refundAmount)} đang chờ nhân viên xử lý.`
            : "Đã dừng phiên thuê; không còn thời lượng chưa sử dụng để hoàn.");
        } catch (error) {
          UI.toast(error.message || "Không thể dừng phiên.");
          console.error("Rental stop failed:", error);
        }
      });
    });
  }

  async function submitRentalOrder() {
    const quote = selectedQuote();
    if (!quote) throw new Error("Vui lòng chọn cấu hình máy.");
    const result = await Auth.request("/api/rentals/orders", {
      method: "POST",
      body: JSON.stringify({
        configId: quote.config.id,
        node: quote.node,
        mode: quote.period,
        duration: quote.duration,
      }),
    });
    renderPaymentInstructions(result.order, result.payment);
    await refreshRentalData();
    document.getElementById("rentalPaymentRoot").scrollIntoView({ behavior: "smooth", block: "center" });
    UI.toast("Đã tạo đơn. Chuyển khoản rồi báo hoàn thành để được đối soát.");
  }

  function renderPaymentInstructions(order, payment, paymentSubmittedAt = null) {
    const container = document.getElementById("rentalPaymentRoot");
    if (!order) {
      container.innerHTML = "";
      container.dataset.orderId = "";
      return;
    }
    container.dataset.orderId = order.id;
    container.dataset.paymentSubmittedAt = String(paymentSubmittedAt || "");
    const qr = payment?.qrImageUrl
      ? `<img class="bank-transfer-qr" src="${escapeHtml(payment.qrImageUrl)}" alt="QR chuyển khoản Vietcombank" />`
      : `<p class="payment-warning">Admin chưa cấu hình ảnh QR chuyển khoản. Vui lòng liên hệ hỗ trợ.</p>`;
    container.innerHTML = `
      <article class="bank-transfer-card">
        <div><span class="eyebrow">ĐƠN THUÊ · ${escapeHtml(order.id.slice(0, 8).toUpperCase())}</span><h3>Chuyển khoản ngân hàng</h3></div>
        <p>Ngân hàng: <strong>${escapeHtml(payment?.bankName || "Vietcombank")}</strong></p>
        <p>Số tiền: <strong>${Store.formatPrice(order.amount)}</strong></p>
        <p>Nội dung chuyển khoản (bắt buộc): <strong class="transfer-reference">${escapeHtml(order.transferReference)}</strong></p>
        <p>Đơn thuê: <strong>${escapeHtml(order.configTitle)} · ${escapeHtml(durationLabel(order.mode, order.duration))}</strong></p>
        <p class="panel-note">Đơn chờ thanh toán giữ nguyên thời lượng và số tiền lúc tạo; thay đổi lựa chọn phía trên không cập nhật đơn này. Nếu muốn chọn gói khác, hãy hủy đơn cũ trong danh sách bên dưới rồi tạo đơn mới.</p>
        ${qr}
        ${paymentSubmittedAt ? "" : '<button class="btn-outline" type="button" id="dashboardCancelOrderBtn">Hủy đơn để tạo đơn mới</button>'}
        <p class="panel-note">QR tĩnh có thể không tự điền số tiền/nội dung; hãy kiểm tra đúng số tiền và mã chuyển khoản trên trước khi gửi. Sau khi chuyển khoản xong, báo hoàn thành để Admin/nhân viên kiểm tra giao dịch.</p>
        ${paymentSubmittedAt
          ? `<p class="auth-success">Đã báo hoàn thành thanh toán. Đơn đang chờ Admin/nhân viên đối soát.</p>`
          : `<button class="btn-primary" type="button" id="dashboardPaymentCompleteBtn">Tôi đã chuyển khoản · Báo hoàn thành</button>`}
      </article>`;
    const cancelButton = document.getElementById("dashboardCancelOrderBtn");
    if (cancelButton) {
      cancelButton.addEventListener("click", async () => {
        if (!window.confirm("Hủy đơn đang chờ này? Chỉ tiếp tục nếu bạn chưa chuyển khoản. Sau khi hủy, bạn có thể tạo đơn mới.")) return;
        cancelButton.disabled = true;
        try {
          await Auth.request(`/api/rentals/orders/${encodeURIComponent(order.id)}/cancel`, { method: "POST" });
          await refreshRentalData();
          UI.toast("Đã hủy đơn. Bạn có thể chọn thời lượng và tạo đơn mới.");
        } catch (error) {
          cancelButton.disabled = false;
          UI.toast(error.message || "Không thể hủy đơn thuê.");
        }
      });
    }
    const completeButton = document.getElementById("dashboardPaymentCompleteBtn");
    if (completeButton) {
      completeButton.addEventListener("click", async () => {
        if (!window.confirm("Chỉ báo hoàn thành nếu bạn đã chuyển đúng số tiền và nội dung chuyển khoản. Tiếp tục?")) return;
        completeButton.disabled = true;
        try {
          const result = await Auth.request(`/api/rentals/orders/${encodeURIComponent(order.id)}/payment-complete`, {
            method: "POST",
          });
          renderPaymentInstructions(order, payment, result.paymentSubmittedAt);
          await refreshRentalData();
          UI.toast("Đã báo thanh toán; Admin/nhân viên sẽ đối soát.");
        } catch (error) {
          completeButton.disabled = false;
          UI.toast(error.message || "Không thể báo hoàn thành thanh toán.");
          console.error("Payment completion report failed:", error);
        }
      });
    }
  }

  function renderRentalOrders(orders) {
    const container = document.getElementById("rentalOrdersRoot");
    container.innerHTML = orders.length
      ? `<h3>Lịch sử thuê máy</h3><div class="table-scroll"><table class="history-table">
          <thead><tr><th>Ngày tạo</th><th>Cấu hình / thời lượng</th><th>Đã thanh toán</th><th>Trạng thái / hoàn tiền</th></tr></thead>
          <tbody>${orders.map((order) => `<tr>
            <td>${escapeHtml(formatDate(order.created_at))}</td>
            <td>${escapeHtml(order.config_title)}<small class="admin-subline">${escapeHtml(order.node_name)} · ${durationLabel(order.mode, order.duration)}</small>
              ${order.starts_at ? `<small class="admin-subline">Bắt đầu ${escapeHtml(formatDate(order.starts_at))}${order.ends_at ? ` · kết thúc ${escapeHtml(formatDate(order.ends_at))}` : ""}</small>` : ""}
              ${order.status === "pending" ? `<small class="admin-subline">Nội dung CK: ${escapeHtml(order.transfer_reference)}</small>` : ""}
              ${order.rejection_note ? `<small class="payment-warning">${escapeHtml(order.rejection_note)}</small>` : ""}
            </td>
            <td>${Store.formatPrice(order.amount)}</td>
            <td>${order.status === "pending" ? `${order.payment_submitted_at ? "Đã báo thanh toán · chờ đối soát" : "Chưa báo đã thanh toán"} <button class="btn-outline" type="button" data-cancel-rental-order="${escapeHtml(order.id)}">Hủy đơn</button>` : order.status === "approved" ? (order.starts_at > Date.now() ? `Đã xác nhận · bắt đầu ${escapeHtml(formatDate(order.starts_at))}` : "Đang thuê / đã xác nhận") : order.status === "stopped" ? `Đã dừng${Number(order.refund_amount) > 0 ? `<small class="admin-subline">Hoàn ${Store.formatPrice(order.refund_amount)} · ${order.refund_status === "paid" ? "đã hoàn" : "chờ nhân viên hoàn"}</small>` : ""}` : order.status === "cancelled" ? "Đã hủy" : "Bị từ chối"}</td>
          </tr>`).join("")}</tbody>
        </table></div>`
      : "";
  }

  async function refreshRentalData() {
    const [instanceResult, ordersResult] = await Promise.all([
      Auth.request("/api/rentals/current"),
      Auth.request("/api/rentals/orders"),
    ]);
    const rental = instanceResult.instance;
    data.instance = rental
      ? {
          configId: rental.config_id,
          configTitle: rental.config_title,
          node: rental.node,
          nodeName: rental.node_name,
          mode: rental.mode,
          duration: rental.duration,
          startedAt: rental.starts_at,
          endsAt: rental.ends_at,
          totalPaid: rental.amount,
          status: rental.status === "approved" && rental.ends_at > Date.now() ? "running" : rental.status,
        }
      : null;
    renderInstance();
    renderRentalOrders(ordersResult.orders);
    const pendingOrder = ordersResult.orders.find((order) => order.status === "pending");
    const createOrderButton = document.getElementById("spinUpButton");
    if (createOrderButton) {
      createOrderButton.disabled = Boolean(pendingOrder);
      createOrderButton.textContent = pendingOrder ? "Hãy xử lý đơn đang chờ trước" : "Tạo đơn thuê & thanh toán";
    }
    const paymentRoot = document.getElementById("rentalPaymentRoot");
    if (
      pendingOrder &&
      (paymentRoot.dataset.orderId !== pendingOrder.id ||
        paymentRoot.dataset.paymentSubmittedAt !== String(pendingOrder.payment_submitted_at || ""))
    ) {
      const payment = await Auth.request("/api/payment-info");
      renderPaymentInstructions({
        id: pendingOrder.id,
        amount: pendingOrder.amount,
        configTitle: pendingOrder.config_title,
        nodeName: pendingOrder.node_name,
        mode: pendingOrder.mode,
        duration: pendingOrder.duration,
        transferReference: pendingOrder.transfer_reference,
      }, payment, pendingOrder.payment_submitted_at);
    } else {
      if (!pendingOrder) renderPaymentInstructions(null);
    }
    renderHistory(ordersResult.orders);
    return ordersResult.orders;
  }

  document.getElementById("rentalOrdersRoot")?.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-cancel-rental-order]");
    if (!button) return;
    if (!window.confirm("Bạn có chắc muốn hủy đơn thuê đang chờ duyệt?")) return;
    button.disabled = true;
    try {
      await Auth.request(`/api/rentals/orders/${encodeURIComponent(button.dataset.cancelRentalOrder)}/cancel`, { method: "POST" });
      await refreshRentalData();
      UI.toast("Đã hủy đơn thuê.");
    } catch (error) {
      button.disabled = false;
      UI.toast(error.message || "Không thể hủy đơn thuê.");
    }
  });

  function renderHistory(orders = []) {
    const body = document.getElementById("transactionHistory");
    if (!orders.length) {
      body.innerHTML = '<tr><td colspan="4" class="table-empty">Chưa có đơn thuê.</td></tr>';
      return;
    }
    body.innerHTML = orders.map((order) => `
      <tr>
        <td>${escapeHtml(formatDate(order.created_at))}</td>
        <td>Đơn thuê · ${order.status === "approved" ? "Đã xác nhận" : order.status === "pending" ? (order.payment_submitted_at ? "Đã báo thanh toán · chờ đối soát" : "Chưa báo đã thanh toán") : order.status === "rejected" ? "Bị từ chối" : order.status === "cancelled" ? "Đã hủy" : "Đã dừng"}</td>
        <td>${escapeHtml(order.config_title)} · ${escapeHtml(order.transfer_reference)}</td>
        <td>${Store.formatPrice(order.amount)}</td>
      </tr>`).join("");
  }

  function renderRequests(listId, entries, emptyText) {
    const list = document.getElementById(listId);
    list.innerHTML = entries.length
      ? entries.slice(0, 5).map((entry) =>
        `<li><span>${escapeHtml(entry.detail)}</span><small>${escapeHtml(formatDate(entry.createdAt))} · ${escapeHtml(entry.status || "Đang chờ (demo)")}</small></li>`
      ).join("")
      : `<li class="request-empty">${emptyText}</li>`;
  }

  function renderRequestsLists() {
    renderRequests("installRequests", data.installs, "Chưa có yêu cầu cài game.");
    renderRequests("driveRequests", data.driveRequests, "Chưa có yêu cầu mở rộng Cloud Drive.");
  }

  function renderSupportTickets(tickets) {
    const categories = {
      lag: "Lag / độ trễ",
      disconnect: "Mất kết nối",
      game: "Lỗi game",
      payment: "Giao dịch / thanh toán",
      other: "Khác",
      suggestion: "Khảo sát cấu hình",
    };
    const statuses = { open: "Chờ Staff tiếp nhận", in_progress: "Đang xử lý", resolved: "Đã xử lý" };
    const list = document.getElementById("supportRequests");
    list.innerHTML = tickets.length
      ? tickets.map((ticket) => `<li>
          <span><strong>${escapeHtml(categories[ticket.category] || "Hỗ trợ")}</strong> · ${escapeHtml(ticket.details)}</span>
          <small>${escapeHtml(formatDate(ticket.created_at))} · ${escapeHtml(statuses[ticket.status] || ticket.status)}${ticket.assigned_name ? ` · ${escapeHtml(ticket.assigned_name)}` : ""}</small>
        </li>`).join("")
      : '<li class="request-empty">Bạn chưa gửi ticket hỗ trợ.</li>';
  }

  async function refreshSupportTickets() {
    const result = await Auth.request("/api/rentals/tickets");
    renderSupportTickets(result.tickets);
  }

  function renderNetworkSummary() {
    const element = document.getElementById("networkSummary");
    const raw = localStorage.getItem(NETWORK_RESULT_KEY);
    if (!raw) {
      element.innerHTML = 'Chưa có kết quả speedtest. <a href="index.html#networkTestTitle">Kiểm tra mạng trên trang chủ</a> để trợ lý gợi ý bitrate.';
      return null;
    }
    try {
      const result = JSON.parse(raw);
      if (typeof result.ping !== "number" || typeof result.speed !== "number") {
        throw new Error("Kết quả kiểm tra mạng không hợp lệ.");
      }
      const ageMinutes = Math.max(0, Math.floor((Date.now() - result.measuredAt) / 60000));
      element.textContent = `Speedtest máy chủ demo gần nhất: ping ${result.ping} ms · tải ${result.speed} Mbps · ${ageMinutes < 1 ? "vừa xong" : `${ageMinutes} phút trước`}.`;
      return result;
    } catch (error) {
      element.textContent = error.message;
      console.error("Could not read saved network test:", error);
      return null;
    }
  }

  async function measureNetworkForAdvice() {
    const existing = localStorage.getItem(NETWORK_RESULT_KEY);
    if (existing) {
      const saved = JSON.parse(existing);
      if (Date.now() - saved.measuredAt < 10 * 60 * 1000) return saved;
    }

    const pingSamples = [];
    for (let index = 0; index < 4; index += 1) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);
      const startedAt = performance.now();
      try {
        const response = await fetch(`/health?probe=ai-${Date.now()}-${index}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) {
          throw new Error("Không đo được mạng tự động: hãy chạy website qua máy chủ Node.js.");
        }
        const health = await response.json();
        if (!health.ok) throw new Error("Máy chủ đo mạng chưa sẵn sàng.");
        pingSamples.push(performance.now() - startedAt);
      } finally {
        clearTimeout(timeout);
      }
    }
    pingSamples.sort((a, b) => a - b);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    const startedAt = performance.now();
    try {
      const response = await fetch(`/api/speedtest?probe=ai-${Date.now()}`, {
        cache: "no-store",
        signal: controller.signal,
      });
      if (!response.ok || !response.headers.get("content-type")?.includes("application/octet-stream")) {
        throw new Error("Không đo được tốc độ tải. Chạy website qua máy chủ Node.js rồi thử lại.");
      }
      const bytes = await response.arrayBuffer();
      if (bytes.byteLength !== 4 * 1024 * 1024) {
        throw new Error("Máy chủ đo mạng trả về dữ liệu không đầy đủ.");
      }
      const speed = (bytes.byteLength * 8) / ((performance.now() - startedAt) / 1000) / 1_000_000;
      const result = {
        ping: Math.round((pingSamples[1] + pingSamples[2]) / 2),
        speed: Number(speed.toFixed(1)),
        measuredAt: Date.now(),
      };
      localStorage.setItem(NETWORK_RESULT_KEY, JSON.stringify(result));
      return result;
    } finally {
      clearTimeout(timeout);
    }
  }

  function runAction(action) {
    try {
      const result = action();
      if (result && typeof result.catch === "function") {
        result.catch((error) => {
          UI.toast(error.message || "Không thể hoàn tất thao tác.");
          console.error("Renter dashboard action failed:", error);
        });
      }
    } catch (error) {
      UI.toast(error.message || "Không thể hoàn tất thao tác demo.");
      console.error("Renter dashboard action failed:", error);
    }
  }

  function render() {
    renderOverview();
    renderInstance();
    renderHistory();
    renderRequestsLists();
    refreshSupportTickets().catch((error) => {
      console.error("Could not load support tickets:", error);
      UI.toast(error.message || "Không thể tải ticket hỗ trợ.");
    });
    updateQuote();
    renderNetworkSummary();
  }

  function init() {
    UI.mount("dashboard");
    fillConfigs();
    updateDurationOptions();
    renderOverview();
    renderInstance();
    renderHistory();
    renderRequestsLists();
    renderNetworkSummary();
    refreshRentalData().catch((error) => {
      console.error("Could not load account rental data:", error);
      UI.toast(error.message || "Không thể tải thông tin thuê máy.");
    });
    window.setInterval(() => {
      refreshRentalData().catch((error) => {
        console.error("Could not refresh account rental data:", error);
      });
    }, 15000);
    window.setInterval(() => {
      refreshSupportTickets().catch((error) => {
        console.error("Could not refresh support tickets:", error);
      });
    }, 30000);

    document.getElementById("rentConfig").addEventListener("change", updateQuote);
    document.getElementById("rentNode").addEventListener("change", updateQuote);
    document.getElementById("rentDuration").addEventListener("change", updateQuote);
    document.getElementById("rentPeriod").addEventListener("change", updateDurationOptions);

    document.getElementById("rentForm").addEventListener("submit", (event) => {
      event.preventDefault();
      runAction(async () => {
        await submitRentalOrder();
        document.querySelector(".active-instance-panel").scrollIntoView({ behavior: "smooth", block: "center" });
      });
    });

    document.getElementById("openDriveExpand").addEventListener("click", () => {
      document.getElementById("driveForm").scrollIntoView({ behavior: "smooth", block: "center" });
    });
    document.getElementById("driveForm").addEventListener("submit", (event) => {
      event.preventDefault();
      runAction(() => {
        const extraGb = Number(document.getElementById("driveAddGb").value);
        if (![50, 100, 500].includes(extraGb)) throw new Error("Gói Cloud Drive không hợp lệ.");
        data.driveRequests.unshift({ detail: `Yêu cầu mở rộng thêm ${extraGb} GB`, status: "Chưa xử lý · lưu trên trình duyệt", createdAt: Date.now() });
        saveData();
        renderRequestsLists();
        UI.toast("Đã lưu yêu cầu minh hoạ trên trình duyệt; chưa tạo ổ đĩa hoặc thanh toán.");
      });
    });

    document.getElementById("installForm").addEventListener("submit", (event) => {
      event.preventDefault();
      runAction(() => {
        const input = document.getElementById("installGame");
        const game = input.value.trim();
        if (game.length < 2) throw new Error("Tên game cần ít nhất 2 ký tự.");
        data.installs.unshift({ detail: `Yêu cầu cài game: ${game}`, createdAt: Date.now() });
        saveData();
        renderRequestsLists();
        input.value = "";
        UI.toast("Đã lưu yêu cầu cài game demo.");
      });
    });

    document.getElementById("supportForm").addEventListener("submit", (event) => {
      event.preventDefault();
      runAction(async () => {
        const issue = document.getElementById("supportIssue");
        const details = document.getElementById("supportDetails");
        if (details.value.trim().length < 5) throw new Error("Mô tả sự cố cần ít nhất 5 ký tự.");
        await Auth.request("/api/rentals/tickets", {
          method: "POST",
          body: JSON.stringify({ category: issue.value, details: details.value.trim() }),
        });
        await refreshSupportTickets();
        details.value = "";
        UI.toast("Đã gửi ticket tới đội ngũ hỗ trợ.");
      });
    });

    document.getElementById("hardwareSurveyForm").addEventListener("submit", (event) => {
      event.preventDefault();
      runAction(async () => {
        const games = document.getElementById("surveyGames").value.trim();
        const resolution = document.getElementById("surveyResolution").value.trim() || "Chưa nêu";
        const comment = document.getElementById("surveyComment").value.trim() || "Không có góp ý thêm";
        const details = [
          `Game muốn chơi: ${games}`,
          `GPU mong muốn: ${document.getElementById("surveyGpu").value}`,
          `RAM mong muốn: ${document.getElementById("surveyRam").value}`,
          `Mục tiêu hình ảnh: ${resolution}`,
          `Ngân sách mỗi giờ: ${document.getElementById("surveyBudget").value}`,
          `Ý kiến thêm: ${comment}`,
        ].join("\n");
        await Auth.request("/api/rentals/tickets", {
          method: "POST",
          body: JSON.stringify({ category: "suggestion", details }),
        });
        document.getElementById("hardwareSurveyForm").reset();
        await refreshSupportTickets();
        UI.toast("Đã gửi khảo sát tới Admin và nhân viên.");
      });
    });

    document.getElementById("gameAdviceForm").addEventListener("submit", async (event) => {
      event.preventDefault();
      const game = document.getElementById("gameTitle").value.trim();
      const normalizedGame = game.toLowerCase();
      const configs = Store.getProducts();
      const config = configs.find((item) => (item.games || []).some((title) => title.toLowerCase().includes(normalizedGame) || normalizedGame.includes(title.toLowerCase())))
        || configs.find((item) => item.category === "caocap")
        || configs[0];
      if (!config) {
        document.getElementById("gameAdvice").textContent = "Chưa có cấu hình khả dụng để gợi ý.";
        return;
      }
      const adviceElement = document.getElementById("gameAdvice");
      adviceElement.textContent = "Đang đo mạng tới máy chủ demo để tối ưu gợi ý...";
      let network = null;
      let networkError = "";
      try {
        network = await measureNetworkForAdvice();
        renderNetworkSummary();
      } catch (error) {
        networkError = error?.name === "AbortError"
          ? "Phép đo mạng quá thời gian chờ."
          : error.message;
        console.error("Automatic network test failed:", error);
        renderNetworkSummary();
      }
      const speed = network?.speed || 0;
      const ping = network?.ping;
      const stream = speed >= 50
        ? { resolution: "1440p", bitrate: "25–35 Mbps" }
        : speed >= 25
          ? { resolution: "1080p", bitrate: "12–20 Mbps" }
          : speed >= 10
            ? { resolution: "720p", bitrate: "6–10 Mbps" }
            : { resolution: "480p", bitrate: "3–5 Mbps" };
      const monthly = monthlyRate(config);
      document.getElementById("gameAdvice").innerHTML = `
        <strong>Gợi ý cho ${escapeHtml(game)}: ${escapeHtml(config.title)}</strong>
        <span>GPU ${escapeHtml(config.gpu || "đang cập nhật")} · RAM ${escapeHtml(config.ram || "đang cập nhật")}</span>
        <span>Stream tham khảo: ${stream.resolution} · ${stream.bitrate}${ping == null ? " · chưa có số đo ping" : ` · ping đo tới demo ${ping} ms`}</span>
        ${networkError ? `<span class="ai-network-error">${escapeHtml(networkError)} Bitrate đang dùng mức an toàn mặc định.</span>` : ""}
        <span>Chi phí dự kiến: ${Store.formatPrice(hourlyRate(config))}/giờ · khoảng ${Store.formatPrice(monthly)}/tháng (gói demo).</span>
        <a href="product.html?id=${encodeURIComponent(config.id)}">Xem cấu hình →</a>`;
    });
  }

  document.addEventListener("DOMContentLoaded", init);
})();
