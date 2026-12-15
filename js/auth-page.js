// auth-page.js — Xử lý form đăng nhập và đăng ký demo.

(function () {
  const error = document.getElementById("authError");
  const loginForm = document.getElementById("loginForm");
  const registerForm = document.getElementById("registerForm");

  function redirectAfterAuth(user) {
    const next = new URLSearchParams(location.search).get("next");
    if (user?.role === "admin") {
      location.href = "admin.html";
      return;
    }
    if (user?.role === "staff") {
      location.href = "staff.html";
      return;
    }
    location.href = ["cart.html", "dashboard.html"].includes(next) ? next : "dashboard.html";
  }

  function showError(message) {
    error.textContent = message;
    error.hidden = false;
    error.classList.remove("auth-success");
  }

  function showSuccess(message) {
    error.textContent = message;
    error.hidden = false;
    error.classList.add("auth-success");
  }

  function setBusy(form, busy) {
    const button = form.querySelector('button[type="submit"]');
    button.disabled = busy;
    button.textContent = busy ? "Đang xử lý..." : form.id === "loginForm" ? "Đăng nhập" : "Đăng ký";
  }

  async function init() {
    UI.mount("auth");

    const mode = new URLSearchParams(location.search).get("mode") === "register"
      ? "register"
      : "login";
    const next = new URLSearchParams(location.search).get("next");
    const nextParam = ["cart.html", "dashboard.html"].includes(next) ? `&next=${next}` : "";
    const isRegister = mode === "register";
    document.getElementById("loginTab").href = `auth.html?mode=login${nextParam}`;
    document.getElementById("registerTab").href = `auth.html?mode=register${nextParam}`;
    loginForm.hidden = isRegister;
    registerForm.hidden = !isRegister;
    loginForm.classList.toggle("is-active", !isRegister);
    registerForm.classList.toggle("is-active", isRegister);
    document.getElementById("loginTab").classList.toggle("active", !isRegister);
    document.getElementById("registerTab").classList.toggle("active", isRegister);
    document.getElementById("loginTab").setAttribute("aria-selected", String(!isRegister));
    document.getElementById("registerTab").setAttribute("aria-selected", String(isRegister));

    if (location.protocol === "file:") {
      showError("Bạn đang mở file trực tiếp (file://). Vui lòng chạy server và truy cập bằng http://localhost:3000/auth.html để các API đăng nhập hoạt động.");
      return;
    }

    if (Auth.currentUser()) {
      const verified = await Auth.syncSession();
      if (!verified) {
        // Stale session was cleared by syncSession, show form normally
        loginForm.hidden = isRegister;
        registerForm.hidden = !isRegister;
        loginForm.classList.toggle("is-active", !isRegister);
        registerForm.classList.toggle("is-active", isRegister);
      } else {
        const destination = Auth.isAdmin()
          ? { title: "Đã đăng nhập Admin", text: "Mở console quản trị PlayCloud.", href: "admin.html", label: "Mở console Admin" }
          : Auth.isStaff()
            ? { title: "Đã đăng nhập Staff", text: "Mở khu vực hỗ trợ và vận hành.", href: "staff.html", label: "Mở trang Staff" }
            : { title: "Bạn đã đăng nhập", text: "Mở dashboard để chọn cấu hình và quản lý các đơn thuê.", href: "dashboard.html", label: "Mở dashboard gamer" };
        document.getElementById("authRoot").innerHTML = `
          <h1>${destination.title}</h1>
          <p>${destination.text}</p>
          <div style="display:flex;gap:12px;margin-top:16px;flex-wrap:wrap;">
            <a class="btn-primary auth-submit" style="flex:1;text-align:center;" href="${destination.href}">${destination.label}</a>
            <button type="button" class="btn-outline auth-submit" style="flex:1" id="switchAccountBtn">Đăng xuất / Tài khoản khác</button>
          </div>`;
        document.getElementById("switchAccountBtn")?.addEventListener("click", async () => {
          await Auth.logout();
          location.href = "auth.html?mode=login";
        });
        return;
      }
    }

    loginForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      error.hidden = true;
      const email = loginForm.email.value.trim();
      const password = loginForm.password.value;
      if (!email || !loginForm.email.validity.valid || password.length < 8) {
        showError("Vui lòng nhập email hợp lệ và mật khẩu ít nhất 8 ký tự.");
        return;
      }
      setBusy(loginForm, true);
      try {
        const user = await Auth.login(email, password);
        redirectAfterAuth(user);
      } catch (err) {
        showError(err.message || "Không thể đăng nhập. Vui lòng thử lại.");
        setBusy(loginForm, false);
      }
    });

    registerForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      error.hidden = true;
      const name = registerForm.name.value.trim();
      const email = registerForm.email.value.trim();
      const password = registerForm.password.value;
      const confirmation = registerForm.confirmPassword.value;
      if (name.length < 2 || !registerForm.email.validity.valid || password.length < 8) {
        showError("Vui lòng nhập tên, email hợp lệ và mật khẩu ít nhất 8 ký tự.");
        return;
      }
      if (password !== confirmation) {
        showError("Mật khẩu nhập lại chưa khớp.");
        return;
      }
      setBusy(registerForm, true);
      try {
        const result = await Auth.register(name, email, password);
        registerForm.reset();
        setBusy(registerForm, false);
        showSuccess(result.message);
      } catch (err) {
        showError(err.message || "Không thể tạo tài khoản. Vui lòng thử lại.");
        setBusy(registerForm, false);
      }
    });

    document.querySelectorAll(".toggle-password-btn, .toggle-pw-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const targetId = btn.getAttribute("data-target");
        const input = document.getElementById(targetId);
        if (!input) return;
        const isPassword = input.type === "password";
        input.type = isPassword ? "text" : "password";

        const eyeOpen = btn.querySelector(".eye-open");
        const eyeClosed = btn.querySelector(".eye-closed");
        if (eyeOpen && eyeClosed) {
          eyeOpen.style.display = isPassword ? "none" : "block";
          eyeClosed.style.display = isPassword ? "block" : "none";
          btn.setAttribute("aria-label", isPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu");
          btn.setAttribute("title", isPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu");
        } else {
          btn.textContent = isPassword ? "🙈 Ẩn mật khẩu" : "👁 Hiện mật khẩu";
        }
      });
    });
  }

  document.addEventListener("DOMContentLoaded", init);
})();
