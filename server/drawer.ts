import { db, writeAudit } from "./database.js";
import type { StaffUser } from "./types.js";

export type DrawerEventType = "sale" | "paid_in" | "paid_out" | "refund";

export function ensureDrawerSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS drawer_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      business_date TEXT NOT NULL,
      terminal_id TEXT NOT NULL,
      cashier_id INTEGER NOT NULL REFERENCES users(id),
      opening_float REAL NOT NULL CHECK(opening_float >= 0),
      status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','closed')),
      opened_at TEXT NOT NULL,
      closed_at TEXT,
      closed_by INTEGER REFERENCES users(id),
      counted_cash REAL,
      expected_cash REAL,
      variance REAL,
      z_report_json TEXT,
      UNIQUE(business_date, terminal_id, status)
    );
    CREATE TABLE IF NOT EXISTS drawer_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      drawer_id INTEGER NOT NULL REFERENCES drawer_sessions(id),
      event_type TEXT NOT NULL CHECK(event_type IN ('sale','paid_in','paid_out','refund')),
      amount REAL NOT NULL CHECK(amount >= 0),
      payment_method TEXT,
      reference TEXT,
      note TEXT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_drawer_events_drawer ON drawer_events(drawer_id, created_at);
    CREATE TRIGGER IF NOT EXISTS protect_drawer_events_updates BEFORE UPDATE ON drawer_events BEGIN SELECT RAISE(ABORT, 'Drawer events are immutable'); END;
    CREATE TRIGGER IF NOT EXISTS protect_drawer_events_deletes BEFORE DELETE ON drawer_events BEGIN SELECT RAISE(ABORT, 'Drawer events are immutable'); END;
    CREATE TRIGGER IF NOT EXISTS protect_closed_drawer_updates BEFORE UPDATE OF status, opening_float, counted_cash, expected_cash, variance, z_report_json ON drawer_sessions WHEN OLD.status = 'closed' BEGIN SELECT RAISE(ABORT, 'Closed drawer sessions are immutable'); END;
  `);
}

function dateToday() { return new Date().toISOString().slice(0, 10); }
function terminalId() { return process.env.PHARMAFLOW_TERMINAL_ID ?? "MAIN-COUNTER"; }

export function getCurrentDrawer(user: StaffUser) {
  const drawer = db.prepare(`SELECT d.id, d.business_date AS businessDate, d.terminal_id AS terminalId, d.cashier_id AS cashierId, u.name AS cashier, d.opening_float AS openingFloat, d.status, d.opened_at AS openedAt, d.closed_at AS closedAt, d.counted_cash AS countedCash, d.expected_cash AS expectedCash, d.variance, d.z_report_json AS zReportJson FROM drawer_sessions d JOIN users u ON u.id = d.cashier_id WHERE d.business_date = ? AND d.terminal_id = ? AND d.status = 'open' ORDER BY d.id DESC LIMIT 1`).get(dateToday(), terminalId()) as any;
  if (!drawer) {
    const closed = db.prepare(`SELECT id, business_date AS businessDate, terminal_id AS terminalId, cashier_id AS cashierId, opening_float AS openingFloat, status, opened_at AS openedAt, closed_at AS closedAt, counted_cash AS countedCash, expected_cash AS expectedCash, variance, z_report_json AS zReportJson FROM drawer_sessions WHERE business_date = ? AND terminal_id = ? AND status = 'closed' ORDER BY id DESC LIMIT 1`).get(dateToday(), terminalId()) as any;
    return { drawer: null, closedDrawer: closed ?? null, summary: emptySummary() };
  }
  const summary = summarizeDrawer(drawer.id, drawer.openingFloat);
  const events = db.prepare(`SELECT id, event_type AS eventType, amount, payment_method AS paymentMethod, reference, note, user_id AS userId, created_at AS createdAt FROM drawer_events WHERE drawer_id = ? ORDER BY id DESC LIMIT 100`).all(drawer.id);
  return { drawer: { ...drawer, ...summary }, summary, events };
}

function emptySummary() { return { cashSales: 0, paidIn: 0, paidOut: 0, refunds: 0, expectedCash: 0, eventCount: 0, saleCount: 0, totalSales: 0, momoSales: 0, vodafoneSales: 0, firstReceipt: null, lastReceipt: null }; }
export function summarizeDrawer(drawerId: number, openingFloat = 0) {
  const rows = db.prepare("SELECT event_type AS eventType, COALESCE(SUM(amount), 0) AS total, COUNT(*) AS count FROM drawer_events WHERE drawer_id = ? GROUP BY event_type").all(drawerId) as Array<{eventType: DrawerEventType; total: number; count: number}>;
  const totals = Object.fromEntries(rows.map(row => [row.eventType, Number(row.total)])) as Record<string, number>;
  const counts = rows.reduce((sum, row) => sum + Number(row.count), 0);
  const saleTender = db.prepare("SELECT payment_method AS paymentMethod, COALESCE(SUM(amount), 0) AS total, COUNT(*) AS count FROM drawer_events WHERE drawer_id = ? AND event_type = 'sale' GROUP BY payment_method").all(drawerId) as Array<{paymentMethod:string|null; total:number; count:number}>;
  const cashSales = saleTender.find(row => row.paymentMethod === "cash")?.total ?? 0, paidIn = totals.paid_in ?? 0, paidOut = totals.paid_out ?? 0, refunds = totals.refund ?? 0;
  const tender = Object.fromEntries(saleTender.map(row => [row.paymentMethod ?? "unknown", { total: Number(row.total), count: Number(row.count) }]));
  const receipts = db.prepare("SELECT reference FROM drawer_events WHERE drawer_id = ? AND event_type = 'sale' AND reference IS NOT NULL ORDER BY id").all(drawerId) as Array<{reference:string}>;
  return { cashSales, paidIn, paidOut, refunds, expectedCash: openingFloat + cashSales + paidIn - paidOut - refunds, eventCount: counts, saleCount: saleTender.reduce((sum, row) => sum + Number(row.count), 0), totalSales: saleTender.reduce((sum, row) => sum + Number(row.total), 0), momoSales: tender.momo?.total ?? 0, vodafoneSales: tender.vodafone_cash?.total ?? 0, firstReceipt: receipts[0]?.reference ?? null, lastReceipt: receipts.at(-1)?.reference ?? null };
}

export function openDrawer(user: StaffUser, openingFloat: number) {
  ensureDrawerSchema();
  const existing = db.prepare("SELECT id, status FROM drawer_sessions WHERE business_date = ? AND terminal_id = ? ORDER BY id DESC LIMIT 1").get(dateToday(), terminalId()) as { id: number; status: string } | undefined;
  if (existing?.status === "open") throw new Error("A drawer is already open for this terminal today.");
  if (existing?.status === "closed") throw new Error("Today’s drawer is already closed. An administrator must reopen it through an approved recovery procedure.");
  const openedAt = new Date().toISOString();
  const result = db.prepare("INSERT INTO drawer_sessions (business_date, terminal_id, cashier_id, opening_float, opened_at) VALUES (?, ?, ?, ?, ?)").run(dateToday(), terminalId(), user.id, openingFloat, openedAt);
  const drawerId = Number(result.lastInsertRowid);
  writeAudit(user.id, "DRAWER_OPENED", { drawerId, terminalId: terminalId(), openingFloat });
  return { drawerId, businessDate: dateToday(), terminalId: terminalId(), openingFloat, openedAt };
}

export function recordDrawerEvent(user: StaffUser, input: { eventType: DrawerEventType; amount: number; paymentMethod?: string; reference?: string; note?: string }) {
  ensureDrawerSchema();
  const current = db.prepare("SELECT id, opening_float AS openingFloat FROM drawer_sessions WHERE business_date = ? AND terminal_id = ? AND status = 'open'").get(dateToday(), terminalId()) as { id: number; openingFloat: number } | undefined;
  if (!current) throw new Error("Open the cash drawer before recording a cash movement.");
  const createdAt = new Date().toISOString();
  const result = db.prepare("INSERT INTO drawer_events (drawer_id, event_type, amount, payment_method, reference, note, user_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").run(current.id, input.eventType, input.amount, input.paymentMethod ?? null, input.reference ?? null, input.note ?? null, user.id, createdAt);
  writeAudit(user.id, "DRAWER_EVENT_RECORDED", { drawerId: current.id, eventId: Number(result.lastInsertRowid), ...input });
  return { id: Number(result.lastInsertRowid), ...input, createdAt };
}

export function recordSaleToDrawer(user: StaffUser, amount: number, paymentMethod: string, reference: string) {
  recordDrawerEvent(user, { eventType: "sale", amount, paymentMethod, reference, note: "Completed sale" });
}

export function closeDrawer(user: StaffUser, countedCash: number, notes?: string) {
  ensureDrawerSchema();
  const close = db.transaction(() => {
    const drawer = db.prepare("SELECT id, opening_float AS openingFloat, cashier_id AS cashierId, status FROM drawer_sessions WHERE business_date = ? AND terminal_id = ? ORDER BY id DESC LIMIT 1").get(dateToday(), terminalId()) as { id: number; openingFloat: number; cashierId: number; status: string } | undefined;
    if (!drawer) throw new Error("No drawer session exists for today.");
    if (drawer.status === "closed") throw new Error("Today’s Z-report has already been closed.");
    if (user.role === "cashier" && drawer.cashierId !== user.id) throw new Error("Only the cashier who opened this drawer may close it.");
    const summary = summarizeDrawer(drawer.id, drawer.openingFloat);
    const closedAt = new Date().toISOString();
    const report = { drawerId: drawer.id, businessDate: dateToday(), terminalId: terminalId(), closedAt, closedBy: user.id, ...summary, countedCash, variance: countedCash - summary.expectedCash, notes: notes ?? null };
    db.prepare("UPDATE drawer_sessions SET status = 'closed', closed_at = ?, closed_by = ?, counted_cash = ?, expected_cash = ?, variance = ?, z_report_json = ? WHERE id = ? AND status = 'open'").run(closedAt, user.id, countedCash, summary.expectedCash, report.variance, JSON.stringify(report), drawer.id);
    writeAudit(user.id, "Z_REPORT_CLOSED", report);
    return report;
  });
  return close();
}

ensureDrawerSchema();
