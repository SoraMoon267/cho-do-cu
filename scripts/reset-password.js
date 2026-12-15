// scripts/reset-password.js
// Reset password for any user account in the PlayCloud database.
// Usage: node scripts/reset-password.js <email> <new-password>

require("dotenv").config();
const { get, run, hashPassword, normalizeEmail } = require("../db");

async function main() {
  const args = process.argv.slice(2);
  if (args.length < 2) {
    console.error("Cách dùng: node scripts/reset-password.js <email> <mật_khẩu_mới>");
    console.error("Ví dụ: node scripts/reset-password.js nguyentuanhuy8013luyen@gmail.com 000123456789");
    process.exit(1);
  }

  const email = normalizeEmail(args[0]);
  const newPassword = String(args[1]);

  if (newPassword.length < 8) {
    console.error("Lỗi: Mật khẩu mới phải có tối thiểu 8 ký tự.");
    process.exit(1);
  }

  const user = await get("SELECT id, name, email, role, status FROM users WHERE email = ?", [email]);
  if (!user) {
    console.error(`Lỗi: Không tìm thấy người dùng có email: ${email}`);
    process.exit(1);
  }

  const { salt, passwordHash } = hashPassword(newPassword);
  await run("UPDATE users SET salt = ?, password_hash = ? WHERE id = ?", [salt, passwordHash, user.id]);
  await run("DELETE FROM sessions WHERE user_id = ?", [user.id]);

  console.log(`✓ Đặt lại mật khẩu thành công cho tài khoản:`);
  console.log(`  - Họ tên: ${user.name}`);
  console.log(`  - Email:  ${user.email}`);
  console.log(`  - Vai trò: ${user.role}`);
  console.log(`  - Mật khẩu mới đã được cập nhật và các phiên đăng nhập cũ đã được xóa.`);
  process.exit(0);
}

main().catch((err) => {
  console.error("Lỗi:", err);
  process.exit(1);
});
