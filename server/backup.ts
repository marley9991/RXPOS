import fs from "node:fs";
import path from "node:path";
import { config } from "./config.js";
import { db, writeAudit } from "./database.js";

const backupDirectory = path.join(config.root, "backups");

export async function createDatabaseBackup() {
  const stamp = new Date().toISOString().replaceAll(":", "-").replaceAll(".", "-");
  const target = path.join(backupDirectory, `pharmaflow_${stamp}.db`);
  await db.backup(target);
  const backups = fs.readdirSync(backupDirectory).filter((file) => /^pharmaflow_.*\.db$/.test(file)).sort().reverse();
  for (const stale of backups.slice(14)) fs.rmSync(path.join(backupDirectory, stale), { force: true });
  writeAudit(null, "DATABASE_BACKUP_CREATED", { file: path.basename(target), retention: 14 });
  return target;
}

export function scheduleBackups() {
  void createDatabaseBackup().catch((error) => console.error("Initial database backup failed", error));
  const day = 24 * 60 * 60 * 1000;
  const timer = setInterval(() => void createDatabaseBackup().catch((error) => console.error("Scheduled database backup failed", error)), day);
  timer.unref();
}
