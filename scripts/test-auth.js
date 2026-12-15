// scripts/test-auth.js
// Automated test suite for authentication and session management in PlayCloud.

const baseUrl = "http://127.0.0.1:3000";

let passedCount = 0;
let failedCount = 0;

function assert(condition, testName, details = "") {
  if (condition) {
    console.log(`  [PASS] ${testName}`);
    passedCount++;
  } else {
    console.error(`  [FAIL] ${testName}: ${details}`);
    failedCount++;
  }
}

async function runTests() {
  console.log("=== BẮT ĐẦU TỰ ĐỘNG TEST HỆ THỐNG ĐĂNG NHẬP PLAYCLOUD ===\n");

  // 1. Test Origin handling (127.0.0.1 vs localhost vs attacker)
  console.log("1. Kiểm tra CORS / Same-Origin Policy:");
  {
    // Test 127.0.0.1
    const res127 = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Origin": "http://127.0.0.1:3000" },
      body: JSON.stringify({ email: "ngtuanhuy18@gmail.com", password: "000123456789" }),
    });
    assert(res127.status === 200, "Cho phép đăng nhập từ origin http://127.0.0.1:3000", `Status: ${res127.status}`);

    // Test localhost
    const resLocalhost = await fetch("http://localhost:3000/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Origin": "http://localhost:3000" },
      body: JSON.stringify({ email: "ngtuanhuy18@gmail.com", password: "000123456789" }),
    });
    assert(resLocalhost.status === 200, "Cho phép đăng nhập từ origin http://localhost:3000", `Status: ${resLocalhost.status}`);

    // Test attacker origin
    const resAttacker = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Origin": "http://evil-phishing-attacker.com" },
      body: JSON.stringify({ email: "ngtuanhuy18@gmail.com", password: "000123456789" }),
    });
    assert(resAttacker.status === 403, "Chặn request giả mạo từ domain bên ngoài (attacker.com -> 403)", `Status: ${resAttacker.status}`);
  }

  // 2. Test Admin Login
  console.log("\n2. Kiểm tra tài khoản Quản trị viên (Admin):");
  {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Origin": baseUrl },
      body: JSON.stringify({ email: "ngtuanhuy18@gmail.com", password: "000123456789" }),
    });
    const body = await res.json();
    assert(res.status === 200 && body.user?.role === "admin", "Đăng nhập Admin thành công với quyền admin", JSON.stringify(body));
  }

  // 3. Test Staff Login
  console.log("\n3. Kiểm tra tài khoản Nhân viên (Staff):");
  {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Origin": baseUrl },
      body: JSON.stringify({ email: "tuanhuy26720523@gmail.com", password: "000123456789" }),
    });
    const body = await res.json();
    assert(res.status === 200 && body.user?.role === "staff", "Đăng nhập Staff thành công với quyền staff", JSON.stringify(body));
  }

  // 4. Test Renter Login
  console.log("\n4. Kiểm tra tài khoản Người thuê (Renter):");
  {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Origin": baseUrl },
      body: JSON.stringify({ email: "nguyentuanhuy8013luyen@gmail.com", password: "11111111" }),
    });
    const body = await res.json();
    assert(res.status === 200 && body.user?.role === "renter", "Đăng nhập Renter hiện có thành công với role renter", JSON.stringify(body));
  }

  // 5. Test Register Flow
  console.log("\n5. Kiểm tra đăng ký tài khoản mới:");
  const testEmail = `renter_${Date.now()}@example.com`;
  const testPassword = "securePassword123";
  {
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Origin": baseUrl },
      body: JSON.stringify({ name: "Người Chơi Mới", email: testEmail, password: testPassword }),
    });
    const body = await res.json();
    assert(res.status === 201 && body.success === true, "Đăng ký thành công tài khoản mới", JSON.stringify(body));

    // Đăng nhập ngay sau khi đăng ký
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Origin": baseUrl },
      body: JSON.stringify({ email: testEmail, password: testPassword }),
    });
    const loginBody = await loginRes.json();
    assert(loginRes.status === 200 && loginBody.user?.email === testEmail, "Đăng nhập ngay với tài khoản vừa tạo", JSON.stringify(loginBody));
  }

  // 6. Test Validation & Security
  console.log("\n6. Kiểm tra các trường hợp lỗi & xác thực dữ liệu:");
  {
    // Sai mật khẩu
    const wrongPass = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Origin": baseUrl },
      body: JSON.stringify({ email: "ngtuanhuy18@gmail.com", password: "sai_mat_khau_123" }),
    });
    assert(wrongPass.status === 401, "Từ chối khi nhập sai mật khẩu (401)", `Status: ${wrongPass.status}`);

    // Email không tồn tại
    const nonExist = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Origin": baseUrl },
      body: JSON.stringify({ email: "khongtontai@example.com", password: "000123456789" }),
    });
    assert(nonExist.status === 401, "Từ chối khi email không tồn tại (401)", `Status: ${nonExist.status}`);

    // Đăng ký trùng email
    const dupRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Origin": baseUrl },
      body: JSON.stringify({ name: "Trùng Email", email: testEmail, password: testPassword }),
    });
    assert(dupRes.status === 409, "Từ chối đăng ký trùng email (409 Conflict)", `Status: ${dupRes.status}`);

    // Mật khẩu quá ngắn
    const shortPass = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Origin": baseUrl },
      body: JSON.stringify({ name: "Ngắn", email: "short@example.com", password: "123" }),
    });
    assert(shortPass.status === 400, "Từ chối đăng ký với mật khẩu dưới 8 ký tự (400)", `Status: ${shortPass.status}`);
  }

  // 7. Test Session & Logout Flow
  console.log("\n7. Kiểm tra Quản lý Phiên (Session) & Đăng xuất:");
  {
    // Đăng nhập và lấy cookie
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Origin": baseUrl },
      body: JSON.stringify({ email: testEmail, password: testPassword }),
    });
    const cookieHeader = loginRes.headers.get("set-cookie");
    const cookie = cookieHeader ? cookieHeader.split(";")[0] : "";
    assert(cookie.includes("playcloud_session"), "Server cấp cookie session 'playcloud_session'", cookie);

    // Kiểm tra /api/auth/me với cookie
    const meRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: cookie },
    });
    const meBody = await meRes.json();
    assert(meRes.status === 200 && meBody.user?.email === testEmail, "Xác thực phiên thành công qua /api/auth/me", JSON.stringify(meBody));

    // Đăng xuất
    const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Origin": baseUrl, Cookie: cookie },
    });
    assert(logoutRes.status === 200, "Đăng xuất thành công qua /api/auth/logout", `Status: ${logoutRes.status}`);

    // Kiểm tra lại /api/auth/me sau khi đăng xuất
    const meAfterLogout = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: cookie },
    });
    assert(meAfterLogout.status === 401, "Phiên cũ đã bị hủy sau khi đăng xuất (/api/auth/me -> 401)", `Status: ${meAfterLogout.status}`);
  }

  console.log("\n================ KẾT QUẢ TỔNG HỢP ================");
  console.log(`Số bài kiểm tra vượt qua (Passed): ${passedCount}`);
  console.log(`Số bài kiểm tra thất bại  (Failed): ${failedCount}`);
  if (failedCount === 0) {
    console.log("✓ TẤT CẢ CÁC BÀI TEST ĐÃ THÀNH CÔNG RỰC RỠ!");
  } else {
    console.error("✗ Có bài kiểm tra không thành công.");
  }
}

runTests().catch(console.error);
