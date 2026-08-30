import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import bcrypt from "bcryptjs";
import Database from "better-sqlite3";
import { config } from "./config.js";
import type { Role, StaffUser } from "./types.js";

export const db = new Database(config.databasePath);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");
db.pragma("synchronous = FULL");

const schema = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('admin','pharmacist','cashier')),
  active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
  must_change_password INTEGER NOT NULL DEFAULT 1 CHECK(must_change_password IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token_hash TEXT NOT NULL UNIQUE,
  user_id INTEGER NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS controlled_approvals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token_hash TEXT NOT NULL UNIQUE,
  cashier_id INTEGER NOT NULL REFERENCES users(id),
  approver_id INTEGER NOT NULL REFERENCES users(id),
  product_ids TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL,
  consumed_at TEXT
);
CREATE TABLE IF NOT EXISTS suppliers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  contact_person TEXT,
  phone TEXT,
  email TEXT,
  address TEXT
);
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  generic_name TEXT,
  category TEXT,
  unit TEXT NOT NULL DEFAULT 'unit',
  unit_price REAL NOT NULL CHECK(unit_price >= 0),
  controlled_substance INTEGER NOT NULL DEFAULT 0 CHECK(controlled_substance IN (0,1)),
  reorder_level INTEGER NOT NULL DEFAULT 10 CHECK(reorder_level >= 0),
  active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS batches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id),
  supplier_id INTEGER REFERENCES suppliers(id),
  batch_no TEXT NOT NULL,
  expiry_date TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK(quantity >= 0),
  cost_price REAL NOT NULL CHECK(cost_price >= 0),
  received_date TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(product_id, batch_no)
);
CREATE TABLE IF NOT EXISTS sales (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  receipt_no TEXT NOT NULL UNIQUE,
  cashier_id INTEGER NOT NULL REFERENCES users(id),
  total_amount REAL NOT NULL CHECK(total_amount >= 0),
  payment_method TEXT NOT NULL CHECK(payment_method IN ('cash','momo','vodafone_cash')),
  amount_paid REAL NOT NULL CHECK(amount_paid >= 0),
  change_given REAL NOT NULL DEFAULT 0 CHECK(change_given >= 0),
  status TEXT NOT NULL DEFAULT 'completed' CHECK(status IN ('completed','voided','refunded')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS sale_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sale_id INTEGER NOT NULL REFERENCES sales(id),
  batch_id INTEGER NOT NULL REFERENCES batches(id),
  product_id INTEGER NOT NULL REFERENCES products(id),
  quantity INTEGER NOT NULL CHECK(quantity > 0),
  unit_price REAL NOT NULL CHECK(unit_price >= 0),
  line_total REAL NOT NULL CHECK(line_total >= 0)
);
CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id),
  action TEXT NOT NULL,
  details TEXT NOT NULL,
  created_at TEXT NOT NULL,
  previous_hash TEXT NOT NULL,
  entry_hash TEXT NOT NULL UNIQUE
);
CREATE INDEX IF NOT EXISTS idx_batches_product_expiry ON batches(product_id, expiry_date);
CREATE INDEX IF NOT EXISTS idx_sales_created_at ON sales(created_at);
CREATE INDEX IF NOT EXISTS idx_sales_receipt_no ON sales(receipt_no);
CREATE INDEX IF NOT EXISTS idx_sessions_token_hash ON sessions(token_hash);
CREATE INDEX IF NOT EXISTS idx_controlled_approvals_token ON controlled_approvals(token_hash);
CREATE TRIGGER IF NOT EXISTS protect_audit_log_updates
BEFORE UPDATE ON audit_logs BEGIN SELECT RAISE(ABORT, 'Audit logs are immutable'); END;
CREATE TRIGGER IF NOT EXISTS protect_audit_log_deletes
BEFORE DELETE ON audit_logs BEGIN SELECT RAISE(ABORT, 'Audit logs are immutable'); END;
`;

export function writeAudit(userId: number | null, action: string, details: Record<string, unknown> = {}) {
  const createdAt = new Date().toISOString();
  const serializedDetails = JSON.stringify(details);
  const last = db.prepare("SELECT entry_hash FROM audit_logs ORDER BY id DESC LIMIT 1").get() as { entry_hash?: string } | undefined;
  const previousHash = last?.entry_hash ?? "GENESIS";
  const payload = [previousHash, userId ?? "SYSTEM", action, serializedDetails, createdAt].join("|");
  const entryHash = crypto.createHmac("sha256", config.auditKey).update(payload).digest("hex");
  const result = db.prepare("INSERT INTO audit_logs (user_id, action, details, created_at, previous_hash, entry_hash) VALUES (?, ?, ?, ?, ?, ?)")
    .run(userId, action, serializedDetails, createdAt, previousHash, entryHash);
  return Number(result.lastInsertRowid);
}

function createFirstRunAdmin() {
  const adminExists = db.prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1").get();
  if (adminExists) return;
  const password = crypto.randomBytes(15).toString("base64url");
  const passwordHash = bcrypt.hashSync(password, 12);
  const result = db.prepare("INSERT INTO users (name, username, password_hash, role, active, must_change_password) VALUES (?, ?, ?, 'admin', 1, 1)")
    .run("Local Administrator", "admin", passwordHash);
  const firstRunPath = path.join(config.dataDirectory, "first-run-admin.txt");
  fs.writeFileSync(firstRunPath, `PharmaFlow first-run credentials\nUsername: admin\nTemporary password: ${password}\n\nSign in locally, change this password immediately, then delete this file.\n`, { encoding: "utf8", mode: 0o600 });
  writeAudit(Number(result.lastInsertRowid), "SYSTEM_INITIALIZED", { firstRunCredentialFile: "data/first-run-admin.txt" });
}

function seedInventory() {
  const productCount = db.prepare("SELECT COUNT(*) AS count FROM products").get() as { count: number };
  if (productCount.count) return;
  const supplier = db.prepare("INSERT INTO suppliers (name, contact_person, phone) VALUES (?, ?, ?)").run("MedSupply Ghana", "Procurement Desk", "+233 20 000 0000");
  const addProduct = db.prepare("INSERT INTO products (name, generic_name, category, unit, unit_price, controlled_substance, reorder_level) VALUES (?, ?, ?, ?, ?, ?, ?)");
  const addBatch = db.prepare("INSERT INTO batches (product_id, supplier_id, batch_no, expiry_date, quantity, cost_price) VALUES (?, ?, ?, ?, ?, ?)");
  const batches = [
    ["Panadol Extra", "Paracetamol 500mg + Caffeine 65mg", "Analgesics", "box", 18.5, 0, 20, [["PND-7642A", "2026-09-28", 12, 10.2], ["PND-7642B", "2026-11-30", 30, 10.8]]],
    ["Amoxicillin 500mg", "Amoxicillin trihydrate", "Antibiotics", "capsule", 3.25, 0, 25, [["AMX-9815", "2026-09-18", 12, 1.7]]],
    ["Coartem 20/120", "Artemether + Lumefantrine", "Antimalarials", "pack", 42, 0, 15, [["CRT-2307", "2027-04-02", 18, 27]]],
    ["Ventolin Inhaler", "Salbutamol 100mcg/dose", "Respiratory", "inhaler", 85, 0, 10, [["VNT-1553", "2026-10-05", 8, 58]]],
    ["Codeine Phosphate", "Codeine phosphate 30mg", "Controlled", "tablet", 7.5, 1, 15, [["CDN-4591", "2027-01-22", 31, 4.1]]],
    ["ORS Sachets", "Oral rehydration salts", "Gastrointestinal", "sachet", 4, 0, 30, [["ORS-8114", "2027-06-12", 64, 1.6]]],
  ] as const;
  const seed = db.transaction(() => {
    for (const [name, generic, category, unit, price, controlled, reorder, productBatches] of batches) {
      const product = addProduct.run(name, generic, category, unit, price, controlled, reorder);
      for (const [batchNo, expiry, quantity, cost] of productBatches) addBatch.run(product.lastInsertRowid, supplier.lastInsertRowid, batchNo, expiry, quantity, cost);
    }
  });
  seed();
  writeAudit(null, "INVENTORY_SEEDED", { productCount: batches.length });
}

export function initializeDatabase() {
  db.exec(schema);
  createFirstRunAdmin();
  seedInventory();
}

export function getSessionUser(token: string): StaffUser | undefined {
  const hash = crypto.createHash("sha256").update(token).digest("hex");
  return db.prepare(`SELECT u.id, u.name, u.username, u.role, u.must_change_password FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > datetime('now') AND u.active = 1`).get(hash) as StaffUser | undefined;
}

export function createSession(user: StaffUser): string {
  const token = crypto.randomBytes(32).toString("base64url");
  const hash = crypto.createHash("sha256").update(token).digest("hex");
  const expiresAt = new Date(Date.now() + config.sessionHours * 3_600_000).toISOString();
  db.prepare("DELETE FROM sessions WHERE expires_at <= datetime('now')").run();
  db.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)").run(hash, user.id, expiresAt);
  return token;
}

export function revokeSession(token: string) {
  const hash = crypto.createHash("sha256").update(token).digest("hex");
  db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(hash);
}

export function requireRole(user: StaffUser, permitted: Role[]) {
  if (!permitted.includes(user.role)) throw new Error("Your role is not authorized for this action.");
}
