// Auth API client; credentials and roles are verified by the server.

const Auth = (() => {
  const USER_KEY = "playcloud_user_session";

  async function request(url, options = {}) {
    const response = await fetch(url, {
      credentials: "same-origin",
      ...options,
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(options.headers || {}),
      },
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 401 && !url.includes("/api/auth/login")) {
        localStorage.removeItem(USER_KEY);
      }
      throw new Error(data.message || "Yêu cầu không thành công.");
    }
    return data;
  }

  function currentUser() {
    const raw = localStorage.getItem(USER_KEY);
    if (!raw) return null;
    try {
      const user = JSON.parse(raw);
      return user && typeof user.email === "string" && typeof user.name === "string"
        ? user
        : null;
    } catch (error) {
      console.error("Could not read cached account details:", error);
      localStorage.removeItem(USER_KEY);
      return null;
    }
  }

  async function syncSession() {
    try {
      const response = await fetch("/api/auth/me", { credentials: "same-origin" });
      if (response.ok) {
        const data = await response.json();
        if (data.user) {
          localStorage.setItem(USER_KEY, JSON.stringify(data.user));
          return data.user;
        }
      } else if (response.status === 401) {
        localStorage.removeItem(USER_KEY);
        return null;
      }
    } catch {
      // Offline / network issue
    }
    return currentUser();
  }

  function isAdmin() {
    return currentUser()?.role === "admin";
  }

  function isRenter() {
    const user = currentUser();
    return Boolean(user && user.role === "renter" && user.status === "approved");
  }

  function isStaff() {
    const user = currentUser();
    return Boolean(user && user.role === "staff" && user.status === "approved");
  }

  async function register(name, email, password) {
    return request("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ name, email, password }),
    });
  }

  async function login(email, password) {
    const result = await request("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    localStorage.setItem(USER_KEY, JSON.stringify(result.user));
    localStorage.removeItem("cdc_demo_session");
    return result.user;
  }

  async function logout() {
    try {
      await request("/api/auth/logout", { method: "POST" });
    } finally {
      localStorage.removeItem(USER_KEY);
      localStorage.removeItem("cdc_demo_session");
    }
  }

  return { request, currentUser, syncSession, isAdmin, isRenter, isStaff, register, login, logout };
})();
