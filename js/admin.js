// admin.js — Server-backed account/payment workflows plus local operator prototypes.

(function () {
  const root = document.getElementById("adminRoot");
  const user = Auth.currentUser();
  if (!user || !Auth.isAdmin()) {
    document.addEventListener("DOMContentLoaded", () => {
      UI.mount("admin");
      root.innerHTML = user
        ? `<div class="empty"><div class="big">🔒</div><p>Console Admin chỉ dành cho tài khoản quản trị được chỉ định.</p><p><a class="text-link" href="dashboard.html">← Về dashboard người thuê</a></p></div>`
        : `<div class="empty"><div class="big">🔐</div><p>Đăng nhập bằng tài khoản Admin đã cấu hình trên máy chủ.</p><p><a class="text-link" href="auth.html?mode=login">Đăng nhập</a> · <a class="text-link" href="auth.html?mode=register">Đăng ký</a></p></div>`;
    });
    return;
  }

  const KEYS = {
    admin: "playcloud_admin_demo_v1",
    accounts: "cdc_demo_accounts",
    renterPrefix: "playcloud_renter_",
  };
  const STATUSES = ["Available", "In Use", "Maintenance"];
  const DEFAULT_BALANCE = 3000000;

  function escapeHtml(value) {
    return String(value || "").replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    }[character]));
  }

  function makeId() {
    return `node-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  }

  function readJson(key, fallback) {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    try {
      return JSON.parse(raw);
    } catch {
      throw new Error(`Dữ liệu demo không hợp lệ (${key}).`);
    }
  }

  function initialState() {
    const games = [...new Set(Store.getProducts().flatMap((product) => product.games || []))].sort();
    const nodes = Store.getProducts().map((product, index) => ({
      id: `seed-${product.id}`,
      productId: product.id,
      name: product.title,
      region: (product.location || "Singapore").split("·")[0].trim(),
      cpu: product.cpu || "Chưa cập nhật",
      gpu: product.gpu || "Chưa cập nhật",
      ram: product.ram || "Chưa cập nhật",
      storage: product.storage || "Chưa cập nhật",
      games: product.games || [],
      status: index === 1 ? "In Use" : "Available",
      cpuLoad: [38, 76, 96, 54, 27, 44][index % 6],
      gpuLoad: [42, 88, 7, 96, 23, 51][index % 6],
      egressMbps: [12, 85, 20, 840, 18, 30][index % 6],
      ingressMbps: [8, 50, 4, 24, 9, 12][index % 6],
      processIndicator: index === 4 ? "Unknown executable behavior" : "",
    }));
    return { nodes, games, alerts: [], refundIds: [] };
  }

  function loadState() {
    const saved = readJson(KEYS.admin, null);
    if (!saved) return initialState();
    if (!saved || !Array.isArray(saved.nodes) || !Array.isArray(saved.games) || !Array.isArray(saved.alerts)) {
      throw new Error("Dữ liệu console Admin demo không hợp lệ.");
    }
    return {
      ...initialState(),
      ...saved,
      refundIds: saved.refundIds || [],
    };
  }

  let state;
  let confirmedRevenueDays = null;
  let confirmedRevenueOrders = [];
  let remotePairings = [];
  const seenRemotePairings = new Set();
  let remotePairingsInitialized = false;
  let remotePairingsRefreshing = false;

  function bangkokDate(timestamp) {
    const parts = new Intl.DateTimeFormat("en", {
      timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit",
    }).formatToParts(new Date(Number(timestamp)));
    const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    return `${values.year}-${values.month}-${values.day}`;
  }
  try {
    state = loadState();
  } catch (error) {
    UI.mount("admin");
    root.innerHTML = `<div class="empty"><div class="big">⚠</div><p>${escapeHtml(error.message)}</p></div>`;
    console.error("Could not initialize Admin demo console:", error);
    return;
  }

  function saveState() {
    localStorage.setItem(KEYS.admin, JSON.stringify(state));
  }

  function getAccounts() {
    const accounts = readJson(KEYS.accounts, []);
    if (!Array.isArray(accounts)) throw new Error("Danh sách tài khoản demo không hợp lệ.");
    const all = new Map();
    accounts.forEach((account) => {
      if (account && typeof account.email === "string" && typeof account.name === "string") {
        all.set(account.email.toLowerCase(), { email: account.email.toLowerCase(), name: account.name });
      }
    });
    all.set(user.email.toLowerCase(), { email: user.email.toLowerCase(), name: user.name });
    return [...all.values()];
  }

  function getRenterKey(email) {
    return `${KEYS.renterPrefix}${encodeURIComponent(email.toLowerCase())}`;
  }

  function renterRecord(email) {
    const record = readJson(getRenterKey(email), null);
    if (!record) {
      return {
        balance: DEFAULT_BALANCE,
        driveGb: 50,
        transactions: [],
        supportRequests: [],
        instance: null,
      };
    }
    if (
      typeof record.balance !== "number" ||
      !Number.isFinite(record.balance) ||
      !Array.isArray(record.transactions) ||
      !Array.isArray(record.supportRequests)
    ) {
      throw new Error(`Hồ sơ renter demo của ${email} không hợp lệ.`);
    }
    return { ...record, driveGb: Number(record.driveGb) || 50 };
  }

  function writeRenter(email, record) {
    localStorage.setItem(getRenterKey(email), JSON.stringify(record));
  }

  function totalActiveUsers(accounts) {
    return accounts.filter((account) => {
      const record = renterRecord(account.email);
      return record.instance?.status === "running" && record.instance.endsAt > Date.now();
    }).length;
  }

  function formatRemaining(endsAt) {
    const remainingMs = endsAt - Date.now();
    if (remainingMs <= 0) return "Đã hết giờ";
    const hours = Math.floor(remainingMs / 3600000);
    const minutes = Math.floor((remainingMs % 3600000) / 60000);
    const seconds = Math.floor((remainingMs % 60000) / 1000);
    if (hours >= 24) {
      const days = Math.floor(hours / 24);
      return `Còn ${days} ngày ${hours % 24} giờ`;
    }
    return `Còn ${hours} giờ ${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
  }

  function formatDate(timestamp) {
    return new Date(Number(timestamp)).toLocaleString("vi-VN");
  }

  function rentalDurationLabel(mode, duration) {
    if (mode === "minute") return `${duration} phút · treo nhanh`;
    if (mode === "month") return `${duration} tháng`;
    return `${duration} giờ`;
  }

  function renderServerRentals(rentals) {
    const rows = document.getElementById("activeRentalRows");
    const activeRentals = rentals.filter((rental) => rental.ends_at > Date.now());
    if (!activeRentals.length) {
      rows.innerHTML = '<tr><td colspan="4" class="table-empty">Hiện chưa có phiên thuê nào đang chạy.</td></tr>';
      return;
    }
    rows.innerHTML = activeRentals.map((rental) => {
      const expiringThreshold = rental.mode === "month" ? 24 * 60 * 60 * 1000 : 10 * 60 * 1000;
      const expiring = rental.ends_at - Date.now() <= expiringThreshold;
      return `<tr>
        <td><strong>${escapeHtml(rental.renter_name)}</strong><small class="admin-subline">${escapeHtml(rental.renter_email)}</small></td>
        <td>${escapeHtml(rental.config_title)}<small class="admin-subline">${escapeHtml(rental.node_name)} · ${rental.mode === "minute" ? "Treo nhanh" : rental.mode === "month" ? "Gói tháng" : "Theo giờ"}</small></td>
        <td><strong>${escapeHtml(formatRemaining(rental.ends_at))}</strong><small class="admin-subline">${escapeHtml(formatDate(rental.ends_at))}</small></td>
        <td><span class="rental-session-status ${expiring ? "is-expiring" : "is-running"}">${expiring ? "Sắp hết giờ · cần gia hạn" : "Đang thuê"}</span></td>
      </tr>`;
    }).join("");
  }

  function renderStaff(staff) {
    const rows = document.getElementById("staffManagementRows");
    rows.innerHTML = staff.length
      ? staff.map((member) => `<tr>
          <td><strong>${escapeHtml(member.name)}</strong><small class="admin-subline">${escapeHtml(member.email)}</small></td>
          <td>${member.assigned_tickets} đã nhận · ${member.resolved_tickets} đã xử lý</td>
          <td>${member.last_activity ? escapeHtml(formatDate(member.last_activity)) : "Chưa có hoạt động"}</td>
          <td class="admin-row-actions">
            <span>${member.status === "approved" ? "Đang hoạt động" : "Đã vô hiệu hóa"}</span>
            <button class="btn-outline" type="button" data-staff-activity="${escapeHtml(member.id)}">Lịch sử</button>
            <button class="btn-outline" type="button" data-staff-status="${member.status === "approved" ? "banned" : "approved"}" data-staff-id="${escapeHtml(member.id)}">${member.status === "approved" ? "Vô hiệu hóa" : "Khôi phục"}</button>
          </td>
        </tr>`).join("")
      : '<tr><td colspan="4" class="table-empty">Chưa có tài khoản Staff.</td></tr>';
  }

  function renderManagedAccounts(users) {
    const rows = document.getElementById("managedAccountRows");
    rows.innerHTML = users.length
      ? users.map((account) => `<tr>
          <td><strong>${escapeHtml(account.name)}</strong><small class="admin-subline">${escapeHtml(account.email)}</small></td>
          <td>${escapeHtml(formatDate(account.created_at))}</td>
          <td>${account.status === "approved" ? "Đang hoạt động" : account.status === "banned" ? "Đã khóa" : account.status === "pending" ? "Chờ duyệt" : "Đã từ chối"}${account.reviewed_by_name ? `<small class="admin-subline">Duyệt bởi ${escapeHtml(account.reviewed_by_name)} · ${escapeHtml(formatDate(account.reviewed_at))}</small>` : ""}</td>
          <td>${account.status === "approved" ? `<button class="link-danger" type="button" data-ban-user="${escapeHtml(account.id)}">Khóa vĩnh viễn</button>` : "—"}</td>
        </tr>`).join("")
      : '<tr><td colspan="4" class="table-empty">Chưa có tài khoản renter.</td></tr>';
  }

  function renderSupportTickets(tickets) {
    const categories = { lag: "Lag / độ trễ", disconnect: "Mất kết nối", game: "Lỗi game", payment: "Giao dịch", other: "Khác", suggestion: "Khảo sát cấu hình" };
    const container = document.getElementById("ticketRows");
    container.innerHTML = tickets.length
      ? tickets.map((ticket) => {
        const resolved = ticket.status === "resolved";
        const status = ticket.status === "open" ? "Chờ Staff nhận" : resolved ? "Đã xử lý" : "Đang xử lý";
        return `<article class="ticket-card">
          <div class="ticket-card-head"><strong>${escapeHtml(categories[ticket.category] || "Hỗ trợ")} · ${escapeHtml(ticket.renter_name)}</strong><span class="ticket-status ${resolved ? "ticket-closed" : ""}">${status}</span></div>
          <small>${escapeHtml(ticket.renter_email)} · ${escapeHtml(formatDate(ticket.created_at))}${ticket.assigned_name ? ` · Nhân viên: ${escapeHtml(ticket.assigned_name)}` : ""}</small>
          <p>${escapeHtml(ticket.details)}</p>
          <div class="ticket-actions">
            ${ticket.status === "open" ? `<button class="btn-outline" type="button" data-ticket-status="in_progress" data-ticket-id="${escapeHtml(ticket.id)}">Nhận xử lý</button>` : ""}
            ${!resolved ? `<button class="btn-primary" type="button" data-ticket-status="resolved" data-ticket-id="${escapeHtml(ticket.id)}">Đánh dấu đã xử lý</button>` : ""}
          </div>
        </article>`;
      }).join("")
      : '<div class="instance-empty">Chưa có ticket thật từ người thuê.</div>';
  }

  function renderPendingOrders(orders) {
    const rows = document.getElementById("paymentOrderRows");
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
      : '<tr><td colspan="4" class="table-empty">Không có đơn chuyển khoản đang chờ xác nhận.</td></tr>';
  }

  function renderOrderHistory(orders) {
    const rows = document.getElementById("orderHistoryRows");
    rows.innerHTML = orders.length
      ? orders.map((order) => {
        const status = order.status === "approved"
          ? order.starts_at > Date.now()
            ? `Đã xác nhận · bắt đầu ${formatDate(order.starts_at)}`
            : order.ends_at <= Date.now()
              ? `Đã hết hạn · ${formatDate(order.ends_at)}`
              : `Đang hiệu lực đến ${formatDate(order.ends_at)}`
          : order.status === "pending"
            ? order.payment_submitted_at ? "Renter đã báo thanh toán · chờ đối soát" : "Chưa báo hoàn thành thanh toán"
            : order.status === "stopped"
              ? "Đã dừng"
            : order.status === "cancelled"
              ? "Người thuê đã hủy"
              : "Bị từ chối";
        return `<tr>
          <td><strong>${escapeHtml(order.renter_name)}</strong><small class="admin-subline">${escapeHtml(order.renter_email)}</small></td>
          <td>${escapeHtml(order.config_title)}<small class="admin-subline">${escapeHtml(order.node_name)} · ${rentalDurationLabel(order.mode, order.duration)}</small></td>
          <td><strong>${Store.formatPrice(order.amount)}</strong><small class="admin-subline">${escapeHtml(order.transfer_reference)}</small></td>
          <td>${order.payment_submitted_at ? escapeHtml(formatDate(order.payment_submitted_at)) : "Chưa báo chuyển"}<small class="admin-subline">Tạo đơn · ${escapeHtml(formatDate(order.created_at))}</small></td>
          <td><strong>${escapeHtml(status)}</strong>${order.reviewed_by_name ? `<small class="admin-subline">Đối soát bởi ${escapeHtml(order.reviewed_by_name)}</small>` : ""}${order.reviewed_at ? `<small class="admin-subline">${escapeHtml(formatDate(order.reviewed_at))}</small>` : ""}${order.rejection_note ? `<small class="admin-subline">${escapeHtml(order.rejection_note)}</small>` : ""}</td>
        </tr>`;
      }).join("")
      : '<tr><td colspan="5" class="table-empty">Chưa có giao dịch thanh toán nào.</td></tr>';
  }

  function renderManagedConfigs(configs) {
    const rows = document.getElementById("configManagementRows");
    if (!rows) return;
    if (!configs || !configs.length) {
      rows.innerHTML = '<tr><td colspan="5" class="table-empty">Chưa có cấu hình máy nào trong cơ sở dữ liệu.</td></tr>';
      return;
    }
    rows.innerHTML = configs.map((c) => {
      const isReady = c.status === "ready";
      const isMaint = c.status === "maintenance";
      const statusBadge = isReady
        ? '<span class="node-status status-available">Sẵn sàng</span>'
        : isMaint
          ? '<span class="node-status status-maintenance">Đang bảo trì</span>'
          : '<span class="node-status" style="background:#e0e7ff;color:#4338ca">Sắp mở</span>';
      return `
        <tr>
          <td>
            <strong>${escapeHtml(c.title)}</strong>
            ${c.badge ? `<br><small class="card-badge-pill" style="position:static;display:inline-block;margin-top:4px;">${escapeHtml(c.badge)}</small>` : ""}
            <small class="admin-subline">${escapeHtml(c.category)} · ID: ${escapeHtml(c.id)}</small>
          </td>
          <td>
            <strong>GPU:</strong> ${escapeHtml(c.gpu)}<br>
            <strong>CPU:</strong> ${escapeHtml(c.cpu)}<br>
            <small class="admin-subline">RAM ${escapeHtml(c.ram)} · SSD ${escapeHtml(c.storage)}</small>
          </td>
          <td>
            <strong style="color:var(--danger)">${Store.formatPrice(c.hourlyPrice)}</strong> / giờ<br>
            <small class="admin-subline">${Store.formatPrice(c.dailyPrice)} / ngày</small>
          </td>
          <td>${statusBadge}</td>
          <td class="admin-row-actions">
            <button class="btn-outline" type="button" data-edit-price="${escapeHtml(c.id)}" data-current-price="${c.hourlyPrice}">Sửa giá</button>
            <button class="btn-outline" type="button" data-toggle-status="${escapeHtml(c.id)}" data-next-status="${isReady ? "maintenance" : "ready"}">
              ${isReady ? "Bảo trì" : "Mở lại"}
            </button>
            <button class="link-danger" type="button" data-delete-config="${escapeHtml(c.id)}" aria-label="Xoá cấu hình">×</button>
          </td>
        </tr>
      `;
    }).join("");
  }

  async function refreshServerWorkflows() {
    const [ordersResult, historyResult, rentalsResult, staffResult, managedUsersResult, ticketsResult, configsResult] = await Promise.all([
      Auth.request("/api/admin/orders?status=pending"),
      Auth.request("/api/admin/orders?status=all"),
      Auth.request("/api/admin/rentals"),
      Auth.request("/api/admin/staff"),
      Auth.request("/api/admin/users?status=all"),
      Auth.request("/api/admin/tickets"),
      Auth.request("/api/admin/configs"),
    ]);
    renderPendingOrders(ordersResult.orders);
    renderOrderHistory(historyResult.orders);
    renderServerRentals(rentalsResult.rentals);
    renderStaff(staffResult.staff);
    renderManagedAccounts(managedUsersResult.users);
    renderSupportTickets(ticketsResult.tickets);
    renderManagedConfigs(configsResult.configs);
    confirmedRevenueOrders = historyResult.orders.filter((order) => ["approved", "stopped"].includes(order.status) && order.reviewed_at);
    try {
      const revenueResult = await Auth.request("/api/admin/revenue/daily");
      confirmedRevenueDays = revenueResult.days;
    } catch (_error) {
      const todayKey = bangkokDate(Date.now());
      const todayStart = new Date(`${todayKey}T00:00:00+07:00`).getTime();
      const totals = new Map();
      for (const order of confirmedRevenueOrders) {
        const date = bangkokDate(order.reviewed_at);
        totals.set(date, (totals.get(date) || 0) + Number(order.amount || 0));
      }
      confirmedRevenueDays = Array.from({ length: 7 }, (_item, index) => {
        const date = bangkokDate(todayStart - (6 - index) * 86400000);
        return { date, revenueVnd: String(totals.get(date) || 0) };
      });
    }
    renderConfirmedRevenueChart();
  }

  function renderRemotePairings(sessions) {
    const list = document.getElementById("remoteAdminSessions");
    if (!list) return;
    remotePairings = sessions;
    if (!sessions.length) {
      list.innerHTML = '<div class="remote-admin-empty">Chưa có mã kết nối nào đang hoạt động.</div>';
      return;
    }
    list.innerHTML = sessions.map((session) => {
      const serverUrl = session.serverUrl || location.origin;
      const command = `powershell.exe -ExecutionPolicy Bypass -File ".\\remote-host\\Start-RemoteHost.ps1" -ServerUrl "${serverUrl}" -PairCode ${session.code}`;
      const stateLabel = session.state === "connected"
        ? `Đã ghép nối${session.hostName ? ` · ${escapeHtml(session.hostName)}` : ""}`
        : "Đang chờ PC ghép nối";
      return `<article class="remote-admin-card">
        <div class="remote-admin-card-main">
          <strong>${escapeHtml(session.userName || "Người thuê")}</strong>
          <small>${escapeHtml(session.userEmail || "")}</small>
          <span class="remote-admin-code">${escapeHtml(session.code)}</span>
          <span class="remote-admin-card-meta">${stateLabel} · Tạo lúc ${escapeHtml(formatDate(session.createdAt))} · Hết hạn ${escapeHtml(formatDate(session.expiresAt))}</span>
          <code class="remote-admin-command">${escapeHtml(command)}</code>
        </div>
        <button class="btn-primary" type="button" data-copy-remote-command="${escapeHtml(session.id)}">Sao chép lệnh</button>
      </article>`;
    }).join("");
  }

  async function refreshRemotePairings() {
    if (remotePairingsRefreshing) return;
    remotePairingsRefreshing = true;
    try {
      const result = await Auth.request(`/api/admin/remote-sessions?now=${Date.now()}`, { cache: "no-store" });
      const sessions = Array.isArray(result.sessions) ? result.sessions : [];
      if (remotePairingsInitialized) {
        for (const session of sessions) {
          if (!seenRemotePairings.has(session.id)) {
            UI.toast(`${session.userName || "Người thuê"} vừa tạo mã kết nối ${session.code}.`);
          }
        }
      }
      sessions.forEach((session) => seenRemotePairings.add(session.id));
      remotePairingsInitialized = true;
      renderRemotePairings(sessions);
      const updated = document.getElementById("remoteSessionsUpdated");
      if (updated) updated.textContent = `Cập nhật ${new Date().toLocaleTimeString("vi-VN")}`;
    } catch (error) {
      const updated = document.getElementById("remoteSessionsUpdated");
      if (updated) updated.textContent = `Lỗi đồng bộ: ${error.message || "Không rõ nguyên nhân"}`;
      throw error;
    } finally {
      remotePairingsRefreshing = false;
    }
  }

  function bindRemotePairingActions() {
    const list = document.getElementById("remoteAdminSessions");
    if (!list) return;
    list.addEventListener("click", async (event) => {
      const button = event.target.closest("[data-copy-remote-command]");
      if (!button) return;
      const session = remotePairings.find((item) => item.id === button.dataset.copyRemoteCommand);
      if (!session) return;
      const serverUrl = session.serverUrl || location.origin;
      const command = `powershell.exe -ExecutionPolicy Bypass -File ".\\remote-host\\Start-RemoteHost.ps1" -ServerUrl "${serverUrl}" -PairCode ${session.code}`;
      try {
        await navigator.clipboard.writeText(command);
        UI.toast("Đã sao chép lệnh PowerShell. Chạy trong thư mục gốc dự án trên PC đích.");
      } catch (_error) {
        UI.toast("Không thể sao chép tự động. Hãy chọn và sao chép toàn bộ lệnh đang hiển thị.");
      }
    });
    document.getElementById("refreshRemoteSessions")?.addEventListener("click", () => {
      refreshRemotePairings().catch((error) => {
        console.error("Could not refresh remote connection codes:", error);
        list.innerHTML = `<div class="remote-admin-empty">Không tải được mã kết nối: ${escapeHtml(error.message || "lỗi máy chủ")}</div>`;
      });
    });
  }

  function updateMetrics(accounts) {
    const inUse = state.nodes.filter((node) => node.status === "In Use").length;
    const utilization = state.nodes.length ? Math.round((inUse / state.nodes.length) * 100) : 0;
    const records = accounts.map((account) => renterRecord(account.email));
    const revenue = records
      .flatMap((record) => record.transactions)
      .filter((transaction) => transaction && typeof transaction.amount === "number" && transaction.amount < 0 && !String(transaction.type).toLowerCase().includes("refund"))
      .reduce((sum, transaction) => sum + Math.abs(transaction.amount), 0);
    const flagged = state.alerts.filter((alert) => alert.status === "Flagged").length;
    document.getElementById("adminMetrics").innerHTML = `
      <article><span>Nodes</span><strong>${state.nodes.length}</strong><small>${inUse} in use</small></article>
      <article><span>Utilization</span><strong>${utilization}%</strong><small>Based on demo inventory</small></article>
      <article><span>Renter sessions</span><strong>${totalActiveUsers(accounts)}</strong><small>Active local demo sessions</small></article>
      <article><span>Demo revenue</span><strong>${Store.formatPrice(revenue)}</strong><small>Gross simulated charges</small></article>
      <article><span>Open anomaly flags</span><strong>${flagged}</strong><small>Requires operator review</small></article>`;
    return { inUse, utilization };
  }

  function renderNodes() {
    const rows = document.getElementById("nodeRows");
    if (!state.nodes.length) {
      rows.innerHTML = '<tr><td colspan="4" class="table-empty">Chưa có node demo. Thêm một node để bắt đầu.</td></tr>';
      return;
    }
    rows.innerHTML = state.nodes.map((node) => `
      <tr>
        <td><strong>${escapeHtml(node.name)}</strong><small class="admin-subline">${escapeHtml(node.region)}</small></td>
        <td>CPU: ${escapeHtml(node.cpu)}<br />GPU: ${escapeHtml(node.gpu)}<br />RAM ${escapeHtml(node.ram)} · ${escapeHtml(node.storage)}</td>
        <td><span class="node-status status-${node.status.toLowerCase().replace(" ", "-")}">${escapeHtml(node.status)}</span></td>
        <td class="admin-row-actions">
          <button class="btn-outline" type="button" data-edit-node="${escapeHtml(node.id)}">Sửa</button>
          <select aria-label="Trạng thái ${escapeHtml(node.name)}" data-node-status="${escapeHtml(node.id)}">${STATUSES.map((status) => `<option ${node.status === status ? "selected" : ""}>${status}</option>`).join("")}</select>
          <button class="link-danger" type="button" data-delete-node="${escapeHtml(node.id)}" aria-label="Xoá ${escapeHtml(node.name)}">×</button>
        </td>
      </tr>`).join("");
  }

  function renderGames() {
    const list = document.getElementById("adminGameList");
    list.innerHTML = state.games.length
      ? state.games.map((game) => `<li><span>🎮 ${escapeHtml(game)}</span><button type="button" data-remove-game="${escapeHtml(game)}" aria-label="Xoá ${escapeHtml(game)}">×</button></li>`).join("")
      : '<li class="table-empty">Catalog game demo đang trống.</li>';
  }

  function telemetryFor(node) {
    return {
      cpu: Math.min(100, Math.max(0, Number(node.cpuLoad) || 0)),
      gpu: Math.min(100, Math.max(0, Number(node.gpuLoad) || 0)),
      egress: Math.max(0, Number(node.egressMbps) || 0),
      ingress: Math.max(0, Number(node.ingressMbps) || 0),
      processIndicator: String(node.processIndicator || ""),
    };
  }

  function renderTelemetry() {
    const container = document.getElementById("telemetryGrid");
    if (!state.nodes.length) {
      container.innerHTML = '<div class="instance-empty">Chưa có node để hiển thị telemetry demo.</div>';
      return;
    }
    container.innerHTML = state.nodes.map((node) => {
      const metrics = telemetryFor(node);
      return `<article class="telemetry-card">
        <div><strong>${escapeHtml(node.name)}</strong><span>${escapeHtml(node.region)} · ${escapeHtml(node.status)}</span></div>
        <label>CPU <span>${metrics.cpu}%</span><meter min="0" max="100" value="${metrics.cpu}"></meter></label>
        <label>GPU <span>${metrics.gpu}%</span><meter min="0" max="100" value="${metrics.gpu}"></meter></label>
        <small>Egress ${metrics.egress} Mbps · Ingress ${metrics.ingress} Mbps</small>
      </article>`;
    }).join("");
  }

  function scanAnomalies() {
    const found = [];
    state.nodes.forEach((node) => {
      const metric = telemetryFor(node);
      const signals = [];
      if (metric.cpu >= 90 && metric.gpu < 20) signals.push("CPU cao, GPU thấp — nghi vấn workload đào coin");
      if (metric.egress >= 500 && metric.ingress < 100) signals.push("Egress tăng đột biến — cần kiểm tra nguy cơ traffic abuse/DDoS");
      if (metric.cpu >= 95 || metric.gpu >= 98) signals.push("Tải tài nguyên chạm ngưỡng critical");
      if (metric.processIndicator) signals.push(`Process indicator demo: ${metric.processIndicator}`);
      if (!signals.length) return;
      const signature = `${node.id}|${signals.join("|")}`;
      if (state.alerts.some((alert) => alert.signature === signature && alert.status !== "Resolved")) return;
      const autoIsolate = signals.some((signal) => signal.includes("nghi vấn") || signal.includes("traffic abuse") || signal.includes("Process indicator"));
      if (autoIsolate) {
        node.status = "Maintenance";
        stopDemoSessions(node);
      }
      const alert = {
        id: makeId(),
        signature,
        nodeId: node.id,
        nodeName: node.name,
        signals,
        status: autoIsolate ? "Auto-isolated · demo" : "Flagged",
        createdAt: Date.now(),
      };
      state.alerts.unshift(alert);
      found.push(alert);
    });
    saveState();
    return found;
  }

  function stopDemoSessions(node) {
    getAccounts().forEach((account) => {
      const record = renterRecord(account.email);
      const instance = record.instance;
      if (
        !instance ||
        instance.status !== "running" ||
        instance.configId !== node.productId ||
        instance.endsAt <= Date.now()
      ) return;

      instance.status = "stopped";
      instance.stoppedAt = Date.now();
      instance.stopReason = "Anomaly isolation (demo)";
      record.transactions.unshift({
        id: makeId(),
        type: "Ngắt phiên tự động demo",
        detail: "Phiên được cô lập để operator rà soát cảnh báo mô phỏng.",
        amount: 0,
        createdAt: Date.now(),
      });
      writeRenter(account.email, record);
    });
  }

  function renderAlerts() {
    const container = document.getElementById("anomalyAlerts");
    if (!state.alerts.length) {
      container.innerHTML = '<div class="instance-empty">Chưa chạy quét. Telemetry mẫu được phân tích cục bộ, không phải dữ liệu thật.</div>';
      return;
    }
    container.innerHTML = state.alerts.slice(0, 8).map((alert) => `
      <article class="alert-card ${alert.status.startsWith("Auto") ? "alert-isolated" : ""}">
        <div><strong>${escapeHtml(alert.nodeName)}</strong><span>${escapeHtml(alert.status)} · ${escapeHtml(new Date(alert.createdAt).toLocaleString("vi-VN"))}</span></div>
        <ul>${alert.signals.map((signal) => `<li>${escapeHtml(signal)}</li>`).join("")}</ul>
        <button class="btn-outline" type="button" data-resolve-alert="${escapeHtml(alert.id)}" ${alert.status === "Resolved" ? "disabled" : ""}>${alert.status === "Resolved" ? "Đã xử lý" : "Xác nhận xử lý"}</button>
      </article>`).join("");
  }

  function renderAnalytics(accounts) {
    const transactions = accounts.flatMap((account) => renterRecord(account.email).transactions);
    const today = new Date();
    const days = Array.from({ length: 7 }, (_item, index) => {
      const day = new Date(today);
      day.setHours(0, 0, 0, 0);
      day.setDate(day.getDate() - (6 - index));
      const next = new Date(day);
      next.setDate(next.getDate() + 1);
      const revenue = transactions
        .filter((transaction) => transaction.createdAt >= day.getTime() && transaction.createdAt < next.getTime() && transaction.amount < 0 && !String(transaction.type).toLowerCase().includes("refund"))
        .reduce((sum, transaction) => sum + Math.abs(transaction.amount), 0);
      return { day, revenue };
    });
    const maxRevenue = Math.max(1, ...days.map((item) => item.revenue));
    document.getElementById("revenueChart").innerHTML = days.map((item) => `
      <div class="revenue-bar-item" title="${Store.formatPrice(item.revenue)}">
        <strong>${item.revenue ? `${Math.round(item.revenue / 1000)}k` : "—"}</strong>
        <span style="height:${Math.max(4, (item.revenue / maxRevenue) * 120)}px"></span>
        <small>${item.day.toLocaleDateString("vi-VN", { weekday: "short" })}</small>
      </div>`).join("");

    const inUse = state.nodes.filter((node) => node.status === "In Use").length;
    const utilization = state.nodes.length ? Math.round((inUse / state.nodes.length) * 100) : 0;
    const active = totalActiveUsers(accounts);
    document.getElementById("utilizationChart").innerHTML = `
      <div class="utilization-ring" style="--utilization:${utilization}%"><strong>${utilization}%</strong><small>Máy In Use</small></div>
      <div class="utilization-legend"><span><i class="legend-used"></i>${inUse} In Use / ${state.nodes.length} tổng máy</span><span><i class="legend-available"></i>${state.nodes.length - inUse} Available / Maintenance</span><span>${active} phiên thuê đang hoạt động trong dữ liệu demo</span></div>`;
  }

  function renderConfirmedRevenueChart() {
    const chart = document.getElementById("revenueChart");
    if (!chart || !confirmedRevenueDays) return;
    const days = confirmedRevenueDays.map((item) => ({
      date: item.date,
      revenue: Number(item.revenueVnd) || 0,
      label: new Date(`${item.date}T00:00:00+07:00`),
    }));
    const maxRevenue = Math.max(1, ...days.map((item) => item.revenue));
    chart.innerHTML = days.map((item) => `
      <button class="revenue-bar-item" type="button" data-revenue-date="${item.date}" title="Xem doanh thu ${item.date}: ${Store.formatPrice(item.revenue)}">
        <strong>${item.revenue >= 1000 ? `${(item.revenue / 1000).toFixed(item.revenue >= 10000 ? 0 : 1)}k` : item.revenue.toLocaleString("vi-VN")}</strong>
        <span style="height:${item.revenue ? Math.max(5, (item.revenue / maxRevenue) * 112) : 0}px"></span>
        <small>${item.label.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", timeZone: "Asia/Bangkok" })}</small>
      </button>`).join("");
    chart.querySelectorAll("[data-revenue-date]").forEach((button) => {
      button.addEventListener("click", () => showRevenueDay(button.dataset.revenueDate));
    });
  }

  async function showRevenueDay(date) {
    const panel = document.getElementById("revenueDayDetails");
    panel.innerHTML = '<p class="panel-note">Đang tải lịch sử doanh thu...</p>';
    try {
      const result = await Auth.request(`/api/admin/revenue/day?date=${encodeURIComponent(date)}`);
      const orders = result.orders || [];
      const total = orders.reduce((sum, order) => sum + Number(order.amount || 0), 0);
      const label = new Date(`${date}T00:00:00+07:00`).toLocaleDateString("vi-VN", {
        weekday: "long", day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Bangkok",
      });
      panel.innerHTML = `
        <h3>${escapeHtml(label)} · ${Store.formatPrice(total)} · ${orders.length} đơn</h3>
        ${orders.length ? `<div class="table-scroll"><table class="history-table"><thead><tr><th>Thời điểm</th><th>Khách hàng</th><th>Gói thuê</th><th>Số tiền</th><th>Mã chuyển khoản</th></tr></thead><tbody>${orders.map((order) => `
          <tr><td>${escapeHtml(formatDate(order.reviewed_at))}</td><td>${escapeHtml(order.renter_name)}</td>
          <td>${escapeHtml(order.config_title)}<small class="admin-subline">${escapeHtml(order.node_name)} · ${escapeHtml(rentalDurationLabel(order.mode, order.duration))}</small></td>
          <td><strong>${Store.formatPrice(order.amount)}</strong></td><td>${escapeHtml(order.transfer_reference)}</td></tr>`).join("")}
        </tbody></table></div>` : '<p class="panel-note">Ngày này chưa có đơn được xác nhận.</p>'}`;
    } catch (_error) {
      const orders = confirmedRevenueOrders.filter((order) => bangkokDate(order.reviewed_at) === date);
      const total = orders.reduce((sum, order) => sum + Number(order.amount || 0), 0);
      panel.innerHTML = orders.length
        ? `<h3>${escapeHtml(date)} · ${Store.formatPrice(total)} · ${orders.length} đơn</h3><p class="panel-note">${orders.map((order) => `${escapeHtml(order.renter_name)} · ${escapeHtml(order.config_title)} · ${Store.formatPrice(order.amount)}`).join("<br>")}</p>`
        : `<h3>${escapeHtml(date)} · 0 đ · 0 đơn</h3><p class="panel-note">Ngày này chưa có đơn được xác nhận.</p>`;
    }
  }

  function renderAll() {
    const accounts = getAccounts();
    updateMetrics(accounts);
    renderNodes();
    renderGames();
    renderTelemetry();
    renderAlerts();
    renderAnalytics(accounts);
    renderConfirmedRevenueChart();
  }

  function openNodeEditor(node) {
    const modal = document.getElementById("nodeEditorModal");
    const form = document.getElementById("nodeEditorForm");
    form.reset();
    form.elements.id.value = node?.id || "";
    document.getElementById("nodeEditorTitle").textContent = node ? "Sửa node demo" : "Thêm node demo";
    form.elements.name.value = node?.name || "";
    form.elements.region.value = node?.region || "";
    form.elements.status.value = node?.status || "Available";
    form.elements.cpu.value = node?.cpu || "";
    form.elements.gpu.value = node?.gpu || "";
    form.elements.ram.value = node?.ram || "";
    form.elements.storage.value = node?.storage || "";
    form.elements.games.value = (node?.games || []).join(", ");
    modal.hidden = false;
    form.elements.name.focus();
  }

  function addHistoryTransaction(record, type, detail, amount) {
    record.transactions.unshift({
      id: makeId(),
      type,
      detail,
      amount,
      createdAt: Date.now(),
    });
  }

  function bindEvents() {
    const modal = document.getElementById("nodeEditorModal");
    document.getElementById("addNodeButton").addEventListener("click", () => openNodeEditor(null));
    modal.querySelectorAll("[data-close-modal]").forEach((element) => element.addEventListener("click", () => {
      modal.hidden = true;
    }));
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") modal.hidden = true;
    });

    document.getElementById("nodeEditorForm").addEventListener("submit", (event) => {
      event.preventDefault();
      try {
        const form = event.currentTarget;
        const node = {
          id: form.elements.id.value || makeId(),
          name: form.elements.name.value.trim(),
          region: form.elements.region.value.trim(),
          status: form.elements.status.value,
          cpu: form.elements.cpu.value.trim(),
          gpu: form.elements.gpu.value.trim(),
          ram: form.elements.ram.value.trim(),
          storage: form.elements.storage.value.trim(),
          games: form.elements.games.value.split(",").map((game) => game.trim()).filter(Boolean),
          cpuLoad: 0,
          gpuLoad: 0,
          egressMbps: 0,
          ingressMbps: 0,
          processIndicator: "",
        };
        if (!node.name || !node.region || !node.cpu || !node.gpu || !node.ram || !node.storage) {
          throw new Error("Vui lòng nhập tên, khu vực và đầy đủ thông số CPU/GPU/RAM/SSD.");
        }
        if (!STATUSES.includes(node.status)) throw new Error("Trạng thái node không hợp lệ.");
        const index = state.nodes.findIndex((existing) => existing.id === node.id);
        if (index >= 0) {
          const previous = state.nodes[index];
          state.nodes[index] = { ...previous, ...node };
        } else {
          state.nodes.push(node);
        }
        saveState();
        modal.hidden = true;
        renderAll();
        UI.toast("Đã lưu node demo.");
      } catch (error) {
        UI.toast(error.message || "Không thể lưu node demo.");
        console.error("Admin node save failed:", error);
      }
    });

    document.getElementById("nodeRows").addEventListener("click", (event) => {
      const editButton = event.target.closest("[data-edit-node]");
      if (editButton) {
        const node = state.nodes.find((item) => item.id === editButton.dataset.editNode);
        if (node) openNodeEditor(node);
        return;
      }
      const deleteButton = event.target.closest("[data-delete-node]");
      if (deleteButton) {
        const node = state.nodes.find((item) => item.id === deleteButton.dataset.deleteNode);
        if (!node) return;
        if (!window.confirm(`Xoá node demo "${node.name}"?`)) return;
        state.nodes = state.nodes.filter((item) => item.id !== node.id);
        saveState();
        renderAll();
        UI.toast("Đã xoá node demo.");
      }
    });
    document.getElementById("nodeRows").addEventListener("change", (event) => {
      const select = event.target.closest("[data-node-status]");
      if (!select) return;
      const node = state.nodes.find((item) => item.id === select.dataset.nodeStatus);
      if (!node || !STATUSES.includes(select.value)) return;
      node.status = select.value;
      saveState();
      renderAll();
      UI.toast(`Trạng thái node: ${select.value} (demo).`);
    });

    document.getElementById("adminGameForm").addEventListener("submit", (event) => {
      event.preventDefault();
      const input = document.getElementById("adminGameInput");
      const game = input.value.trim();
      if (game.length < 2) {
        UI.toast("Tên game cần ít nhất 2 ký tự.");
        return;
      }
      if (state.games.some((item) => item.toLowerCase() === game.toLowerCase())) {
        UI.toast("Game này đã có trong catalog demo.");
        return;
      }
      state.games.push(game);
      state.games.sort((a, b) => a.localeCompare(b, "vi"));
      state.nodes.forEach((node) => {
        if (!node.games.some((installed) => installed.toLowerCase() === game.toLowerCase())) {
          node.games.push(game);
        }
      });
      saveState();
      renderGames();
      renderNodes();
      input.value = "";
      UI.toast("Đã thêm game demo.");
    });
    document.getElementById("adminGameList").addEventListener("click", (event) => {
      const button = event.target.closest("[data-remove-game]");
      if (!button) return;
      state.games = state.games.filter((game) => game !== button.dataset.removeGame);
      state.nodes.forEach((node) => {
        node.games = node.games.filter((game) => game !== button.dataset.removeGame);
      });
      saveState();
      renderGames();
      renderNodes();
      UI.toast("Đã xoá game khỏi catalog demo và inventory.");
    });

    document.getElementById("runAnomalyScan").addEventListener("click", () => {
      const found = scanAnomalies();
      renderAll();
      UI.toast(found.length ? `Quét demo: phát hiện ${found.length} cảnh báo mới.` : "Quét xong: không có cảnh báo mới.");
    });
    document.getElementById("anomalyAlerts").addEventListener("click", (event) => {
      const button = event.target.closest("[data-resolve-alert]");
      if (!button) return;
      const alert = state.alerts.find((item) => item.id === button.dataset.resolveAlert);
      if (!alert) return;
      alert.status = "Resolved";
      saveState();
      renderAll();
      UI.toast("Đã đánh dấu cảnh báo demo đã xử lý.");
    });

    document.getElementById("staffCreateForm").addEventListener("submit", async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const button = form.querySelector('button[type="submit"]');
      button.disabled = true;
      try {
        await Auth.request("/api/admin/staff", {
          method: "POST",
          body: JSON.stringify({
            name: form.elements.name.value.trim(),
            email: form.elements.email.value.trim(),
            password: form.elements.password.value,
          }),
        });
        form.reset();
        await refreshServerWorkflows();
        UI.toast("Đã tạo tài khoản Staff. Hãy gửi thông tin đăng nhập bảo mật trực tiếp cho nhân viên.");
      } catch (error) {
        UI.toast(error.message || "Không thể tạo tài khoản Staff.");
        console.error("Staff account creation failed:", error);
      } finally {
        button.disabled = false;
      }
    });

    document.getElementById("staffManagementRows").addEventListener("click", async (event) => {
      const activityButton = event.target.closest("[data-staff-activity]");
      if (activityButton) {
        activityButton.disabled = true;
        try {
          const result = await Auth.request(`/api/admin/staff/${encodeURIComponent(activityButton.dataset.staffActivity)}/activity`);
          const activity = document.getElementById("staffActivity");
          activity.innerHTML = result.activity.length
            ? result.activity.map((item) => `<article class="ticket-card">
                <div class="ticket-card-head"><strong>${escapeHtml(item.renter_name)} · ${escapeHtml(item.category)}</strong><span>${escapeHtml(item.action === "created" ? "Tạo ticket" : item.action === "in_progress" ? "Nhận xử lý" : "Đã xử lý")}</span></div>
                <small>${escapeHtml(item.renter_email)} · ${escapeHtml(formatDate(item.created_at))}</small>
                <p>${escapeHtml(item.details)}</p>${item.note ? `<small>${escapeHtml(item.note)}</small>` : ""}
              </article>`).join("")
            : '<div class="instance-empty">Nhân viên chưa có lịch sử thao tác ticket.</div>';
        } catch (error) {
          UI.toast(error.message || "Không thể tải lịch sử Staff.");
          console.error("Staff activity retrieval failed:", error);
        } finally {
          activityButton.disabled = false;
        }
        return;
      }

      const button = event.target.closest("[data-staff-status]");
      if (!button) return;
      if (!window.confirm(button.dataset.staffStatus === "banned"
        ? "Vô hiệu hóa tài khoản Staff và thu hồi mọi phiên đăng nhập?"
        : "Khôi phục quyền đăng nhập cho nhân viên này?")) return;
      button.disabled = true;
      try {
        await Auth.request(`/api/admin/staff/${encodeURIComponent(button.dataset.staffId)}/status`, {
          method: "POST",
          body: JSON.stringify({ status: button.dataset.staffStatus }),
        });
        await refreshServerWorkflows();
        UI.toast(button.dataset.staffStatus === "banned" ? "Đã vô hiệu hóa Staff." : "Đã khôi phục Staff.");
      } catch (error) {
        button.disabled = false;
        UI.toast(error.message || "Không thể cập nhật tài khoản Staff.");
        console.error("Staff status update failed:", error);
      }
    });

    document.getElementById("managedAccountRows").addEventListener("click", async (event) => {
      const button = event.target.closest("[data-ban-user]");
      if (!button || !window.confirm("Khóa vĩnh viễn tài khoản này và thu hồi các phiên đăng nhập?")) return;
      button.disabled = true;
      try {
        await Auth.request(`/api/admin/users/${encodeURIComponent(button.dataset.banUser)}/ban`, { method: "POST" });
        await refreshServerWorkflows();
        UI.toast("Đã khóa tài khoản renter.");
      } catch (error) {
        button.disabled = false;
        UI.toast(error.message || "Không thể khóa tài khoản.");
        console.error("Renter account ban failed:", error);
      }
    });

    document.getElementById("ticketRows").addEventListener("click", (event) => {
      const button = event.target.closest("[data-ticket-status]");
      if (!button) return;
      button.disabled = true;
      Auth.request(`/api/admin/tickets/${encodeURIComponent(button.dataset.ticketId)}/decision`, {
        method: "POST",
        body: JSON.stringify({ status: button.dataset.ticketStatus }),
      }).then(async () => {
        await refreshServerWorkflows();
        UI.toast("Đã cập nhật ticket.");
      }).catch((error) => {
        button.disabled = false;
        UI.toast(error.message || "Không thể cập nhật ticket.");
        console.error("Admin ticket update failed:", error);
      });
    });

    document.getElementById("paymentOrderRows").addEventListener("click", async (event) => {
      const button = event.target.closest("[data-order-decision]");
      if (!button) return;
      const approved = button.dataset.orderDecision === "approved";
      if (approved && !window.confirm("Chỉ xác nhận sau khi đã kiểm tra tiền vào tài khoản ngân hàng. Tiếp tục?")) return;
      button.disabled = true;
      try {
        await Auth.request(`/api/admin/orders/${encodeURIComponent(button.dataset.orderId)}/decision`, {
          method: "POST",
          body: JSON.stringify({ status: button.dataset.orderDecision }),
        });
        await refreshServerWorkflows();
        UI.toast(approved ? "Đã xác nhận chuyển khoản và cấp phiên thuê." : "Đã từ chối đơn chuyển khoản.");
      } catch (error) {
        button.disabled = false;
        UI.toast(error.message || "Không thể cập nhật đơn thanh toán.");
        console.error("Payment order review failed:", error);
      }
    });

    const toggleFormBtn = document.getElementById("toggleAddConfigForm");
    const createConfigForm = document.getElementById("configCreateForm");
    if (toggleFormBtn && createConfigForm) {
      toggleFormBtn.addEventListener("click", () => {
        const isHidden = createConfigForm.style.display === "none";
        createConfigForm.style.display = isHidden ? "block" : "none";
        toggleFormBtn.textContent = isHidden ? "✕ Đóng biểu mẫu" : "＋ Thêm cấu hình mới";
      });

      createConfigForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const submitBtn = form.querySelector('button[type="submit"]');
        submitBtn.disabled = true;
        try {
          const body = {
            title: form.elements.title.value.trim(),
            gpu: form.elements.gpu.value.trim(),
            cpu: form.elements.cpu.value.trim(),
            ram: form.elements.ram.value.trim(),
            storage: form.elements.storage.value.trim(),
            hourlyPrice: Number(form.elements.hourlyPrice.value),
            dailyPrice: Number(form.elements.hourlyPrice.value) * 17,
            category: form.elements.category.value,
            badge: form.elements.badge.value.trim(),
            status: form.elements.status.value,
          };
          await Auth.request("/api/admin/configs", {
            method: "POST",
            body: JSON.stringify(body),
          });
          form.reset();
          createConfigForm.style.display = "none";
          toggleFormBtn.textContent = "＋ Thêm cấu hình mới";
          await refreshServerWorkflows();
          UI.toast("Đã thêm cấu hình máy mới vào cơ sở dữ liệu!");
        } catch (error) {
          UI.toast(error.message || "Không thể thêm cấu hình máy.");
          console.error("Config create error:", error);
        } finally {
          submitBtn.disabled = false;
        }
      });
    }

    const configRows = document.getElementById("configManagementRows");
    if (configRows) {
      configRows.addEventListener("click", async (event) => {
        const editBtn = event.target.closest("[data-edit-price]");
        if (editBtn) {
          const configId = editBtn.dataset.editPrice;
          const currentPrice = editBtn.dataset.currentPrice;
          const input = window.prompt(`Nhập giá thuê mới mỗi giờ (đ) cho cấu hình này:`, currentPrice);
          if (!input) return;
          const newPrice = Number(input.replace(/\D/g, ""));
          if (isNaN(newPrice) || newPrice < 1000) {
            UI.toast("Giá thuê không hợp lệ (tối thiểu 1.000 đ/giờ).");
            return;
          }
          try {
            await Auth.request(`/api/admin/configs/${encodeURIComponent(configId)}`, {
              method: "PUT",
              body: JSON.stringify({
                hourlyPrice: newPrice,
                dailyPrice: Math.round(newPrice * 17),
              }),
            });
            await refreshServerWorkflows();
            UI.toast(`Đã cập nhật giá mới: ${Store.formatPrice(newPrice)}/giờ.`);
          } catch (error) {
            UI.toast(error.message || "Không thể cập nhật giá.");
          }
          return;
        }

        const toggleBtn = event.target.closest("[data-toggle-status]");
        if (toggleBtn) {
          const configId = toggleBtn.dataset.toggleStatus;
          const nextStatus = toggleBtn.dataset.nextStatus;
          toggleBtn.disabled = true;
          try {
            await Auth.request(`/api/admin/configs/${encodeURIComponent(configId)}`, {
              method: "PUT",
              body: JSON.stringify({ status: nextStatus }),
            });
            await refreshServerWorkflows();
            UI.toast(nextStatus === "ready" ? "Đã mở lại cấu hình máy (Sẵn sàng)." : "Đã chuyển cấu hình sang Đang bảo trì.");
          } catch (error) {
            toggleBtn.disabled = false;
            UI.toast(error.message || "Không thể cập nhật trạng thái.");
          }
          return;
        }

        const deleteBtn = event.target.closest("[data-delete-config]");
        if (deleteBtn) {
          const configId = deleteBtn.dataset.deleteConfig;
          if (!window.confirm("Xoá cấu hình máy này khỏi cơ sở dữ liệu? Người dùng sẽ không thể thuê máy này nữa.")) return;
          deleteBtn.disabled = true;
          try {
            await Auth.request(`/api/admin/configs/${encodeURIComponent(configId)}`, {
              method: "DELETE",
            });
            await refreshServerWorkflows();
            UI.toast("Đã xoá cấu hình máy.");
          } catch (error) {
            deleteBtn.disabled = false;
            UI.toast(error.message || "Không thể xoá cấu hình.");
          }
        }
      });
    }
  }

  function init() {
    UI.mount("admin");
    bindAdminNavigation();
    try {
      renderAll();
      bindEvents();
      bindRemotePairingActions();
      refreshServerWorkflows().catch((error) => {
        console.error("Could not load account and payment reviews:", error);
        UI.toast(error.message || "Không thể tải tài khoản/đơn chuyển khoản.");
      });
      refreshRemotePairings().catch((error) => {
        console.error("Could not load remote connection codes:", error);
        const list = document.getElementById("remoteAdminSessions");
        if (list) list.innerHTML = `<div class="remote-admin-empty">${escapeHtml(error.message || "Không thể tải mã kết nối.")}</div>`;
      });
      window.setInterval(() => {
        refreshRemotePairings().catch((error) => console.error("Could not refresh remote connection codes:", error));
      }, 3000);
      window.setInterval(() => {
        refreshServerWorkflows().catch((error) => {
          console.error("Could not refresh account and payment reviews:", error);
        });
      }, 15000);
      window.addEventListener("storage", (event) => {
        if (event.key === KEYS.accounts || (event.key && event.key.startsWith(KEYS.renterPrefix))) {
          try {
            renderAll();
          } catch (error) {
            console.error("Admin rental data refresh failed:", error);
            UI.toast("Không thể cập nhật dữ liệu phiên thuê.");
          }
        }
      });
      window.setInterval(() => {
        try {
          const accounts = getAccounts();
          updateMetrics(accounts);
        } catch (error) {
          console.error("Admin rental countdown update failed:", error);
        }
      }, 1000);
    } catch (error) {
      root.innerHTML = `<div class="empty"><div class="big">⚠</div><p>${escapeHtml(error.message || "Không thể tải dữ liệu console.")}</p></div>`;
      console.error("Admin console render failed:", error);
    }
  }

  function bindAdminNavigation() {
    const nav = document.querySelector(".operations-nav");
    if (!nav) return;

    const rootBlock = (selector) => {
      let element = root.querySelector(selector);
      while (element && element.parentElement !== root) element = element.parentElement;
      return element && element.parentElement === root ? element : null;
    };
    const views = {
      overview: ["#adminMetrics", ".admin-security-warning", "#activeRentalPanel", "#configManagementPanel", ".admin-top-grid", "#telemetryPanel", "#remoteSessionsPanel"],
      payments: ["#paymentReviewPanel", "#paymentHistoryPanel", "#revenuePanel"],
      people: ["#staffManagementPanel", "#renterManagementPanel", "#supportPanel"],
      connections: ["#remoteSessionsPanel"],
    };
    const blocks = Object.fromEntries(Object.entries(views).map(([name, selectors]) => [
      name,
      new Set(selectors.map(rootBlock).filter(Boolean)),
    ]));

    function activate(view, link, scrollToTarget = true) {
      const visible = blocks[view] || blocks.overview;
      for (const child of root.children) {
        child.hidden = !child.classList.contains("dashboard-welcome") && !visible.has(child);
      }
      nav.querySelectorAll("[data-admin-view]").forEach((item) => {
        const active = item.dataset.adminView === view;
        item.classList.toggle("active", active);
        if (active) item.setAttribute("aria-current", "page");
        else item.removeAttribute("aria-current");
      });

      const href = link?.getAttribute("href") || "";
      if (href.startsWith("#")) {
        history.replaceState(null, "", `${location.pathname}${location.search}${href}`);
        const target = document.getElementById(href.slice(1));
        if (scrollToTarget && target) requestAnimationFrame(() => target.scrollIntoView({ behavior: "smooth", block: "start" }));
      } else if (scrollToTarget) {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    }

    document.addEventListener("click", (event) => {
      const link = event.target.closest("[data-admin-view]");
      if (!link) return;
      event.preventDefault();
      activate(link.dataset.adminView, link);
    });

    const hash = location.hash.slice(1);
    const initialView = hash === "remoteSessionsPanel"
      ? "connections"
      : hash === "revenuePanel" || hash === "paymentReviewPanel" || hash === "paymentHistoryPanel" || hash === "paymentOrderRows" || hash === "orderHistoryRows"
      ? "payments"
      : hash === "staffManagementRows" || hash === "staffManagementPanel" || hash === "managedAccountRows" || hash === "renterManagementPanel" || hash === "ticketRows"
        ? "people"
        : "overview";
    activate(initialView, null, false);
    if (hash) {
      const target = document.getElementById(hash);
      if (target) requestAnimationFrame(() => target.scrollIntoView({ block: "start" }));
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
