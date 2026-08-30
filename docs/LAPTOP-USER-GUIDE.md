# PharmaFlow on a Laptop
## A beginner-friendly setup and daily-use guide

**Document owner:** Pharmacy operations

**System:** PharmaFlow Local Runtime

**Audience:** Cashiers, pharmacists, pharmacy managers, and the person responsible for the pharmacy laptop

**Purpose:** This guide explains how to install, start, use, protect, back up, and recover PharmaFlow on one pharmacy laptop. It is written for someone who does not normally work with software.

> **Important:** PharmaFlow is a local pharmacy terminal. It is designed to run on the pharmacy laptop itself and listens only on that laptop. It is not a public website. Keep the laptop, the application folder, the SQLite database, the audit key, and backups private.

## 1. What you are receiving

The package is a folder named `pharmaflow-local-runtime`. Do not rename individual files or move files out of the folder. The start file, application code, local database, backup folder, and printer settings are designed to work together.

| Item | What it means | What you should do |
| --- | --- | --- |
| `scripts\start-pharmaflow.cmd` | Windows start button | Double-click this on Windows. |
| `scripts/start-pharmaflow.sh` | Linux or macOS start command | Run this from Terminal. |
| `.env.example` | Printer and terminal settings template | The first start copies this to `.env`. |
| `data/pharmaflow.db` | Live pharmacy records | Never delete or casually copy it. |
| `data/.audit-chain.key` | Key used to verify audit history | Keep it with the live system and protected backups. |
| `data/first-run-admin.txt` | Temporary first administrator password | Delete after the administrator changes the password. |
| `backups/` | Automatic SQLite backup snapshots | Copy protected backups to separate storage. |
| `logs/` | Start-up and error messages | Show these to the administrator when support is needed. |
| `docs/` | Detailed operating and recovery instructions | Keep this folder with the application. |

The first installation needs internet access to download Node.js packages. After installation, the pharmacy’s day-to-day records are stored locally. Internet access may still be needed for mobile-money confirmation, printer networking, software updates, or backup transfer, depending on the pharmacy’s procedures.

## 2. What the laptop needs

Use a reliable laptop connected to mains power or a UPS. Keep the operating-system account protected with a password or PIN, enable full-disk encryption when available, and do not use the laptop for casual web browsing or unapproved software. Connect the receipt printer, barcode scanner, and cash drawer before live use.

The runtime requires **Node.js 20 or newer** and **pnpm**. Node.js can be installed from the official [Node.js download page][1]. pnpm can be installed using the official [pnpm installation instructions][2]. The launch files check for these programs and display a clear message if either one is missing.

## 3. Windows installation

### Step 1: Copy the package

Copy the complete `pharmaflow-local-runtime` folder to a permanent location such as `C:\PharmaFlow`. Do not run the application from an email attachment, a temporary Downloads folder, or a USB drive that may be removed.

### Step 2: Install Node.js

Open the official Node.js download page, select the current **LTS** installer for Windows, download it, and run the installer. Accept the normal default options. When it finishes, restart the laptop if Windows asks you to do so.

### Step 3: Install pnpm

Open **Command Prompt**. The easiest method is to press the Windows key, type `Command Prompt`, and open it. Enter the following line exactly, then press Enter:

```text
npm install --global pnpm
```

A successful installation ends without a red error message. Close Command Prompt.

### Step 4: Start PharmaFlow

Open the `pharmaflow-local-runtime` folder, open the `scripts` folder, and double-click `start-pharmaflow.cmd`. A black window will appear. Leave that window open while the pharmacy is using the system. The script installs the packages, builds the local application, starts the local service, and opens the browser at:

```text
http://127.0.0.1:3001
```

If the browser does not open, open Chrome or Edge yourself and type that address into the address bar. Do not type the address into a search engine.

### Step 5: Finish first-time administrator setup

On the first start, open `data\first-run-admin.txt` inside the PharmaFlow folder. It contains a temporary password for the username `admin`. Sign in, change the password immediately, and then delete `data\first-run-admin.txt`.

Do not send the temporary password by email or WhatsApp. The administrator should create separate accounts for cashiers and pharmacists under **Staff accounts**. Never share the administrator account with a cashier.

## 4. macOS installation

On macOS, install the current Node.js LTS release from the official Node.js download page and install pnpm using the official instructions. Copy the package to a permanent folder such as `~/PharmaFlow`.

Open **Terminal** from Applications → Utilities. Type the following commands, pressing Enter after each line:

```text
cd ~/PharmaFlow/pharmaflow-local-runtime
chmod +x scripts/start-pharmaflow.sh
./scripts/start-pharmaflow.sh
```

The service will display its local address. Open Safari or Chrome and visit `http://127.0.0.1:3001`. On macOS, the script may not open the browser automatically; this is normal. Keep the Terminal window open while PharmaFlow is running.

When finished for the day, return to Terminal and press `Control + C` if the service is running in the foreground. If the launcher started it in the background, ask the administrator to stop the Node process rather than deleting files while it is running.

