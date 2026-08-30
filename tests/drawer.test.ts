import fs from "node:fs";
import path from "node:path";
const dbPath = "/tmp/pharmaflow-drawer-test.db";
for (const suffix of ["", "-wal", "-shm"]) fs.rmSync(`${dbPath}${suffix}`, { force: true });
process.env.PHARMAFLOW_DB_PATH = dbPath;
process.env.PHARMAFLOW_AUDIT_KEY = "drawer-test-key";
const { initializeDatabase, db } = await import("../server/database.js");
const { openDrawer, recordDrawerEvent, closeDrawer, getCurrentDrawer } = await import("../server/drawer.js");
initializeDatabase();
const admin = { id: 1, name: "Test Admin", username: "admin", role: "admin" as const, must_change_password: 0 };
const opened = openDrawer(admin, 100);
recordDrawerEvent(admin, { eventType: "paid_in", amount: 20, reference: "FLOAT-ADJ" });
recordDrawerEvent(admin, { eventType: "paid_out", amount: 5, reference: "CLEANING" });
recordDrawerEvent(admin, { eventType: "sale", amount: 42.5, paymentMethod: "cash", reference: "RCPT-TEST" });
recordDrawerEvent(admin, { eventType: "sale", amount: 20, paymentMethod: "momo", reference: "RCPT-MOMO" });
const state = getCurrentDrawer(admin);
if (!state.drawer || state.summary.expectedCash !== 157.5 || state.summary.totalSales !== 62.5 || state.summary.momoSales !== 20) throw new Error(`Unexpected drawer totals: ${JSON.stringify(state.summary)}`);
const report = closeDrawer(admin, 157.5, "Balanced test close");
if (report.variance !== 0 || report.cashSales !== 42.5 || report.totalSales !== 62.5 || report.momoSales !== 20 || report.paidIn !== 20 || report.paidOut !== 5) throw new Error("Unexpected Z-report totals");
let secondCloseRejected = false;
try { closeDrawer(admin, 157.5); } catch { secondCloseRejected = true; }
if (!secondCloseRejected) throw new Error("Second Z-report close was not rejected");
let eventMutationRejected = false;
try { db.prepare("UPDATE drawer_events SET amount = 1 WHERE drawer_id = ?").run(opened.drawerId); } catch { eventMutationRejected = true; }
if (!eventMutationRejected) throw new Error("Drawer event mutation was not rejected");
console.log("Drawer ledger and Z-report tests passed.");
