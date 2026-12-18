const crypto = require("crypto");
const mysql = require("mysql2/promise");

const dbHost = process.env.DB_HOST || "127.0.0.1";
const isLocalDb = dbHost === "127.0.0.1" || dbHost === "localhost";

const pool = mysql.createPool({
  host: dbHost,
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "playcloud",
  waitForConnections: true,
  connectionLimit: 10,
  charset: "utf8mb4",
  ...(isLocalDb ? {} : { ssl: { rejectUnauthorized: false } }),
});


async function waitForDatabase() {
  const attempts = 10;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      await pool.query("SELECT 1");
      return;
    } catch (error) {
      if (error.code !== "ECONNREFUSED" || attempt === attempts) {
        if (error.code === "ECONNREFUSED") {
          const endpoint = `${process.env.DB_HOST || "127.0.0.1"}:${process.env.DB_PORT || 3306}`;
          const diagnostic = new Error(
            `Không kết nối được MySQL tại ${endpoint} sau ${attempts} lần thử. Hãy bật MySQL trong XAMPP. Nếu MySQL tự tắt khi khởi động, xem C:\\xampp\\mysql\\data\\mysql_error.log; lỗi InnoDB trong log thường cần khôi phục bộ dữ liệu từ bản sao lưu đồng bộ. Chi tiết: ${error.message}`,
            { cause: error },
          );
          diagnostic.code = error.code;
          throw diagnostic;
        }
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }
}

async function all(sql, params = []) {
  const [rows] = await pool.execute(sql, params);
  return rows;
}

async function get(sql, params = []) {
  const rows = await all(sql, params);
  return rows[0];
}

async function run(sql, params = []) {
  const [result] = await pool.execute(sql, params);
  return { changes: result.affectedRows };
}

