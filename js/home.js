// home.js — Trang chủ: liệt kê, tìm kiếm, lọc và sắp xếp sản phẩm.

(function () {
  const state = {
    q: "",
    category: "all",
    condition: "all",
    maxPrice: "",
    sort: "newest",
    game: "",
  };

  const grid = document.getElementById("grid");
  const catList = document.getElementById("catList");
  const resultCount = document.getElementById("resultCount");
  const gamePicker = document.getElementById("gamePicker");
  const gameMatchNote = document.getElementById("gameMatchNote");
  const compareSelection = new Set();
  const compareDock = document.getElementById("compareDock");

  function renderCategories() {
    const cats = [{ id: "all", name: "Tất cả cấu hình" }, ...Store.CATEGORIES];
    catList.innerHTML = cats
      .map(
        (c) =>
          `<li><button type="button" data-cat="${c.id}" class="${c.id === state.category ? "active" : ""}" aria-pressed="${c.id === state.category}"><span>${c.name}</span><span class="catalog-cat-arrow" aria-hidden="true">›</span></button></li>`
      )
      .join("");
    catList.querySelectorAll("button").forEach((button) => {
      button.addEventListener("click", () => {
        state.category = button.dataset.cat;
        renderCategories();
        render();
      });
    });
  }

  function applyFilters() {
    let items = Store.getProducts();
    const q = state.q.toLowerCase();
    if (q) {
      items = items.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          (p.description || "").toLowerCase().includes(q) ||
          (p.location || "").toLowerCase().includes(q)
      );
    }
    if (state.category !== "all")
      items = items.filter((p) => p.category === state.category);
    if (state.condition !== "all")
      items = items.filter((p) => p.condition === state.condition);
    if (state.maxPrice)
      items = items.filter((p) => Number(p.price) <= Number(state.maxPrice));
    if (state.game) {
      const game = state.game.toLocaleLowerCase();
      items = items.filter((p) => (p.games || []).some((title) => title.toLocaleLowerCase() === game));
    }

    switch (state.sort) {
      case "price-asc":
        items.sort((a, b) => a.price - b.price);
        break;
      case "price-desc":
        items.sort((a, b) => b.price - a.price);
        break;
      default:
        items.sort((a, b) => b.createdAt - a.createdAt);
    }
    if (state.game) {
      items.sort((a, b) => Number((b.condition || "ready") === "ready") - Number((a.condition || "ready") === "ready") || a.price - b.price);
    }
    return items;
  }

  function renderGamePicker() {
    const games = [...new Set(Store.getProducts().flatMap((product) => product.games || []))]
      .sort((a, b) => a.localeCompare(b, "vi"));
    gamePicker.innerHTML = `<option value="">Tất cả game</option>${games.map((game) => `<option value="${Card.escapeHtml(game)}">${Card.escapeHtml(game)}</option>`).join("")}`;
    gamePicker.value = state.game;
  }

  function renderCatalogStatus() {
    const products = Store.getProducts();
    const counts = { ready: 0, maintenance: 0, soon: 0 };
    products.forEach((product) => { counts[product.condition || "ready"] = (counts[product.condition || "ready"] || 0) + 1; });
    document.getElementById("catalogStatusCounts").innerHTML = `
      <span><i class="status-count-dot ready"></i>${counts.ready} cấu hình sẵn sàng</span>
      <span><i class="status-count-dot maintenance"></i>${counts.maintenance} bảo trì</span>
      <span><i class="status-count-dot soon"></i>${counts.soon} sắp mở</span>`;
  }

  function syncCompareCards() {
    grid.querySelectorAll("[data-compare]").forEach((button) => {
      const selected = compareSelection.has(button.dataset.compare);
      button.classList.toggle("selected", selected);
      button.setAttribute("aria-pressed", String(selected));
      button.textContent = selected ? "✓ Đã chọn" : "＋ So sánh";
      button.disabled = !selected && compareSelection.size >= 3;
    });
    const count = compareSelection.size;
    compareDock.hidden = count === 0;
    document.getElementById("compareSummary").textContent = `Đã chọn ${count}/3 cấu hình`;
    document.getElementById("openCompare").disabled = count < 2;
  }

  function openComparison() {
    const products = [...compareSelection].map((id) => Store.getProduct(id)).filter(Boolean);
    const fields = [
      ["Giá thuê / giờ", (p) => Store.formatPrice(p.price)],
      ["CPU", (p) => p.cpu],
      ["GPU", (p) => p.gpu],
      ["RAM", (p) => p.ram],
      ["Ổ lưu trữ", (p) => p.storage],
      ["Game phù hợp", (p) => (p.games || []).join(", ") || "Chưa có dữ liệu"],
      ["Tình trạng", (p) => Store.conditionName(p.condition) || "Sẵn sàng"],
      ["Khu vực", (p) => p.location || "Chưa có dữ liệu"],
    ];
    const escape = Card.escapeHtml;
    document.getElementById("compareTable").innerHTML = `<table><thead><tr><th scope="col">Thông tin</th>${products.map((p) => `<th scope="col">${escape(p.title)}</th>`).join("")}</tr></thead><tbody>${fields.map(([label, value]) => `<tr><th scope="row">${label}</th>${products.map((p) => `<td>${escape(value(p) || "Chưa có dữ liệu")}</td>`).join("")}</tr>`).join("")}</tbody></table><p class="compare-demo-note">Thông tin cấu hình và vị trí mang tính tham khảo; chưa phản ánh khả năng kết nối máy cloud theo thời gian thực.</p>`;
    document.getElementById("compareDialog").showModal();
  }

  function render() {
    const items = applyFilters();
    resultCount.textContent = items.length + " cấu hình";
    gameMatchNote.textContent = state.game
      ? `Có ${items.length} cấu hình phù hợp với ${state.game}. Máy sẵn sàng và giá thấp hơn được ưu tiên.`
      : "";
    if (!items.length) {
      grid.innerHTML = `<div class="empty">
        <div class="big">🔍</div>
        <p>Chưa tìm thấy cấu hình phù hợp.</p>
        <p>Thử bỏ bớt bộ lọc hoặc đổi từ khóa tìm kiếm nhé.</p>
      </div>`;
      syncCompareCards();
      return;
    }
    grid.innerHTML = items.map((product) => Card.html(product, { compare: true })).join("");
    syncCompareCards();
  }

  async function init() {
    const params = new URLSearchParams(location.search);
    state.q = params.get("q") || "";
    state.category = params.get("cat") || "all";

    renderCategories();
    renderGamePicker();
    renderCatalogStatus();
    render();

    Card.bind(grid);

    document.getElementById("filterCondition").addEventListener("change", (e) => {
      state.condition = e.target.value;
      render();
    });
    document.getElementById("filterMaxPrice").addEventListener("input", (e) => {
      state.maxPrice = e.target.value;
      render();
    });
    document.getElementById("sortSelect").addEventListener("change", (e) => {
      state.sort = e.target.value;
      render();
    });
    gamePicker.addEventListener("change", (e) => {
      state.game = e.target.value;
      render();
    });

    grid.addEventListener("click", (event) => {
      const button = event.target.closest("[data-compare]");
      if (!button) return;
      const id = button.dataset.compare;
      if (compareSelection.has(id)) compareSelection.delete(id);
      else if (compareSelection.size < 3) compareSelection.add(id);
      syncCompareCards();
    });
    document.getElementById("clearCompare").addEventListener("click", () => {
      compareSelection.clear();
      syncCompareCards();
    });
    document.getElementById("openCompare").addEventListener("click", openComparison);
    document.getElementById("closeCompare").addEventListener("click", () => document.getElementById("compareDialog").close());
    document.getElementById("compareDialog").addEventListener("click", (event) => {
      if (event.target === event.currentTarget) event.currentTarget.close();
    });
    document.getElementById("openAssistant").addEventListener("click", () => {
      document.querySelector(".assistant-launcher")?.click();
    });

    if (typeof Store.fetchConfigs === "function") {
      await Store.fetchConfigs();
      renderGamePicker();
      renderCatalogStatus();
      render();
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    UI.mount("home");
    init();
  });
})();
