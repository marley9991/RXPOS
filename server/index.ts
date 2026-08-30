import "dotenv/config";
import crypto from "node:crypto";
import path from "node:path";
import bcrypt from "bcryptjs";
import express, { type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { config } from "./config.js";
import { scheduleBackups } from "./backup.js";
import { createSession, db, getSessionUser, initializeDatabase, requireRole, revokeSession, writeAudit } from "./database.js";
import { printThermalReceipt, receiptAsText } from "./printer.js";
import { createSale, getReceipt } from "./sales.js";
import { closeDrawer, getCurrentDrawer, openDrawer, recordDrawerEvent } from "./drawer.js";
import type { StaffUser } from "./types.js";

declare global { namespace Express { interface Request { user?: StaffUser; sessionToken?: string; } } }

initializeDatabase();
scheduleBackups();
const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "100kb" }));
app.use((req, res, next) => { res.setHeader("Cache-Control", "no-store"); next(); });

function parseCookies(header: string | undefined): Record<string, string> {
  return Object.fromEntries((header ?? "").split(";").filter(Boolean).map((part) => { const [key, ...rest] = part.trim().split("="); return [key, decodeURIComponent(rest.join("="))]; }));
}
function tokenFromRequest(req: Request) { return parseCookies(req.headers.cookie).pharmaflow_session ?? req.header("X-PharmaFlow-Session") ?? ""; }
function auth(req: Request, res: Response, next: NextFunction) {
  const token = tokenFromRequest(req);
  const user = token ? getSessionUser(token) : undefined;
  if (!user) return res.status(401).json({ error: "Authentication is required." });
  req.user = user; req.sessionToken = token; next();
}
function only(roles: StaffUser["role"][]) { return (req: Request, res: Response, next: NextFunction) => { try { requireRole(req.user!, roles); next(); } catch (error) { res.status(403).json({ error: error instanceof Error ? error.message : "Forbidden" }); } }; }
function asyncRoute(handler: (req: Request, res: Response) => unknown) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(handler(req, res)).catch((error) => {
      if (error instanceof z.ZodError) return res.status(400).json({ error: error.issues.map((issue) => issue.message).join(" ") });
      if (error instanceof Error) return res.status(400).json({ error: error.message });
      return next(error);
    });
  };
}
function safeUser(user: StaffUser) { return { id: user.id, name: user.name, username: user.username, role: user.role, mustChangePassword: Boolean(user.must_change_password) }; }

