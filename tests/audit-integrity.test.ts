import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const testPath = path.resolve("data/audit-integrity-test.db");
for (const suffix of ["", "-wal", "-shm"]) fs.rmSync(`${testPath}${suffix}`, { force: true });
process.env.PHARMAFLOW_DB_PATH = testPath;

const { db, initializeDatabase, writeAudit } = await import("../server/database.js");
initializeDatabase();
const auditId = writeAudit(null, "TEST_AUDIT_EVENT", { verified: true });

assert.throws(() => db.prepare("UPDATE audit_logs SET action = 'ALTERED' WHERE id = ?").run(auditId), /Audit logs are immutable/);
assert.throws(() => db.prepare("DELETE FROM audit_logs WHERE id = ?").run(auditId), /Audit logs are immutable/);
assert.equal((db.prepare("SELECT action FROM audit_logs WHERE id = ?").get(auditId) as { action: string }).action, "TEST_AUDIT_EVENT");

db.close();
for (const suffix of ["", "-wal", "-shm"]) fs.rmSync(`${testPath}${suffix}`, { force: true });
console.log("Audit append-only tests passed.");