## 5. Linux installation

Install Node.js 20 or newer and pnpm using your organization’s approved software method or the official instructions referenced above. Copy the package to a permanent folder, open Terminal, and run:

```text
cd ~/pharmaflow-local-runtime
chmod +x scripts/start-pharmaflow.sh
./scripts/start-pharmaflow.sh
```

The script starts the service on `127.0.0.1:3001`. If the browser does not open automatically, visit `http://127.0.0.1:3001` manually. The command prints the process ID, which the administrator can use when the service needs to be stopped.

## 6. The first sign-in and staff accounts

The administrator signs in with username `admin` and the temporary first-run password. The system forces the administrator to replace that password. A strong password should be long, unique to PharmaFlow, and known only to that administrator.

Create one account per person. Use the role that matches the person’s responsibility.

| Role | Main permissions |
| --- | --- |
| Cashier | Sell products, request controlled-product approval, operate the drawer, reconcile cash, and close the Z-report. |
| Pharmacist | Everything a cashier can do, plus receive stock, review operational reports, and approve controlled-substance sales. |
| Administrator | Staff accounts, password resets, system settings, audit-chain verification, recovery, and all pharmacist permissions. |

If a person forgets a password, an administrator should reset it. The temporary password must be delivered privately and replaced at the person’s next sign-in.

## 7. Daily opening procedure

The person opening the pharmacy should first switch on the laptop, connect mains power or UPS, and confirm that the printer has paper. Start PharmaFlow using the appropriate launcher and sign in with the correct individual account.

Open **Reports & audit**, go to **Cash drawer & Z-report**, count the physical opening float with a witness, enter the amount under **Opening float**, and select **Open drawer & record float**. The opening amount is written to the local SQLite record and to the audit history. Do not begin cash sales before the drawer is open.

The opening checklist is complete when the following table has been signed or initialled by the pharmacy’s chosen responsible person:

| Opening check | Complete when… |
| --- | --- |
| Laptop power | The laptop is on mains power or a working UPS. |
| Local service | The browser shows PharmaFlow at `127.0.0.1:3001`. |
| User identity | The cashier is signed in with their own account. |
| Printer | Paper is loaded and a self-test is available if required. |
| Drawer float | Physical notes and coins equal the opening float entered in PharmaFlow. |
| Inventory | The product search loads local stock and expiry information. |
| Exceptions | Any printer, stock, or hardware problem is recorded before sales begin. |

## 8. Making a normal sale

Open **Checkout**. Search by product name, generic name, category, or batch number. Select the plus button to add the item. Check the quantity, displayed batch, displayed expiry, unit price, and total before accepting payment.

Choose **Cash**, **MTN MoMo**, or **Vodafone Cash**. For cash, enter the amount received and confirm the change shown by the system. For mobile money, use the pharmacy’s approved provider confirmation process before completing the sale. Do not treat an unverified customer screenshot as confirmation.

Select **Complete sale** only after the items and payment are correct. PharmaFlow records the sale, reduces stock by FEFO order, records the batch numbers and expiry dates, updates the cash drawer when the payment is cash, and writes an audit event in one local transaction. After the sale is committed, select **Print receipt** once.

If the thermal printer is unavailable, PharmaFlow opens a browser-print fallback. The sale is already recorded; do not sell it again and do not press **Complete sale** a second time.

## 9. Controlled-substance sales

When the basket includes a controlled product, PharmaFlow stops the cashier at the approval step. A pharmacist or administrator must enter their own username and password into the approval window. The approval is limited to the matching controlled products, expires after five minutes, and can be consumed only once.

After approval, the cashier completes the sale normally. FEFO allocation and controlled-substance approval consumption occur inside the same SQLite transaction. If the stock is insufficient, the approval is invalid, or the transaction fails, the sale and stock movement are rolled back. Follow the pharmacy’s physical prescription and controlled-drug register procedures as well; the software does not replace those obligations.

## 10. Managing the cash drawer during the day

Cash sales are posted automatically to the open drawer. A pharmacist or administrator may record a **paid-in**, **paid-out**, or **refund** event from **Reports & audit → Cash drawer & Z-report**. Use a reference or voucher number whenever one exists. Cashiers should not use drawer adjustments to hide a shortage or correct an unverified transaction.

The drawer panel shows opening float, cash sales, adjustments, expected cash, and the event count. Count cash only when the pharmacy’s policy requires an interim check, during a cashier handover, or at closing. Every variance should have a written explanation and a reviewer.

## 11. Closing the day and generating the Z-report

Before closing, finish or resolve every customer transaction. Confirm that no receipt is waiting to be printed, confirm mobile-money transactions through the approved provider process, and count the physical cash with a witness.

In **Reports & audit**, enter **Counted physical cash**. The screen compares this amount with expected cash and displays the variance. Enter a short explanation if the variance is not zero. Select **Close drawer & generate Z-report** once.

