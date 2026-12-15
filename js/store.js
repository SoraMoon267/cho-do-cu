// store.js — Quản lý dữ liệu (sản phẩm, giỏ hàng, yêu thích) bằng localStorage.
// Dùng chung cho tất cả các trang.

const Store = (() => {
  const KEYS = {
    products: "cdc_products",
    cart: "cdc_cart",
    favorites: "cdc_favorites",
    seeded: "cdc_seeded_v5",
  };

  const CATEGORIES = [
    { id: "phothong", name: "Cloud Starter" },
    { id: "caocap", name: "Cloud Pro" },
    { id: "sieucap", name: "Cloud Ultra" },
  ];

  const CONDITIONS = [
    { id: "ready", name: "Sẵn sàng" },
    { id: "maintenance", name: "Đang bảo trì" },
    { id: "soon", name: "Sắp mở" },
  ];

  // Ảnh minh hoạ dạng SVG data-uri để không cần file ngoài.
  function placeholder(text, bg = "#e2e8f0", fg = "#475569") {
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='400' height='300'>
      <rect width='100%' height='100%' fill='${bg}'/>
      <text x='50%' y='50%' font-family='Arial' font-size='22' fill='${fg}'
        text-anchor='middle' dominant-baseline='middle'>${text}</text>
    </svg>`;
    return "data:image/svg+xml;utf8," + encodeURIComponent(svg);
  }

  const SEED = [
    {
      title: "Cloud Starter · RTX 3060",
      price: 7000,
      dailyPrice: 119000,
      category: "phothong",
      condition: "ready",
      cpu: "AMD Ryzen 5 5600X",
      gpu: "NVIDIA GeForce RTX 3060",
      ram: "16 GB DDR4",
      storage: "500 GB NVMe SSD",
      games: ["Valorant", "League of Legends", "Counter-Strike 2", "Dota 2"],
      location: "Singapore · 25 ms",
      seller: "PlayCloud",
      phone: "1900123456",
      description: "RTX 3060 · Ryzen 5 5600X · RAM 16 GB · SSD NVMe 500 GB. Chơi game Full HD mượt mà, phù hợp Valorant, League of Legends, CS2 và nhiều tựa game phổ biến.",
      image: "assets/pcs/rtx-3060.svg",
    },
    {
      title: "Cloud Pro · RTX 4070",
      price: 12000,
      dailyPrice: 204000,
      category: "caocap",
      condition: "ready",
      cpu: "AMD Ryzen 7 7800X3D",
      gpu: "NVIDIA GeForce RTX 4070",
      ram: "32 GB DDR5",
      storage: "1 TB NVMe SSD",
      games: ["Cyberpunk 2077", "Elden Ring", "Black Myth: Wukong", "Valorant"],
      location: "Singapore · 22 ms",
      seller: "PlayCloud",
      phone: "1900123456",
      description: "RTX 4070 · Ryzen 7 7800X3D · RAM 32 GB · SSD NVMe 1 TB. Cấu hình cân bằng cho game AAA ở 1440p, stream và đa nhiệm.",
      image: "assets/pcs/rtx-4070.svg",
    },
    {
      title: "Cloud Ultra · RTX 4090",
      price: 22000,
      dailyPrice: 374000,
      category: "sieucap",
      condition: "ready",
      cpu: "AMD Ryzen 9 7950X3D",
      gpu: "NVIDIA GeForce RTX 4090",
      ram: "64 GB DDR5",
      storage: "2 TB NVMe SSD",
      games: ["Cyberpunk 2077", "Black Myth: Wukong", "Forza Horizon 5", "Elden Ring"],
      location: "Singapore · 20 ms",
      seller: "PlayCloud",
      phone: "1900123456",
      description: "RTX 4090 · Ryzen 9 7950X3D · RAM 64 GB · SSD NVMe 2 TB. Hiệu năng tối đa cho 4K, ray tracing, dựng hình và stream chất lượng cao.",
      image: "assets/pcs/rtx-4090.svg",
    },
    {
      title: "Cloud Pro · RTX 3080",
      price: 10000,
      dailyPrice: 170000,
      category: "caocap",
      condition: "ready",
      cpu: "Intel Core i7-12700K",
      gpu: "NVIDIA GeForce RTX 3080",
      ram: "32 GB DDR4",
      storage: "1 TB NVMe SSD",
      games: ["Apex Legends", "Counter-Strike 2", "Forza Horizon 5", "Dota 2"],
      location: "Singapore · 24 ms",
      seller: "PlayCloud",
      phone: "1900123456",
      description: "RTX 3080 · Intel Core i7-12700K · RAM 32 GB · SSD NVMe 1 TB. Chơi game 1440p tốc độ cao, có thể cài launcher và game của bạn.",
      image: "assets/pcs/rtx-3080.svg",
    },
    {
      title: "Cloud Starter · RTX 4060",
      price: 8000,
      dailyPrice: 136000,
      category: "phothong",
      condition: "ready",
      cpu: "Intel Core i5-13400F",
      gpu: "NVIDIA GeForce RTX 4060",
      ram: "16 GB DDR5",
      storage: "500 GB NVMe SSD",
      games: ["Valorant", "League of Legends", "Genshin Impact", "Counter-Strike 2"],
      location: "Singapore · 27 ms",
      seller: "PlayCloud",
      phone: "1900123456",
      description: "RTX 4060 · Intel Core i5-13400F · RAM 16 GB · SSD NVMe 500 GB. Máy mới, tiết kiệm chi phí để chiến game Full HD.",
      image: "assets/pcs/rtx-4060.svg",
    },
    {
      title: "Cloud Ultra · RTX 4080",
      price: 18000,
      dailyPrice: 306000,
      category: "sieucap",
      condition: "ready",
      cpu: "Intel Core i9-13900K",
      gpu: "NVIDIA GeForce RTX 4080",
      ram: "64 GB DDR5",
      storage: "2 TB NVMe SSD",
      games: ["Cyberpunk 2077", "Forza Horizon 5", "Elden Ring", "Black Myth: Wukong"],
      location: "Singapore · 21 ms",
      seller: "PlayCloud",
      phone: "1900123456",
      description: "RTX 4080 · Intel Core i9-13900K · RAM 64 GB · SSD NVMe 2 TB. Trải nghiệm game AAA 4K và ray tracing với độ trễ thấp.",
      image: "assets/pcs/rtx-4080.svg",
    },
  ];

  function read(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function write(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function configImage(config) {
    const gpuMatch = String(config?.gpu || config?.title || "").match(/RTX\s*(\d{4})/i);
    const model = gpuMatch && gpuMatch[1];
    return ["3060", "4060", "4070", "3080", "4080", "4090"].includes(model)
      ? `assets/pcs/rtx-${model}.svg`
      : placeholder(`${config?.gpu || "PC Gaming"}  |  ${config?.ram || ""}`, "#111827", "#67e8f9");
  }

  function seedIfNeeded() {
    if (localStorage.getItem(KEYS.seeded)) return;
    const seedIds = {
      "Cloud Starter · RTX 3060": "cloud-rtx-3060",
      "Cloud Pro · RTX 4070": "cloud-rtx-4070",
      "Cloud Ultra · RTX 4090": "cloud-rtx-4090",
      "Cloud Pro · RTX 3080": "cloud-rtx-3080",
      "Cloud Starter · RTX 4060": "cloud-rtx-4060",
      "Cloud Ultra · RTX 4080": "cloud-rtx-4080",
    };
    const oldSeedTitles = new Set([
      "iPhone 12 64GB - Xanh dương",
      "Laptop Dell Inspiron 15 i5 gen 10",
      "Xe đạp thể thao Giant ATX",
      "Tủ lạnh Panasonic 152L",
      "Ghế sofa nỉ 2 chỗ ngồi",
      "Áo khoác da nam size L",
      "Bộ sách Đắc Nhân Tâm + Nhà Giả Kim",
      "Máy giặt LG 8kg lồng ngang",
      "Cloud Starter · RTX 3060",
      "Cloud Pro · RTX 4070",
      "Cloud Ultra · RTX 4090",
      "Cloud Pro · RTX 3080",
      "Cloud Starter · RTX 4060",
      "Cloud Ultra · RTX 4080",
    ]);
    const existing = read(KEYS.products, []).filter((product) => !oldSeedTitles.has(product.title));
    const products = [...existing, ...SEED.map((p) => ({
      ...p,
      id: seedIds[p.title],
      createdAt: Date.now() - Math.floor(Math.random() * 6e8),
    }))];
    write(KEYS.products, products);
    localStorage.setItem(KEYS.seeded, "1");
  }

  // ---- Public API ----
  function getProducts() {
    seedIfNeeded();
    return read(KEYS.products, [])
      .filter((product) =>
        CATEGORIES.some((category) => category.id === product.category) &&
        ["cpu", "gpu", "ram", "storage"].every((key) => typeof product[key] === "string" && product[key].trim()) &&
        Array.isArray(product.games)
      )
      .sort((a, b) => b.createdAt - a.createdAt);
  }

  function getProduct(id) {
    return getProducts().find((p) => p.id === id) || null;
  }

  function addProduct(data) {
    const products = read(KEYS.products, []);
    const product = { ...data, id: uid(), createdAt: Date.now() };
    products.push(product);
    write(KEYS.products, products);
    return product;
  }

  function deleteProduct(id) {
    write(
      KEYS.products,
      read(KEYS.products, []).filter((p) => p.id !== id)
    );
    write(KEYS.cart, getCart().filter((cid) => cid !== id));
    write(KEYS.favorites, getFavorites().filter((fid) => fid !== id));
  }

  function getCart() {
    return read(KEYS.cart, []);
  }

  function toggleCart(id) {
    const cart = getCart();
    const i = cart.indexOf(id);
    if (i >= 0) cart.splice(i, 1);
    else cart.push(id);
    write(KEYS.cart, cart);
    return cart.includes(id);
  }

  function removeFromCart(id) {
    write(KEYS.cart, getCart().filter((cid) => cid !== id));
  }

  function clearCart() {
    write(KEYS.cart, []);
  }

  function getFavorites() {
    return read(KEYS.favorites, []);
  }

  function toggleFavorite(id) {
    const fav = getFavorites();
    const i = fav.indexOf(id);
    if (i >= 0) fav.splice(i, 1);
    else fav.push(id);
    write(KEYS.favorites, fav);
    return fav.includes(id);
  }

  function categoryName(id) {
    return (CATEGORIES.find((c) => c.id === id) || {}).name || "Khác";
  }

  function conditionName(id) {
    return (CONDITIONS.find((c) => c.id === id) || {}).name || "";
  }

  function formatPrice(n) {
    return Number(n).toLocaleString("vi-VN") + " đ";
  }

  function timeAgo(ts) {
    const diff = Date.now() - ts;
    const day = 864e5;
    if (diff < 36e5) return Math.max(1, Math.round(diff / 6e4)) + " phút trước";
    if (diff < day) return Math.round(diff / 36e5) + " giờ trước";
    return Math.round(diff / day) + " ngày trước";
  }

  async function fetchConfigs() {
    try {
      const res = await fetch("/api/configs");
      if (!res.ok) return getProducts();
      const data = await res.json();
      if (!data?.configs || !Array.isArray(data.configs)) return getProducts();
      const mapped = data.configs.map((c) => ({
        id: c.id,
        title: c.title,
        price: c.hourlyPrice,
        dailyPrice: c.dailyPrice,
        category: c.category,
        condition: c.status,
        cpu: c.cpu,
        gpu: c.gpu,
        ram: c.ram,
        storage: c.storage,
        games: Array.isArray(c.games) ? c.games : [],
        fpsBenchmarks: Array.isArray(c.fpsBenchmarks) ? c.fpsBenchmarks : [],
        location: c.location,
        description: c.description,
        badge: c.badge,
        activeRentalCount: Number(c.activeRentalCount || 0),
        createdAt: c.createdAt || Date.now(),
        image: configImage(c),
      }));
      write(KEYS.products, mapped);
      return mapped;
    } catch {
      return getProducts();
    }
  }

  return {
    CATEGORIES,
    CONDITIONS,
    getProducts,
    getProduct,
    fetchConfigs,
    addProduct,
    deleteProduct,
    getCart,
    toggleCart,
    removeFromCart,
    clearCart,
    getFavorites,
    toggleFavorite,
    categoryName,
    conditionName,
    formatPrice,
    timeAgo,
    placeholder,
  };
})();
