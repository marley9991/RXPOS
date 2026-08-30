import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const databasePath = path.resolve(root, process.env.PHARMAFLOW_DB_PATH ?? "data/pharmaflow.db");
const dataDirectory = path.dirname(databasePath);

fs.mkdirSync(dataDirectory, { recursive: true });
fs.mkdirSync(path.join(root, "backups"), { recursive: true });

const auditKeyPath = path.join(dataDirectory, ".audit-chain.key");
function loadAuditKey(): string {
  if (process.env.AUDIT_CHAIN_KEY) return process.env.AUDIT_CHAIN_KEY;
  if (fs.existsSync(auditKeyPath)) return fs.readFileSync(auditKeyPath, "utf8").trim();
  const key = crypto.randomBytes(32).toString("hex");
  fs.writeFileSync(auditKeyPath, `${key}\n`, { encoding: "utf8", mode: 0o600 });
  return key;
}

export const config = {
  root,
  port: Number(process.env.PORT ?? 3001),
  databasePath,
  dataDirectory,
  auditKey: loadAuditKey(),
  sessionHours: Number(process.env.SESSION_HOURS ?? 12),
  thermalPrinter: {
    enabled: process.env.THERMAL_PRINTER_ENABLED === "true",
    interface: process.env.THERMAL_PRINTER_INTERFACE ?? "",
    type: process.env.THERMAL_PRINTER_TYPE ?? "EPSON",
  },
};