The system creates the Z-report, records cash sales, mobile-money totals, adjustments, expected cash, counted cash, variance, receipt range, drawer identifier, closing user, and close time, then writes `Z_REPORT_CLOSED` to the audit chain. The drawer is locked for that business date. A second close attempt is rejected, and the cashier cannot reopen the closed drawer through the normal screen.

Save or print the displayed Z-report summary according to the pharmacy’s document-retention policy. Attach the signed physical cash-count sheet and any variance explanation. An administrator or pharmacist should review the report before the laptop is shut down.

## 12. Thermal printer setup

The thermal printer must be connected to the same laptop or to a local network that the laptop can reach. Print the printer’s self-test page first and record its connection details. Most ESC/POS-compatible printers use one of the following settings in `.env`:

```ini
THERMAL_PRINTER_ENABLED=true
THERMAL_PRINTER_TYPE=EPSON
THERMAL_PRINTER_INTERFACE=tcp://192.168.1.60:9100
```

Replace the example address with the printer’s actual fixed local address. For a Windows serial printer, the interface may look like `\\.\COM3`. For a Linux USB printer, it may look like `/dev/usb/lp0`. Change `.env` only when PharmaFlow is stopped, then start the application again.

Use `THERMAL_PRINTER_ENABLED=false` while testing the application. Completed sales still offer the browser-print fallback. Before live use, complete a small approved test sale and confirm that exactly one physical receipt prints, that the receipt number is readable, and that the print event appears in the audit history.

## 13. Automatic backups

PharmaFlow creates SQLite snapshots in the `backups/` folder. The service creates a backup at start-up and on its scheduled interval, retaining the newest fourteen snapshots. A backup is useful only if it can be read and is stored somewhere other than the laptop’s main disk.

At least once each day, the administrator should copy the newest backup to approved protected storage. Use an encrypted external drive or an approved secure storage process. Keep the audit key with the matching database backup, but do not leave an unprotected copy of the key beside the laptop.

Do not copy the live database while the service is writing to it using ordinary drag-and-drop. Use the runtime’s backup snapshots. Do not email the database, upload it to a personal cloud drive, or put it on an unencrypted USB stick.

## 14. Restore after laptop failure

If the laptop fails, preserve the failed laptop and the latest backup. Do not reinstall Windows, delete the original `data` folder, or initialize a blank database before the administrator has copied the evidence.

On the replacement laptop, install Node.js and pnpm, copy a clean PharmaFlow package, and run the launcher once so the required folders are created. Stop PharmaFlow. Replace the new blank database with the approved backup, and restore the matching `.audit-chain.key` to the `data` folder. Keep the original backup unchanged as evidence.

Start PharmaFlow, sign in with an account that exists in the restored database, and open **Reports & audit → Verify audit chain**. Compare the latest receipt number, physical stock, controlled-product records, and cash drawer records with the pharmacy’s signed documents. Only after the pharmacist or administrator signs the recovery checklist should the terminal be used for new sales.

If the audit chain fails, the backup cannot be opened, a controlled product is involved, or stock and receipts do not agree, stop and escalate. Do not edit the database to make the totals match.

## 15. What to do during failures

If the printer fails, do not repeat a completed sale. Use the browser-print fallback and record the printer incident. If the laptop loses power, wait for stable power, restart the service, confirm the last receipt, and reconcile the drawer before resuming. If the internet or Wi-Fi fails, local catalogue search, local SQLite transactions, FEFO allocation, and audit logging can continue; network printing and payment-provider confirmation may not.

If the screen says that the local service is unavailable, check whether the launcher window is still open. If the service will not start, note the time and the last confirmed receipt, then show the administrator `logs/pharmaflow.log`. Never delete `data/pharmaflow.db`, `data/.audit-chain.key`, or `backups/` as a troubleshooting step.

## 16. Daily safety rules

The cashier must use their own account, protect their password, count cash with a witness when required, and stop rather than guess when a transaction is unclear. The pharmacist must handle controlled-product approvals and physical legal records. The administrator must protect the laptop, audit key, backups, and staff accounts.

PharmaFlow’s audit chain is tamper-evident. It can reveal changes to recorded events, but it cannot protect against a person who has complete operating-system access and replaces both the database and its audit key. Physical access control, strong laptop passwords, full-disk encryption, restricted permissions, and independent backups are therefore part of the operating procedure.

## 17. Help information to record locally

Before live use, write the pharmacy’s approved contacts in the spaces below and keep a printed copy near the laptop.

| Contact | Name / phone / method |
| --- | --- |
| Superintendent pharmacist |  |
| Responsible pharmacist on duty |  |
| System administrator |  |
| Printer/service technician |  |
| Backup custodian |  |
| Payment-provider escalation |  |
| Emergency / regulator contact |  |

## References

[1]: https://nodejs.org/en/download "Node.js — Download"

[2]: https://pnpm.io/installation "pnpm — Installation"

[3]: https://github.com/Klemen1337/node-thermal-printer "node-thermal-printer — ESC/POS printer library"
