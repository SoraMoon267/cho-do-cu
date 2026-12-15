// staff.js — Staff workflows are authorized and persisted by the server.

(function () {
  const root = document.getElementById("staffRoot");
  const user = Auth.currentUser();

  function escapeHtml(value) {
    return String(value || "").replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    }[character]));
  }

  function formatDate(timestamp) {
    return new Date(Number(timestamp)).toLocaleString("vi-VN");
  }

  function rentalDurationLabel(mode, duration) {
    if (mode === "minute") return `${duration} phút · treo nhanh`;
    if (mode === "month") return `${duration} tháng`;
    return `${duration} giờ`;
  }

  function formatRemaining(endsAt) {
    const remaining = Number(endsAt) - Date.now();
    if (remaining <= 0) return "Đã hết hạn";
    const days = Math.floor(remaining / 86400000);
    const hours = Math.floor((remaining % 86400000) / 3600000);
    const minutes = Math.floor((remaining % 3600000) / 60000);
    return days ? `Còn ${days} ngày ${hours} giờ` : `Còn ${hours} giờ ${minutes} phút`;
  }

  function categoryLabel(category) {
    return ({
      lag: "Lag / độ trễ",
      disconnect: "Mất kết nối",
      game: "Lỗi game",
      payment: "Giao dịch / thanh toán",
      other: "Vấn đề khác",
      suggestion: "Khảo sát cấu hình",
    })[category] || "Hỗ trợ";
  }

  function renderTickets(tickets) {
    const container = document.getElementById("staffTicketRows");
    container.innerHTML = tickets.length
      ? tickets.map((ticket) => {
        const statusLabel = ticket.status === "open" ? "Chờ nhận" : ticket.status === "in_progress" ? "Đang xử lý" : "Đã xử lý";
        const canClaim = ticket.status === "open";
        const canResolve = ticket.status === "in_progress" && (!ticket.assigned_to || ticket.assigned_to === user.id);
        const assigned = ticket.assigned_name ? ` · Đang xử lý: ${escapeHtml(ticket.assigned_name)}` : "";
        return `<article class="ticket-card">
          <div class="ticket-card-head">
            <strong>${escapeHtml(categoryLabel(ticket.category))}</strong>
            <span class="ticket-status ${ticket.status === "resolved" ? "ticket-closed" : ""}">${statusLabel}</span>
          </div>
          <small>${escapeHtml(ticket.renter_name)} · ${escapeHtml(ticket.renter_email)} · ${escapeHtml(formatDate(ticket.created_at))}${assigned}</small>
          <p>${escapeHtml(ticket.details)}</p>
          <div class="ticket-actions">
            ${canClaim ? `<button class="btn-outline" type="button" data-ticket-action="in_progress" data-ticket-id="${escapeHtml(ticket.id)}">Nhận xử lý</button>` : ""}
            ${canResolve ? `<button class="btn-primary" type="button" data-ticket-action="resolved" data-ticket-id="${escapeHtml(ticket.id)}">Đánh dấu đã xử lý</button>` : ""}
          </div>
        </article>`;
      }).join("")
      : '<div class="instance-empty">Không có ticket cần xử lý.</div>';
  }

  function renderOrders(orders) {
    const rows = document.getElementById("staffOrderRows");
    rows.innerHTML = orders.length
      ? orders.map((order) => `<tr>
          <td><strong>${escapeHtml(order.renter_name)}</strong><small class="admin-subline">${escapeHtml(order.renter_email)}</small></td>
          <td>${escapeHtml(order.config_title)}<small class="admin-subline">${escapeHtml(order.node_name)} · ${rentalDurationLabel(order.mode, order.duration)}</small></td>
          <td><strong>${Store.formatPrice(order.amount)}</strong><small class="admin-subline">Nội dung: ${escapeHtml(order.transfer_reference)}</small><small class="admin-subline">Renter báo đã chuyển · ${escapeHtml(formatDate(order.payment_submitted_at))}</small></td>
          <td class="admin-row-actions">
            <button class="btn-primary" type="button" data-order-decision="approved" data-order-id="${escapeHtml(order.id)}">Đã nhận tiền · duyệt</button>
            <button class="btn-outline" type="button" data-order-decision="rejected" data-order-id="${escapeHtml(order.id)}">Từ chối</button>
          </td>
        </tr>`).join("")
      : '<tr><td colspan="4" class="table-empty">Không có đơn chờ đối soát.</td></tr>';
  }

  function renderRentals(rentals) {
    const rows = document.getElementById("staffRentalRows");
    rows.innerHTML = rentals.length
      ? rentals.map((rental) => {
        const remaining = rental.ends_at - Date.now();
        const threshold = rental.mode === "month" ? 86400000 : 600000;
        const expiring = remaining <= threshold;
        return `<tr>
          <td><strong>${escapeHtml(rental.renter_name)}</strong><small class="admin-subline">${escapeHtml(rental.renter_email)}</small></td>
          <td>${escapeHtml(rental.config_title)}<small class="admin-subline">${escapeHtml(rental.node_name)}</small></td>
          <td>${escapeHtml(formatRemaining(rental.ends_at))}<small class="admin-subline">${escapeHtml(formatDate(rental.ends_at))}</small></td>
          <td><span class="rental-session-status ${expiring ? "is-expiring" : "is-running"}">${expiring ? "Sắp hết giờ" : "Đang thuê"}</span></td>
        </tr>`;
      }).join("")
      : '<tr><td colspan="4" class="table-empty">Không có phiên thuê đang hiệu lực.</td></tr>';
  }

  async function refresh() {
    const [tickets, orders, rentals] = await Promise.all([
      Auth.request("/api/staff/tickets"),
      Auth.request("/api/staff/orders"),
      Auth.request("/api/staff/rentals"),
    ]);
    renderTickets(tickets.tickets);
    renderOrders(orders.orders);
    renderRentals(rentals.rentals);
  }

  function bindEvents() {
    document.getElementById("refreshStaff").addEventListener("click", () => {
      refresh().catch((error) => {
        UI.toast(error.message || "Không thể làm mới dữ liệu Staff.");
        console.error("Staff refresh failed:", error);
      });
    });

    document.getElementById("staffTicketRows").addEventListener("click", async (event) => {
      const button = event.target.closest("[data-ticket-action]");
      if (!button) return;
      button.disabled = true;
      try {
        await Auth.request(`/api/staff/tickets/${encodeURIComponent(button.dataset.ticketId)}/decision`, {
          method: "POST",
          body: JSON.stringify({ status: button.dataset.ticketAction }),
        });
        await refresh();
        UI.toast(button.dataset.ticketAction === "resolved" ? "Đã cập nhật ticket." : "Bạn đã nhận ticket.");
      } catch (error) {
        button.disabled = false;
        UI.toast(error.message || "Không thể cập nhật ticket.");
        console.error("Staff ticket update failed:", error);
      }
    });

    document.getElementById("staffOrderRows").addEventListener("click", async (event) => {
      const button = event.target.closest("[data-order-decision]");
      if (!button) return;
      const approved = button.dataset.orderDecision === "approved";
      if (approved && !window.confirm("Chỉ xác nhận sau khi đã kiểm tra tiền vào tài khoản ngân hàng. Tiếp tục?")) return;
      button.disabled = true;
      try {
        await Auth.request(`/api/staff/orders/${encodeURIComponent(button.dataset.orderId)}/decision`, {
          method: "POST",
          body: JSON.stringify({ status: button.dataset.orderDecision }),
        });
        await refresh();
        UI.toast(approved ? "Đã xác nhận chuyển khoản và cấp thời gian thuê." : "Đã từ chối đơn chuyển khoản.");
      } catch (error) {
        button.disabled = false;
        UI.toast(error.message || "Không thể cập nhật đơn thanh toán.");
        console.error("Staff payment review failed:", error);
      }
    });
  }

  function init() {
    UI.mount("staff");
    if (!user || !Auth.isStaff()) {
      root.innerHTML = user
        ? `<div class="empty"><div class="big">🔒</div><p>Khu vực Staff chỉ dành cho nhân viên được Admin cấp tài khoản.</p><p><a class="text-link" href="${Auth.isAdmin() ? "admin.html" : "dashboard.html"}">← Quay lại</a></p></div>`
        : `<div class="empty"><div class="big">🔐</div><p>Đăng nhập tài khoản Staff để tiếp tục.</p><p><a class="text-link" href="auth.html?mode=login">Đăng nhập</a></p></div>`;
      return;
    }
    bindEvents();
    refresh().catch((error) => {
      console.error("Could not load Staff workflows:", error);
      UI.toast(error.message || "Không thể tải dữ liệu Staff.");
    });
    window.setInterval(() => {
      refresh().catch((error) => console.error("Could not refresh Staff workflows:", error));
    }, 20000);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
