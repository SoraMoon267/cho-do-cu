# PlayCloud — Cloud gaming

PlayCloud là ứng dụng web Node.js/Express cho thuê PC gaming từ xa. MySQL/MariaDB của XAMPP lưu tài khoản, phiên đăng nhập, đơn thuê và ticket; giao diện khách vẫn cho phép xem cấu hình và kiểm tra mạng.

## Luồng tài khoản và thuê

1. Khách xem cấu hình, giá, game cài sẵn và speedtest mà không cần đăng nhập.
2. Người dùng đăng ký tên, email, mật khẩu. Tài khoản người thuê được lưu trong MySQL/MariaDB, kích hoạt ngay và đăng nhập được luôn; không cần Admin hoặc Staff duyệt.
3. Người thuê chọn cấu hình, node và thời lượng. Có thể chọn gói treo nhanh 2, 5, 10, 20, 30, 40 hoặc 60 phút; hệ thống tính phí theo đơn giá giờ và làm tròn lên đến đồng kế tiếp. Gói giờ/tháng hiện có vẫn hoạt động.
4. Người thuê chuyển khoản theo QR Vietcombank, đúng số tiền và nội dung chuyển khoản của đơn, sau đó bấm “Tôi đã chuyển khoản · Báo hoàn thành”. Chỉ các đơn đã được renter báo thanh toán mới xuất hiện trong hàng đợi đối soát.
5. Sau khi kiểm tra tiền đã vào, Admin hoặc Staff xác nhận đơn trong console. Thời gian thuê chỉ bắt đầu từ lúc xác nhận; gia hạn cũng tạo đơn thanh toán mới. Đây là xác nhận thủ công, chưa tự động kết nối sao kê ngân hàng.

## Cài đặt và chạy

1. Cài Node.js 18+.
2. Cài XAMPP, khởi động dịch vụ **MySQL** trong XAMPP Control Panel, rồi tạo database `playcloud` trong phpMyAdmin (hoặc chạy câu lệnh sau):

```sql
CREATE DATABASE playcloud CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

3. Cài dependency và tạo cấu hình riêng:

```powershell
npm install
if (!(Test-Path .env)) { Copy-Item .env.example .env }
```

4. Sửa `.env`: cấu hình `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD` theo XAMPP; đặt mật khẩu riêng tối thiểu 12 ký tự cho `ADMIN_PASSWORD` và `STAFF_PASSWORD`. Hai tài khoản sẽ được tạo lần đầu máy chủ khởi động:
   - `ngtuanhuy18@gmail.com` — Admin.
   - `tuanhuy26720523@gmail.com` — Staff.

   Đặt `PUBLIC_ORIGIN` bằng origin website và `BANK_QR_IMAGE_URL` bằng URL HTTPS của QR nhận tiền. Để bật trợ lý Gemini, tạo API key trong Google AI Studio rồi chạy `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\configure-gemini.ps1`; nhập key tại lời nhắc ẩn để lưu vào `.env` mà không hiện ra màn hình. Công cụ chỉ chấp nhận key có ký tự ASCII hợp lệ và từ chối ký tự bị lỗi khi sao chép. Có thể đổi model qua `GEMINI_MODEL` (mặc định `gemini-2.5-flash`). API key chỉ được dùng ở máy chủ và không được đưa lên Git hoặc gửi qua chat. Không gửi mật khẩu qua chat. Khi đã tạo tài khoản, đổi các giá trị mật khẩu trong `.env` không tự đặt lại mật khẩu đang lưu.
5. Chạy ứng dụng:

```powershell
npm start
```

### Theo dõi phiên thuê bằng PHP

Trang [monitor.php](monitor.php) chỉ đọc các phiên đã được xác nhận và còn trong thời hạn thuê. Để chạy bằng PHP của XAMPP, mở PowerShell tại thư mục dự án và chạy:

```powershell
C:\xampp\php\php.exe -S 127.0.0.1:8081 monitor.php
```

Mở `http://localhost:8081` sau khi đăng nhập Admin tại `http://localhost:3000`. Trang tự làm mới mỗi 30 giây và chỉ cho Admin đã đăng nhập xem. Trang này theo dõi phiên thuê trong database; ứng dụng chưa kết nối API để khởi động máy ảo thật.

6. Mở địa chỉ trong `PUBLIC_ORIGIN`. Ứng dụng Node.js chạy tại cổng `PORT` (mặc định `3000`); XAMPP chỉ cung cấp MySQL/MariaDB, không cần đưa mã Node.js vào thư mục `htdocs`.

