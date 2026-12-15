// sell.js — Xử lý form đăng tin bán: điền danh mục, validate, đọc ảnh, lưu.

(function () {
  const form = document.getElementById("sellForm");
  let imageDataUrl = "";

  function fillSelects() {
    const cat = form.category;
    Store.CATEGORIES.forEach((c) => {
      cat.add(new Option(c.name, c.id));
    });
    const cond = form.condition;
    Store.CONDITIONS.forEach((c) => {
      cond.add(new Option(c.name, c.id));
    });
  }

  function setInvalid(name, invalid) {
    const field = form.querySelector(`[data-field="${name}"]`);
    if (field) field.classList.toggle("invalid", invalid);
  }

  function validate() {
    const d = {
      title: form.title.value.trim(),
      price: form.price.value,
      category: form.category.value,
      condition: form.condition.value,
      location: form.location.value.trim(),
      seller: form.seller.value.trim(),
      phone: form.phone.value.trim(),
      description: form.description.value.trim(),
      cpu: form.cpu.value.trim(),
      gpu: form.gpu.value.trim(),
      ram: form.ram.value.trim(),
      storage: form.storage.value.trim(),
      games: form.games.value.split(",").map((game) => game.trim()).filter(Boolean),
    };
    const errors = {
      title: d.title.length < 5,
      price: d.price === "" || Number(d.price) < 1000 || isNaN(Number(d.price)),
      category: !d.category,
      condition: !d.condition,
      location: !d.location,
      seller: !d.seller,
      phone: !/^\d{9,11}$/.test(d.phone.replace(/\s/g, "")),
      description: d.description.length < 10,
      cpu: !d.cpu,
      gpu: !d.gpu,
      ram: !d.ram,
      storage: !d.storage,
      games: !d.games.length,
    };
    Object.keys(errors).forEach((k) => setInvalid(k, errors[k]));
    const ok = !Object.values(errors).some(Boolean);
    return { ok, data: d };
  }

  function handleImage(file) {
    const preview = document.getElementById("imgPreview");
    if (!file) {
      imageDataUrl = "";
      preview.style.display = "none";
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      imageDataUrl = e.target.result;
      preview.querySelector("img").src = imageDataUrl;
      preview.style.display = "block";
    };
    reader.readAsDataURL(file);
  }

  function init() {
    if (!Auth.isRenter()) {
      form.innerHTML = Auth.isAdmin()
        ? `<h1>Tính năng người thuê</h1><p class="sub">Tài khoản Admin không thể quản lý cấu hình thuê.</p><a class="btn-primary" href="admin.html">Mở console Admin</a>`
        : `<h1>Chỉ dành cho tài khoản</h1>
          <p class="sub">Khách viếng thăm có thể xem cấu hình và kiểm tra kết nối. Đăng nhập để quản lý cấu hình cho thuê.</p>
          <a class="btn-primary" href="auth.html?mode=login">Đăng nhập</a>
          <a class="btn-outline" href="auth.html?mode=register">Đăng ký</a>`;
      return;
    }

    fillSelects();

    document.getElementById("imageInput").addEventListener("change", (e) => {
      handleImage(e.target.files[0]);
    });

    // Bỏ trạng thái lỗi khi người dùng sửa.
    form.querySelectorAll("input, select, textarea").forEach((el) => {
      el.addEventListener("input", () => setInvalid(el.name, false));
      el.addEventListener("change", () => setInvalid(el.name, false));
    });

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const { ok, data } = validate();
      if (!ok) {
        UI.toast("Vui lòng kiểm tra lại thông tin");
        const firstInvalid = form.querySelector(".invalid");
        if (firstInvalid) firstInvalid.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      const product = Store.addProduct({
        ...data,
        price: Number(data.price),
        dailyPrice: Number(data.price) * 18,
        image: imageDataUrl || Store.placeholder(data.title.slice(0, 14)),
      });
      UI.toast("Đã thêm cấu hình cho thuê!");
      setTimeout(() => {
        location.href = "product.html?id=" + product.id;
      }, 700);
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    UI.mount("sell");
    init();
  });
})();
