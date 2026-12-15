<?php
declare(strict_types=1);

// Read-only local rental monitor. Run from the project folder with:
// C:\xampp\php\php.exe -S 127.0.0.1:8081 monitor.php

function loadProjectEnv(string $file): array
{
    $values = [];
    if (!is_readable($file)) return $values;
    foreach (file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $line) {
        $line = trim($line);
        if ($line === '' || str_starts_with($line, '#')) continue;
        if (!preg_match('/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/', $line, $match)) continue;
        $value = trim($match[2]);
        if (strlen($value) >= 2 && (($value[0] === '"' && str_ends_with($value, '"')) || ($value[0] === "'" && str_ends_with($value, "'")))) {
            $value = substr($value, 1, -1);
        }
        $values[$match[1]] = $value;
    }
    return $values;
}

function setting(array $env, string $key, string $fallback): string
{
    $processValue = getenv($key);
    return $processValue !== false ? $processValue : ($env[$key] ?? $fallback);
}

function h(mixed $value): string
{
    return htmlspecialchars((string)$value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function page(string $title, string $content, int $status = 200): void
{
    http_response_code($status);
    header('Content-Type: text/html; charset=utf-8');
    header('Cache-Control: no-store');
    echo '<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">';
    echo '<meta http-equiv="refresh" content="30"><title>' . h($title) . ' · PlayCloud</title>';
    echo '<style>
      *{box-sizing:border-box}body{margin:0;background:#f1f5f9;color:#172033;font:15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
      main{max-width:1100px;margin:36px auto;padding:0 18px}.panel{background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:24px;box-shadow:0 8px 28px #0f172a0a}
      h1{margin:0 0 5px;font-size:26px}.muted{color:#64748b}.top{display:flex;justify-content:space-between;gap:18px;align-items:center;margin-bottom:20px}
      .count{padding:9px 13px;border-radius:999px;background:#dcfce7;color:#166534;font-weight:700;white-space:nowrap}.empty{margin-top:18px;padding:28px;text-align:center;background:#f8fafc;border-radius:12px;color:#64748b}
      .table-wrap{overflow:auto;margin-top:20px}table{width:100%;border-collapse:collapse;min-width:760px}th,td{text-align:left;padding:13px 12px;border-bottom:1px solid #e2e8f0}th{font-size:12px;text-transform:uppercase;letter-spacing:.04em;color:#64748b}
      .running{color:#166534;font-weight:700}.note{margin-top:20px;padding:13px 15px;background:#fff7ed;color:#9a3412;border-radius:10px;font-size:13px}
      .error{padding:16px;background:#fef2f2;border-radius:10px;color:#991b1b;white-space:pre-wrap}
      @media(max-width:600px){main{margin:18px auto}.panel{padding:17px}.top{align-items:flex-start;flex-direction:column}}
    </style></head><body><main><section class="panel"><div class="top"><div><h1>' . h($title) . '</h1><div class="muted">Tự làm mới sau mỗi 30 giây · chỉ tài khoản Admin</div></div></div>' . $content . '</section></main></body></html>';
    exit;
}

date_default_timezone_set('Asia/Bangkok');
$env = loadProjectEnv(__DIR__ . DIRECTORY_SEPARATOR . '.env');
$token = $_COOKIE['playcloud_session'] ?? '';
if (!is_string($token) || $token === '') {
    page('Theo dõi phiên thuê', '<div class="count">Chưa đăng nhập</div><div class="empty">Hãy đăng nhập Admin trên http://localhost:3000 trước, sau đó mở lại trang theo dõi.</div>', 401);
}

$host = setting($env, 'DB_HOST', '127.0.0.1');
$port = setting($env, 'DB_PORT', '3306');
$database = setting($env, 'DB_NAME', 'playcloud');
$username = setting($env, 'DB_USER', 'root');
$password = setting($env, 'DB_PASSWORD', '');

try {
    $pdo = new PDO(
        "mysql:host={$host};port={$port};dbname={$database};charset=utf8mb4",
        $username,
        $password,
        [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]
    );

    $now = (int) floor(microtime(true) * 1000);
    $auth = $pdo->prepare("SELECT users.id FROM sessions JOIN users ON users.id = sessions.user_id WHERE sessions.token_hash = ? AND sessions.expires_at > ? AND users.role = 'admin' AND users.status = 'approved' LIMIT 1");
    $auth->execute([hash('sha256', $token), $now]);
    if (!$auth->fetch()) {
        page('Theo dõi phiên thuê', '<div class="count">Không có quyền</div><div class="empty">Phiên đăng nhập Admin không hợp lệ hoặc đã hết hạn. Hãy đăng nhập lại tại http://localhost:3000.</div>', 403);
    }

    $query = $pdo->prepare("SELECT config_title, node_name, mode, duration, amount, starts_at, ends_at, users.name AS renter_name FROM payment_orders JOIN users ON users.id = payment_orders.user_id WHERE payment_orders.status = 'approved' AND payment_orders.starts_at <= ? AND payment_orders.ends_at > ? ORDER BY payment_orders.ends_at ASC");
    $query->execute([$now, $now]);
    $rentals = $query->fetchAll();

    $content = '<div class="count">' . count($rentals) . ' phiên đang hoạt động</div>';
    if (!$rentals) {
        $content .= '<div class="empty">Hiện không có phiên thuê nào trong thời hạn hoạt động.</div>';
    } else {
        $content .= '<div class="table-wrap"><table><thead><tr><th>Người thuê</th><th>Cấu hình máy</th><th>Máy chủ</th><th>Thời lượng</th><th>Bắt đầu</th><th>Kết thúc</th><th>Trạng thái</th></tr></thead><tbody>';
        foreach ($rentals as $rental) {
            $mode = $rental['mode'] === 'minute' ? 'phút' : ($rental['mode'] === 'month' ? 'tháng' : 'giờ');
            $start = date('d/m/Y H:i:s', (int) floor((int)$rental['starts_at'] / 1000));
            $end = date('d/m/Y H:i:s', (int) floor((int)$rental['ends_at'] / 1000));
            $content .= '<tr><td>' . h($rental['renter_name']) . '</td><td>' . h($rental['config_title']) . '</td><td>' . h($rental['node_name']) . '</td><td>' . h($rental['duration'] . ' ' . $mode) . '</td><td>' . h($start) . '</td><td>' . h($end) . '</td><td class="running">Đang thuê</td></tr>';
        }
        $content .= '</tbody></table></div>';
    }
    $content .= '<div class="note">Trang này theo dõi phiên thuê đã được xác nhận trong PlayCloud. Hệ thống hiện chưa kết nối nhà cung cấp để khởi động hoặc kiểm tra trạng thái máy ảo thực tế.</div>';
    page('Theo dõi phiên thuê', $content);
} catch (Throwable $error) {
    // Keep database credentials and connection details out of the page.
    page('Theo dõi phiên thuê', '<div class="error">Không kết nối được MySQL hoặc PHP chưa bật PDO MySQL. Kiểm tra MySQL trong XAMPP và cấu hình DB trong .env.</div>', 500);
}