Ở cấu hình XAMPP mặc định trên máy cá nhân, MySQL thường dùng `127.0.0.1:3306`, user `root`, mật khẩu trống. Đây chỉ là mặc định môi trường local; khi triển khai thật hãy tạo user database riêng có mật khẩu và chỉ cấp quyền trên database `playcloud`. Sao lưu database bằng phpMyAdmin hoặc `mysqldump`.

Cấu hình này khởi tạo database MySQL mới, không tự nhập lại dữ liệu từ file SQLite cũ. Hai tài khoản vận hành mới dùng mật khẩu đặt trong `.env`. Các tài khoản renter cũ đang ở trạng thái chờ duyệt sẽ được kích hoạt tự động khi server khởi động.

## Tính năng hiện có

- Đăng ký, đăng nhập và role Admin/Staff/renter do máy chủ kiểm tra; mật khẩu được băm bằng scrypt, session dùng cookie HttpOnly.
- Admin tạo/vô hiệu hóa tài khoản Staff, theo dõi hiệu suất xử lý ticket và khóa renter vi phạm.
- Staff đối soát đơn chuyển khoản và nhận/xử lý ticket. Staff không thể tạo nhân viên, chỉnh giá, hoàn tiền hoặc thực hiện tác vụ chỉ dành cho Admin.
- Ticket hỗ trợ của renter (bao gồm khiếu nại giao dịch) được lưu trên máy chủ; trạng thái, người nhận và lịch sử xử lý được ghi nhận để theo dõi hoạt động nhân viên.
- Trợ lý Gemini hỗ trợ khách và renter về cấu hình, giá, kết nối, thanh toán và cách dùng; QTV có thể hỏi phân tích doanh thu gộp đã xác nhận, các khoản chờ đối soát, đơn thuê đang chạy, ticket và xin ý tưởng vận hành. Nội dung hội thoại được gửi tới Google Gemini; dữ liệu quản trị gửi kèm chỉ là số liệu tổng hợp phía máy chủ, không gồm thông tin cá nhân. Giới hạn 20 câu hỏi mỗi IP trong 15 phút.
- Giá thuê được tính ở server; trạng thái và thời gian phiên đã xác nhận lưu trong MySQL/MariaDB. Dashboard cảnh báo trước 10 phút (gói giờ) hoặc 24 giờ (gói tháng).
- Gói treo nhanh tính theo phút với các mốc 2/5/10/20/30/40/60; giá phút tỷ lệ với giá giờ, 60 phút bằng đúng giá một giờ.
- Renter có phiên thuê còn hạn có thể mở phòng máy mô phỏng từ dashboard; có game ghép 3 Gem Match chơi được và trình soạn ghi chú tự lưu trên trình duyệt. Đây là ứng dụng chạy cục bộ trong trình duyệt, chưa phải CH Play hay máy cloud thật.
- Cấu hình, giá và ID sản phẩm thuê được xác thực phía server; QR và mã chuyển khoản hiển thị cho người thuê.
- Speedtest ping/tải dữ liệu tới server PlayCloud.

## Giới hạn cần biết

- Chuyển khoản được Admin đối soát thủ công; chưa có webhook/sao kê ngân hàng tự động.
- Báo cáo của trợ lý dựa trên các đơn được xác nhận trong cơ sở dữ liệu, là doanh thu gộp ghi nhận chứ không phải lợi nhuận hoặc đối soát ngân hàng tự động. Chưa lưu chi phí hạ tầng nên không thể tính lợi nhuận thực; quản lý hoàn tiền, bảng giá trực tiếp, node vật lý, reset máy và telemetry/AI abuse detection chưa được kết nối. Các mục inventory và biểu đồ đang hiển thị là dữ liệu minh họa.
- Chưa có cấp phát máy ảo, kết nối WebRTC/stream game, gateway RDP/VNC hoặc cơ chế khóa máy vật lý khi hết hạn. Phòng máy vẫn là giao diện mô phỏng; game ghép 3 và ghi chú chỉ chạy/lưu cục bộ trên trình duyệt, không điều khiển hạ tầng gaming thật.
- Cloud Drive và yêu cầu cài game vẫn là chức năng minh họa lưu cục bộ; telemetry, inventory node và biểu đồ vận hành chưa kết nối dữ liệu hạ tầng thật.
- Cần triển khai sau HTTPS và đặt `NODE_ENV=production`, `PUBLIC_ORIGIN`, `TRUST_PROXY` phù hợp môi trường hosting. Không mở cổng database ra Internet.

## Cấu trúc chính

```text
server.js
db.js
index.html
auth.html
dashboard.html
admin.html
staff.html
session.html
css/style.css
js/auth.js
js/dashboard.js
js/admin.js
js/staff.js
js/session.js
js/store.js
```
