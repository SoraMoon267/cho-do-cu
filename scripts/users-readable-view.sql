-- Chạy trong phpMyAdmin sau khi chọn database PlayCloud.
-- View này chỉ hiển thị thông tin tài khoản dễ đọc; không tiết lộ mã băm mật khẩu,
-- salt hoặc UUID nội bộ.
CREATE OR REPLACE VIEW users_vietnamese AS
SELECT
  users.name AS `Tên người dùng`,
  users.email AS `Email`,
  CASE users.role
    WHEN 'renter' THEN 'Người thuê'
    WHEN 'staff' THEN 'Nhân viên'
    WHEN 'admin' THEN 'Quản trị viên'
    ELSE 'Khác'
  END AS `Loại tài khoản`,
  CASE users.status
    WHEN 'approved' THEN 'Đang hoạt động'
    WHEN 'pending' THEN 'Chờ duyệt'
    WHEN 'rejected' THEN 'Đã từ chối'
    WHEN 'banned' THEN 'Đã khóa'
    ELSE 'Khác'
  END AS `Trạng thái`,
  DATE_FORMAT(FROM_UNIXTIME(users.created_at / 1000), '%d/%m/%Y %H:%i:%s') AS `Ngày đăng ký`,
  CASE
    WHEN users.reviewed_at IS NULL THEN 'Chưa duyệt'
    ELSE DATE_FORMAT(FROM_UNIXTIME(users.reviewed_at / 1000), '%d/%m/%Y %H:%i:%s')
  END AS `Ngày duyệt`,
  COALESCE(reviewer.name, 'Chưa có') AS `Người duyệt`,
  'Đã mã hóa, không thể xem lại' AS `Mật khẩu`
FROM users
LEFT JOIN users AS reviewer ON reviewer.id = users.reviewed_by;