async function transaction(work) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const tx = {
      all: async (sql, params = []) => {
        const [rows] = await connection.execute(sql, params);
        return rows;
      },
      get: async (sql, params = []) => {
        const [rows] = await connection.execute(sql, params);
        return rows[0];
      },
      run: async (sql, params = []) => {
        const [result] = await connection.execute(sql, params);
        return { changes: result.affectedRows };
      },
    };
    const result = await work(tx);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function initializeDatabase() {
  await waitForDatabase();
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id CHAR(36) PRIMARY KEY,
      name VARCHAR(60) NOT NULL,
      email VARCHAR(254) NOT NULL,
      salt CHAR(32) NOT NULL,
      password_hash CHAR(128) NOT NULL,
      role VARCHAR(16) NOT NULL,
      status VARCHAR(16) NOT NULL,
      created_at BIGINT NOT NULL,
      reviewed_at BIGINT NULL,
      reviewed_by CHAR(36) NULL,
      UNIQUE KEY users_email_unique (email),
      CONSTRAINT users_reviewed_by_fk FOREIGN KEY (reviewed_by) REFERENCES users(id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash CHAR(64) PRIMARY KEY,
      user_id CHAR(36) NOT NULL,
      expires_at BIGINT NOT NULL,
      created_at BIGINT NOT NULL,
      KEY sessions_expiry_idx (expires_at),
      CONSTRAINT sessions_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS payment_orders (
      id CHAR(36) PRIMARY KEY,
      user_id CHAR(36) NOT NULL,
      config_id VARCHAR(64) NOT NULL,
      config_title VARCHAR(120) NOT NULL,
      node VARCHAR(32) NOT NULL,
      node_name VARCHAR(80) NOT NULL,
      mode VARCHAR(8) NOT NULL,
      duration INT NOT NULL,
      amount BIGINT NOT NULL,
      transfer_reference VARCHAR(64) NOT NULL,
      status VARCHAR(16) NOT NULL,
      created_at BIGINT NOT NULL,
      payment_submitted_at BIGINT NULL,
      reviewed_at BIGINT NULL,
      reviewed_by CHAR(36) NULL,
      starts_at BIGINT NULL,
      ends_at BIGINT NULL,
      refund_amount BIGINT NOT NULL DEFAULT 0,
      refund_status VARCHAR(16) NOT NULL DEFAULT 'none',
      rejection_note VARCHAR(300) NULL,
      pending_user_id CHAR(36) GENERATED ALWAYS AS (
        CASE WHEN status = 'pending' THEN user_id ELSE NULL END
      ) STORED,
      UNIQUE KEY payment_orders_reference_unique (transfer_reference),
      UNIQUE KEY one_pending_order_per_user_unique (pending_user_id),
      KEY payment_orders_user_idx (user_id, created_at),
      KEY payment_orders_status_idx (status, created_at),
      CONSTRAINT payment_orders_user_fk FOREIGN KEY (user_id) REFERENCES users(id),
      CONSTRAINT payment_orders_reviewer_fk FOREIGN KEY (reviewed_by) REFERENCES users(id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  const refundColumns = await all(`
    SELECT column_name FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'payment_orders'
      AND column_name IN ('refund_amount', 'refund_status')
  `);
 const existingRefundColumns = new Set(
  refundColumns.map((column) => column.column_name || column.COLUMN_NAME),
);

  if (!existingRefundColumns.has('refund_amount')) {
    await pool.query("ALTER TABLE payment_orders ADD COLUMN refund_amount BIGINT NOT NULL DEFAULT 0 AFTER ends_at");
  }
  if (!existingRefundColumns.has('refund_status')) {
    await pool.query("ALTER TABLE payment_orders ADD COLUMN refund_status VARCHAR(16) NOT NULL DEFAULT 'none' AFTER refund_amount");
  }
  const paymentSubmissionColumn = await get(`
    SELECT COUNT(*) AS column_count
    FROM information_schema.columns
    WHERE table_schema = DATABASE()
      AND table_name = 'payment_orders'
      AND column_name = 'payment_submitted_at'
  `);
  if (Number(paymentSubmissionColumn.column_count) === 0) {
    await pool.query("ALTER TABLE payment_orders ADD COLUMN payment_submitted_at BIGINT NULL AFTER created_at");
    await run(`
      UPDATE payment_orders SET payment_submitted_at = created_at
      WHERE status = 'pending'
    `);
  }
  await pool.query(`
    CREATE TABLE IF NOT EXISTS support_tickets (
      id CHAR(36) PRIMARY KEY,
      user_id CHAR(36) NOT NULL,
      category VARCHAR(16) NOT NULL,
      details TEXT NOT NULL,
      status VARCHAR(16) NOT NULL,
      assigned_to CHAR(36) NULL,
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL,
      resolved_at BIGINT NULL,
      KEY support_tickets_status_idx (status, updated_at),
      KEY support_tickets_user_idx (user_id, created_at),
      CONSTRAINT support_tickets_user_fk FOREIGN KEY (user_id) REFERENCES users(id),
      CONSTRAINT support_tickets_assigned_fk FOREIGN KEY (assigned_to) REFERENCES users(id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS support_ticket_activity (
      id CHAR(36) PRIMARY KEY,
      ticket_id CHAR(36) NOT NULL,
      actor_id CHAR(36) NOT NULL,
      action VARCHAR(24) NOT NULL,
      note VARCHAR(500) NOT NULL DEFAULT '',
      created_at BIGINT NOT NULL,
      KEY support_ticket_activity_ticket_idx (ticket_id, created_at),
      CONSTRAINT support_ticket_activity_ticket_fk FOREIGN KEY (ticket_id)
        REFERENCES support_tickets(id) ON DELETE CASCADE,
      CONSTRAINT support_ticket_activity_actor_fk FOREIGN KEY (actor_id) REFERENCES users(id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS pc_configurations (
      id VARCHAR(64) PRIMARY KEY,
      title VARCHAR(120) NOT NULL,
      category VARCHAR(32) NOT NULL,
      status VARCHAR(20) NOT NULL DEFAULT 'ready',
      hourly_price INT NOT NULL,
      daily_price INT NOT NULL,
      cpu VARCHAR(100) NOT NULL,
      gpu VARCHAR(100) NOT NULL,
      ram VARCHAR(50) NOT NULL,
      storage VARCHAR(80) NOT NULL,
      games JSON NULL,
      fps_benchmarks JSON NULL,
      location VARCHAR(100) NOT NULL DEFAULT 'Singapore · 22 ms',
      description TEXT NULL,
      badge VARCHAR(50) NULL,
      created_at BIGINT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await seedConfigurationsIfEmpty();

  await run("UPDATE users SET status = 'approved' WHERE role = 'renter' AND status = 'pending'");

  const adminEmail = normalizeEmail(process.env.ADMIN_EMAIL || "ngtuanhuy18@gmail.com");
  const staffEmail = normalizeEmail(process.env.STAFF_EMAIL || "tuanhuy26720523@gmail.com");
  const adminPassword = String(process.env.ADMIN_PASSWORD || "");
  const staffPassword = String(process.env.STAFF_PASSWORD || "");
  if (!isValidEmail(adminEmail) || !isValidEmail(staffEmail) || adminEmail === staffEmail) {
    throw new Error("ADMIN_EMAIL và STAFF_EMAIL phải là hai email hợp lệ và khác nhau.");
  }
  if (adminPassword.length < 12 || staffPassword.length < 12) {
    throw new Error("ADMIN_PASSWORD và STAFF_PASSWORD phải được đặt riêng, mỗi mật khẩu tối thiểu 12 ký tự.");
  }

  await provisionPrivilegedUser({
    email: adminEmail,
    name: "PlayCloud Admin",
    role: "admin",
    password: adminPassword,
  });
  await provisionPrivilegedUser({
    email: staffEmail,
    name: "PlayCloud Staff",
    role: "staff",
    password: staffPassword,
  });
}

async function provisionPrivilegedUser({ email, name, role, password }) {
  const existing = await get("SELECT id, role, status, salt, password_hash FROM users WHERE email = ?", [email]);
  if (existing) {
    const { passwordHash: testHash } = hashPassword(password, Buffer.from(existing.salt, "hex"));
    const isPasswordDifferent = testHash !== existing.password_hash;
    const isRoleDifferent = existing.role !== role;

    if (isPasswordDifferent || isRoleDifferent) {
      await transaction(async (tx) => {
        if (isPasswordDifferent) {
          const { salt: newSalt, passwordHash: newHash } = hashPassword(password);
          await tx.run("UPDATE users SET role = ?, status = 'approved', salt = ?, password_hash = ? WHERE id = ?", [role, newSalt, newHash, existing.id]);
        } else {
          await tx.run("UPDATE users SET role = ?, status = 'approved' WHERE id = ?", [role, existing.id]);
        }
        await tx.run("DELETE FROM sessions WHERE user_id = ?", [existing.id]);
      });
    }
    return;
  }

  const { salt, passwordHash } = hashPassword(password);
  await run(`
    INSERT INTO users (id, name, email, salt, password_hash, role, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 'approved', ?)
  `, [crypto.randomUUID(), name, email, salt, passwordHash, role, Date.now()]);
}

function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function hashPassword(password, salt = crypto.randomBytes(16)) {
  const hash = crypto.scryptSync(password, salt, 64);
  return {
    salt: salt.toString("hex"),
    passwordHash: hash.toString("hex"),
  };
}

async function seedConfigurationsIfEmpty() {
  const countRow = await get("SELECT COUNT(*) AS count FROM pc_configurations");
  if (Number(countRow.count) > 0) return;

  const initialConfigs = [
    {
      id: "cloud-rtx-3060",
      title: "Cloud Starter · RTX 3060",
      category: "phothong",
      status: "ready",
      hourly_price: 7000,
      daily_price: 119000,
      cpu: "AMD Ryzen 5 5600X",
      gpu: "NVIDIA GeForce RTX 3060",
      ram: "16 GB DDR4",
      storage: "500 GB NVMe SSD",
      games: JSON.stringify(["Valorant", "League of Legends", "Counter-Strike 2", "Dota 2"]),
      fps_benchmarks: JSON.stringify([
        { game: "Valorant", fps: "280+ FPS", setting: "1080p High" },
        { game: "Counter-Strike 2", fps: "165+ FPS", setting: "1080p Medium" },
        { game: "League of Legends", fps: "240+ FPS", setting: "1080p Ultra" },
      ]),
      location: "Singapore · 25 ms",
      description: "RTX 3060 · Ryzen 5 5600X · RAM 16 GB · SSD NVMe 500 GB. Chơi game Full HD mượt mà, phù hợp Valorant, League of Legends, CS2 và nhiều tựa game phổ biến.",
      badge: "Tiết kiệm",
    },
    {
      id: "cloud-rtx-4060",
      title: "Cloud Starter · RTX 4060",
      category: "phothong",
      status: "ready",
      hourly_price: 8000,
      daily_price: 136000,
      cpu: "Intel Core i5-13400F",
      gpu: "NVIDIA GeForce RTX 4060",
      ram: "16 GB DDR5",
      storage: "500 GB NVMe SSD",
      games: JSON.stringify(["Valorant", "League of Legends", "Genshin Impact", "Counter-Strike 2"]),
      fps_benchmarks: JSON.stringify([
        { game: "Genshin Impact", fps: "60 FPS (Max)", setting: "1080p High" },
        { game: "Counter-Strike 2", fps: "210+ FPS", setting: "1080p High" },
        { game: "Valorant", fps: "320+ FPS", setting: "1080p High" },
      ]),
      location: "Singapore · 27 ms",
      description: "RTX 4060 · Intel Core i5-13400F · RAM 16 GB · SSD NVMe 500 GB. Máy mới, tiết kiệm chi phí để chiến game Full HD.",
      badge: "Thế hệ mới",
    },
    {
      id: "cloud-rtx-4070",
      title: "Cloud Pro · RTX 4070",
      category: "caocap",
      status: "ready",
      hourly_price: 12000,
      daily_price: 204000,
      cpu: "AMD Ryzen 7 7800X3D",
      gpu: "NVIDIA GeForce RTX 4070",
      ram: "32 GB DDR5",
      storage: "1 TB NVMe SSD",
      games: JSON.stringify(["Cyberpunk 2077", "Elden Ring", "Black Myth: Wukong", "Valorant"]),
      fps_benchmarks: JSON.stringify([
        { game: "Black Myth: Wukong", fps: "90+ FPS", setting: "1440p DLSS" },
        { game: "Cyberpunk 2077", fps: "85+ FPS", setting: "1440p Ultra RT" },
        { game: "Elden Ring", fps: "60 FPS (Max)", setting: "1440p Max" },
      ]),
      location: "Singapore · 22 ms",
      description: "RTX 4070 · Ryzen 7 7800X3D · RAM 32 GB · SSD NVMe 1 TB. Cấu hình cân bằng cho game AAA ở 1440p, stream và đa nhiệm.",
      badge: "Phổ biến nhất",
    },
    {
      id: "cloud-rtx-3080",
      title: "Cloud Pro · RTX 3080",
      category: "caocap",
      status: "ready",
      hourly_price: 10000,
      daily_price: 170000,
      cpu: "Intel Core i7-12700K",
      gpu: "NVIDIA GeForce RTX 3080",
      ram: "32 GB DDR4",
      storage: "1 TB NVMe SSD",
      games: JSON.stringify(["Apex Legends", "Counter-Strike 2", "Forza Horizon 5", "Dota 2"]),
      fps_benchmarks: JSON.stringify([
        { game: "Apex Legends", fps: "144+ FPS", setting: "1440p High" },
        { game: "Forza Horizon 5", fps: "100+ FPS", setting: "1440p Ultra" },
        { game: "Counter-Strike 2", fps: "240+ FPS", setting: "1440p High" },
      ]),
      location: "Singapore · 24 ms",
      description: "RTX 3080 · Intel Core i7-12700K · RAM 32 GB · SSD NVMe 1 TB. Chơi game 1440p tốc độ cao, có thể cài launcher và game của bạn.",
      badge: "Hiệu năng cao",
    },
    {
      id: "cloud-rtx-4080",
      title: "Cloud Ultra · RTX 4080",
      category: "sieucap",
      status: "ready",
      hourly_price: 18000,
      daily_price: 306000,
      cpu: "Intel Core i9-13900K",
      gpu: "NVIDIA GeForce RTX 4080",
      ram: "64 GB DDR5",
      storage: "2 TB NVMe SSD",
      games: JSON.stringify(["Cyberpunk 2077", "Forza Horizon 5", "Elden Ring", "Black Myth: Wukong"]),
      fps_benchmarks: JSON.stringify([
        { game: "Black Myth: Wukong", fps: "115+ FPS", setting: "4K DLSS Quality" },
        { game: "Cyberpunk 2077", fps: "95+ FPS", setting: "4K Ultra RT" },
        { game: "Forza Horizon 5", fps: "120+ FPS", setting: "4K Extreme" },
      ]),
      location: "Singapore · 21 ms",
      description: "RTX 4080 · Intel Core i9-13900K · RAM 64 GB · SSD NVMe 2 TB. Trải nghiệm game AAA 4K và ray tracing với độ trễ thấp.",
      badge: "Cực mạnh",
    },
    {
      id: "cloud-rtx-4090",
      title: "Cloud Ultra · RTX 4090",
      category: "sieucap",
      status: "ready",
      hourly_price: 22000,
      daily_price: 374000,
      cpu: "AMD Ryzen 9 7950X3D",
      gpu: "NVIDIA GeForce RTX 4090",
      ram: "64 GB DDR5",
      storage: "2 TB NVMe SSD",
      games: JSON.stringify(["Cyberpunk 2077", "Black Myth: Wukong", "Forza Horizon 5", "Elden Ring"]),
      fps_benchmarks: JSON.stringify([
        { game: "Black Myth: Wukong", fps: "135+ FPS", setting: "4K Cinematic" },
        { game: "Cyberpunk 2077", fps: "115+ FPS", setting: "4K Overdrive RT" },
        { game: "Forza Horizon 5", fps: "140+ FPS", setting: "4K Extreme" },
      ]),
      location: "Singapore · 20 ms",
      description: "RTX 4090 · Ryzen 9 7950X3D · RAM 64 GB · SSD NVMe 2 TB. Hiệu năng tối đa cho 4K, ray tracing, dựng hình và stream chất lượng cao.",
      badge: "Trùm cuối",
    },
  ];

  const now = Date.now();
  for (const cfg of initialConfigs) {
    await run(`
      INSERT INTO pc_configurations (
        id, title, category, status, hourly_price, daily_price,
        cpu, gpu, ram, storage, games, fps_benchmarks, location, description, badge, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      cfg.id, cfg.title, cfg.category, cfg.status, cfg.hourly_price, cfg.daily_price,
      cfg.cpu, cfg.gpu, cfg.ram, cfg.storage, cfg.games, cfg.fps_benchmarks, cfg.location, cfg.description, cfg.badge, now
    ]);
  }
}

module.exports = {
  all,
  get,
  hashPassword,
  initializeDatabase,
  normalizeEmail,
  run,
  transaction,
};
