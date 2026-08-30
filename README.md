# PharmaFlow Local Runtime

PharmaFlow Local Runtime is a **localhost-only, single-terminal pharmacy POS package**. It uses SQLite for pharmacy records, applies **first-expire, first-out (FEFO)** allocation during sales, records sensitive operations in an append-only audit table, and provides ESC/POS thermal receipt output with a browser-print fallback.

> This package is intended for a controlled pharmacy PC. It is not a public web service and must remain bound to `127.0.0.1`.

## First Installation

Copy this folder to the pharmacy computer and install a current Node.js LTS release (Node 20 or later) plus `pnpm`. On Windows, double-click `scripts\start-pharmaflow.cmd`. On Linux, first make the shell script executable with `chmod +x scripts/start-pharmaflow.sh`, then run `./scripts/start-pharmaflow.sh`.

The first start installs dependencies, builds the application, creates the SQLite database at `data/pharmaflow.db`, and opens the local terminal in the default browser. The first administrator password is generated randomly and stored in `data/first-run-admin.txt`; it is not embedded in source code. Sign in as `admin`, replace the temporary password, and then securely delete that credentials file.

| Directory or file | Purpose | Transfer / security treatment |
| --- | --- | --- |
| `data/pharmaflow.db` | Live SQLite pharmacy record | Keep private; include in encrypted/off-device backups only. |
| `data/.audit-chain.key` | Key used to link audit entries | Keep on the pharmacy PC; never share or commit. |
| `data/first-run-admin.txt` | One-time generated first-login password | Delete immediately after the first administrator password change. |
| `backups/` | Rolling SQLite snapshots | The service keeps the newest 14 snapshots. Copy these to secured external storage. |
| `.env` | Local terminal and printer configuration | Create from `.env.example`; never publish it. |

## Operational Controls

The package authenticates each staff member with a hashed password. The terminal enforces permissions in the server, not only in the navigation: cashiers can sell, pharmacists can also receive stock and review reports, and administrators can additionally manage users, reset credentials, inspect the audit log, and verify its integrity.

| Event | Recorded audit action | Control |
| --- | --- | --- |
| Login or rejected login | `USER_LOGIN` or `LOGIN_FAILED` | Password verification happens locally before a session is issued. |
| Staff password change or reset | `PASSWORD_CHANGED` or `STAFF_PASSWORD_RESET` | New/temporary credentials require replacement on next sign-in. |
| Batch receipt | `BATCH_RECEIVED` | Only pharmacists and administrators can receive traceable stock. |
| Sale and FEFO allocation | `SALE_CREATED` | Product, amount, receipt number, and the consumed batches are captured inside one SQLite transaction. |
| Controlled product approval | `CONTROLLED_SALE_APPROVED` / `CONTROLLED_SALE_APPROVAL_CONSUMED` | A pharmacist or administrator re-authenticates; approval is one-time and expires after five minutes. |
| Receipt print or fallback | `THERMAL_RECEIPT_PRINTED` / `RECEIPT_PRINT_FALLBACK` | A print attempt is recorded after the sale has committed. |

SQLite triggers prevent application-level update and deletion of audit rows. A chained HMAC stored per record makes alteration, removal, reordering, and insertion detectable through the **Verify audit chain** control. This is a tamper-evident local audit design: a person with full operating-system access could replace both the database and its local key, so the operating system account, file permissions, encrypted device storage, and independent off-device backups remain essential controls.

## FEFO Sale Handling

For every product in a sale, the runtime retrieves in-stock, non-expired batches ordered by `expiry_date ASC, id ASC`. It allocates sale quantity against the earliest expiration first. The sale header, its batch-level sale items, stock reductions, controlled-approval consumption, receipt number, and audit event occur inside one SQLite transaction. A stock shortfall or a failed update rolls back the entire transaction, preventing negative inventory and partial sales.

## Thermal Printer Configuration

Open `.env` after first start and configure the printer on the **same computer that runs PharmaFlow**. Leave `THERMAL_PRINTER_ENABLED=false` while testing; completed sales will still offer a browser-print receipt. When configured, the runtime sends raw ESC/POS commands to the selected interface using the maintained [`node-thermal-printer`](https://github.com/Klemen1337/node-thermal-printer) library.[1]

| Connection type | Example configuration | Notes |
| --- | --- | --- |
| Ethernet / Wi-Fi ESC/POS printer | `THERMAL_PRINTER_INTERFACE=tcp://192.168.1.60:9100` | Use the printer’s fixed local address. |
| Windows serial printer | `THERMAL_PRINTER_INTERFACE=\\.\COM3` | Confirm the assigned COM port in Device Manager. |
| Linux USB/serial printer | `THERMAL_PRINTER_INTERFACE=/dev/usb/lp0` | Ensure the logged-in operator account has printer-device access. |

Set `THERMAL_PRINTER_ENABLED=true` and `THERMAL_PRINTER_TYPE=EPSON` for most ESC/POS-compatible devices. The runtime was tested by writing an ESC/POS receipt stream to a local interface file; physical hardware should be tested on the target terminal before live use.

## Verification

Run `pnpm check` for client and server type checks. Run `pnpm test` to verify FEFO allocation and the SQLite audit update/delete protections. Logs from the launch script are written to `logs/pharmaflow.log`.

## References

[1] [Klemen1337, node-thermal-printer — thermal printer command-line printing](https://github.com/Klemen1337/node-thermal-printer)