app.get("/api/health", (_req, res) => res.json({ status: "ok", mode: "local-only", storage: "sqlite" }));
app.get("/api/drawer/current", auth, asyncRoute((req, res) => res.json(getCurrentDrawer(req.user!))));
app.post("/api/drawer/open", auth, asyncRoute((req, res) => {
  const input = z.object({ openingFloat: z.number().nonnegative() }).parse(req.body);
  res.status(201).json({ drawer: openDrawer(req.user!, input.openingFloat) });
}));
app.post("/api/drawer/events", auth, asyncRoute((req, res) => {
  const input = z.object({ eventType: z.enum(["paid_in", "paid_out", "refund"]), amount: z.number().positive(), paymentMethod: z.string().optional(), reference: z.string().trim().max(80).optional(), note: z.string().trim().max(240).optional() }).parse(req.body);
  if (req.user!.role === "cashier" && input.eventType !== "refund") throw new Error("Only a pharmacist or administrator may record drawer adjustments.");
  res.status(201).json({ event: recordDrawerEvent(req.user!, input) });
}));
app.post("/api/drawer/close", auth, only(["admin", "pharmacist", "cashier"]), asyncRoute((req, res) => {
  const input = z.object({ countedCash: z.number().nonnegative(), notes: z.string().trim().max(240).optional() }).parse(req.body);
  res.json({ report: closeDrawer(req.user!, input.countedCash, input.notes) });
}));
app.get("/api/drawer/z-report", auth, only(["admin", "pharmacist"]), asyncRoute((req, res) => {
  const row = db.prepare("SELECT id, business_date AS businessDate, terminal_id AS terminalId, cashier_id AS cashierId, opened_at AS openedAt, closed_at AS closedAt, opening_float AS openingFloat, counted_cash AS countedCash, expected_cash AS expectedCash, variance, z_report_json AS zReportJson FROM drawer_sessions WHERE business_date = date('now') AND terminal_id = ? AND status = 'closed' ORDER BY id DESC LIMIT 1").get(process.env.PHARMAFLOW_TERMINAL_ID ?? "MAIN-COUNTER") as any;
  res.json({ report: row ? { ...row, details: row.zReportJson ? JSON.parse(row.zReportJson) : null } : null });
}));
app.post("/api/auth/login", asyncRoute(async (req, res) => {
  const input = z.object({ username: z.string().trim().min(1), password: z.string().min(1) }).parse(req.body);
  const user = db.prepare("SELECT id, name, username, password_hash, role, must_change_password FROM users WHERE username = ? AND active = 1").get(input.username) as (StaffUser & { password_hash: string }) | undefined;
  if (!user || !bcrypt.compareSync(input.password, user.password_hash)) { writeAudit(user?.id ?? null, "LOGIN_FAILED", { username: input.username }); return res.status(401).json({ error: "Invalid username or password." }); }
  const token = createSession(user);
  writeAudit(user.id, "USER_LOGIN", { role: user.role });
  res.cookie("pharmaflow_session", token, { httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production", maxAge: config.sessionHours * 3_600_000, path: "/" });
  res.json({ user: safeUser(user) });
}));
app.post("/api/auth/logout", auth, asyncRoute((req, res) => { revokeSession(req.sessionToken!); writeAudit(req.user!.id, "USER_LOGOUT", {}); res.clearCookie("pharmaflow_session", { path: "/" }); res.status(204).end(); }));
app.get("/api/auth/me", auth, (req, res) => res.json({ user: safeUser(req.user!) }));
app.post("/api/auth/change-password", auth, asyncRoute((req, res) => {
  const input = z.object({ currentPassword: z.string().min(8), nextPassword: z.string().min(12).max(128) }).parse(req.body);
  const row = db.prepare("SELECT password_hash FROM users WHERE id = ?").get(req.user!.id) as { password_hash: string };
  if (!bcrypt.compareSync(input.currentPassword, row.password_hash)) return res.status(401).json({ error: "Current password is incorrect." });
  db.prepare("UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?").run(bcrypt.hashSync(input.nextPassword, 12), req.user!.id);
  writeAudit(req.user!.id, "PASSWORD_CHANGED", {});
  res.status(204).end();
}));

app.get("/api/products", auth, asyncRoute((req, res) => {
  const query = String(req.query.q ?? "").trim();
  const rows = db.prepare(`SELECT p.id, p.name, p.generic_name AS genericName, p.category, p.unit, p.unit_price AS price, p.controlled_substance AS controlled, p.reorder_level AS reorder, COALESCE(SUM(CASE WHEN b.expiry_date >= date('now') THEN b.quantity ELSE 0 END), 0) AS stock, MIN(CASE WHEN b.quantity > 0 AND b.expiry_date >= date('now') THEN b.expiry_date END) AS expiry, (SELECT batch_no FROM batches WHERE product_id = p.id AND quantity > 0 AND expiry_date >= date('now') ORDER BY expiry_date, id LIMIT 1) AS batch FROM products p LEFT JOIN batches b ON b.product_id = p.id WHERE p.active = 1 AND (p.name LIKE @query OR COALESCE(p.generic_name,'') LIKE @query OR COALESCE(p.category,'') LIKE @query OR COALESCE(b.batch_no,'') LIKE @query) GROUP BY p.id ORDER BY p.name`).all({ query: `%${query}%` });
  res.json({ products: rows });
}));
app.post("/api/products", auth, only(["admin", "pharmacist"]), asyncRoute((req, res) => {
  const input = z.object({ name: z.string().min(2), genericName: z.string().optional(), category: z.string().optional(), unit: z.string().min(1), price: z.number().nonnegative(), controlled: z.boolean().default(false), reorder: z.number().int().nonnegative() }).parse(req.body);
  const result = db.prepare("INSERT INTO products (name, generic_name, category, unit, unit_price, controlled_substance, reorder_level) VALUES (?, ?, ?, ?, ?, ?, ?)").run(input.name, input.genericName ?? null, input.category ?? null, input.unit, input.price, Number(input.controlled), input.reorder);
  writeAudit(req.user!.id, "PRODUCT_CREATED", { productId: Number(result.lastInsertRowid), name: input.name });
  res.status(201).json({ id: Number(result.lastInsertRowid) });
}));
app.post("/api/batches", auth, only(["admin", "pharmacist"]), asyncRoute((req, res) => {
  const input = z.object({ productId: z.number().int().positive(), supplierId: z.number().int().positive().nullable().optional(), batchNo: z.string().min(2), expiryDate: z.string().date(), quantity: z.number().int().positive(), costPrice: z.number().nonnegative() }).parse(req.body);
  if (input.expiryDate < new Date().toISOString().slice(0, 10)) return res.status(400).json({ error: "Expired stock cannot be received." });
  const result = db.prepare("INSERT INTO batches (product_id, supplier_id, batch_no, expiry_date, quantity, cost_price) VALUES (?, ?, ?, ?, ?, ?)").run(input.productId, input.supplierId ?? null, input.batchNo, input.expiryDate, input.quantity, input.costPrice);
  writeAudit(req.user!.id, "BATCH_RECEIVED", { batchId: Number(result.lastInsertRowid), productId: input.productId, batchNo: input.batchNo, quantity: input.quantity, expiryDate: input.expiryDate });
  res.status(201).json({ id: Number(result.lastInsertRowid) });
}));

app.post("/api/controlled-approvals", auth, asyncRoute((req, res) => {
  const input = z.object({ approverUsername: z.string().trim().min(1), approverPassword: z.string().min(1), productIds: z.array(z.number().int().positive()).min(1) }).parse(req.body);
  const approver = db.prepare("SELECT id, name, password_hash, role FROM users WHERE username = ? AND active = 1").get(input.approverUsername) as { id: number; name: string; password_hash: string; role: string } | undefined;
  if (!approver || !["pharmacist", "admin"].includes(approver.role) || !bcrypt.compareSync(input.approverPassword, approver.password_hash)) return res.status(401).json({ error: "Valid pharmacist credentials are required for this approval." });
  const token = crypto.randomBytes(32).toString("base64url");
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  const expiresAt = new Date(Date.now() + 5 * 60_000).toISOString();
  db.prepare("INSERT INTO controlled_approvals (token_hash, cashier_id, approver_id, product_ids, expires_at) VALUES (?, ?, ?, ?, ?)").run(tokenHash, req.user!.id, approver.id, JSON.stringify(input.productIds), expiresAt);
  writeAudit(approver.id, "CONTROLLED_SALE_APPROVED", { cashierId: req.user!.id, productIds: input.productIds, expiresAt });
  res.json({ approvalToken: token, approver: approver.name, expiresAt });
}));
app.post("/api/sales", auth, asyncRoute((req, res) => { const receipt = createSale(req.body, req.user!); res.status(201).json({ receipt }); }));
app.get("/api/sales/:id/receipt", auth, asyncRoute((req, res) => { const receipt = getReceipt(Number(req.params.id)); if (!receipt) return res.status(404).json({ error: "Sale not found." }); res.json({ receipt }); }));
app.post("/api/sales/:id/print", auth, asyncRoute(async (req, res) => { const receipt = getReceipt(Number(req.params.id)); if (!receipt) return res.status(404).json({ error: "Sale not found." }); const output = await printThermalReceipt(receipt); writeAudit(req.user!.id, output.printed ? "THERMAL_RECEIPT_PRINTED" : "RECEIPT_PRINT_FALLBACK", { saleId: receipt.saleId, receiptNo: receipt.receiptNo, reason: output.reason ?? null }); res.json({ ...output, receiptText: receiptAsText(receipt) }); }));

app.post("/api/users", auth, only(["admin"]), asyncRoute((req, res) => {
  const input = z.object({ name: z.string().trim().min(2).max(100), username: z.string().trim().min(3).max(64).regex(/^[a-zA-Z0-9._-]+$/, "Username may only use letters, numbers, dots, dashes, and underscores."), role: z.enum(["admin", "pharmacist", "cashier"]) }).parse(req.body);
  const temporaryPassword = crypto.randomBytes(8).toString("base64url");
  const result = db.prepare("INSERT INTO users (name, username, password_hash, role, active, must_change_password) VALUES (?, ?, ?, ?, 1, 1)").run(input.name, input.username, bcrypt.hashSync(temporaryPassword, 12), input.role);
  const userId = Number(result.lastInsertRowid);
  writeAudit(req.user!.id, "STAFF_ACCOUNT_CREATED", { targetUserId: userId, username: input.username, role: input.role });
  res.status(201).json({ user: { id: userId, name: input.name, username: input.username, role: input.role }, temporaryPassword });
}));
app.get("/api/users", auth, only(["admin"]), asyncRoute((_req, res) => { const users = db.prepare("SELECT id, name, username, role, active, must_change_password AS mustChangePassword, created_at AS createdAt FROM users ORDER BY name").all(); res.json({ users }); }));
app.post("/api/users/:id/reset-password", auth, only(["admin"]), asyncRoute((req, res) => {
  const userId = Number(req.params.id); const user = db.prepare("SELECT id, name FROM users WHERE id = ? AND active = 1").get(userId) as { id: number; name: string } | undefined; if (!user) return res.status(404).json({ error: "Staff account not found." });
  const temporaryPassword = crypto.randomBytes(8).toString("base64url");
  db.prepare("UPDATE users SET password_hash = ?, must_change_password = 1 WHERE id = ?").run(bcrypt.hashSync(temporaryPassword, 12), user.id);
  writeAudit(req.user!.id, "STAFF_PASSWORD_RESET", { targetUserId: user.id, targetName: user.name });
  res.json({ targetName: user.name, temporaryPassword });
}));
app.get("/api/audit-logs", auth, only(["admin"]), asyncRoute((_req, res) => { const logs = db.prepare("SELECT l.id, l.action, l.details, l.created_at AS createdAt, l.previous_hash AS previousHash, l.entry_hash AS entryHash, COALESCE(u.name, 'System') AS actor FROM audit_logs l LEFT JOIN users u ON u.id = l.user_id ORDER BY l.id DESC LIMIT 250").all(); res.json({ logs }); }));
app.get("/api/audit-logs/verify", auth, only(["admin"]), asyncRoute((_req, res) => { const logs = db.prepare("SELECT id, user_id, action, details, created_at AS createdAt, previous_hash AS previousHash, entry_hash AS entryHash FROM audit_logs ORDER BY id").all() as Array<{ id: number; user_id: number | null; action: string; details: string; createdAt: string; previousHash: string; entryHash: string }>; let expectedPrevious = "GENESIS"; for (const log of logs) { const payload = [expectedPrevious, log.user_id ?? "SYSTEM", log.action, log.details, log.createdAt].join("|"); const expectedHash = crypto.createHmac("sha256", config.auditKey).update(payload).digest("hex"); if (log.previousHash !== expectedPrevious || log.entryHash !== expectedHash) return res.status(409).json({ verified: false, failedAt: log.id }); expectedPrevious = log.entryHash; } res.json({ verified: true, entries: logs.length, latestHash: expectedPrevious }); }));

const clientPath = path.join(config.root, "dist-client");
if (process.env.NODE_ENV === "production") { app.use(express.static(clientPath)); app.get("/{*splat}", (_req, res) => res.sendFile(path.join(clientPath, "index.html"))); }
app.listen(config.port, "127.0.0.1", () => console.log(`PharmaFlow local runtime listening at http://127.0.0.1:${config.port}`));
