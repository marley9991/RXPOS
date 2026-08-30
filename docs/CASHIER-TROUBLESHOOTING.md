# PharmaFlow Cashier Troubleshooting Guide

## First rule: protect the transaction record

PharmaFlow is local-first. A network outage does not normally prevent local sales because the application, SQLite database, product catalogue, FEFO logic, and audit chain run on the pharmacy PC. Do not repeat a sale merely because a receipt did not print or a payment confirmation screen was delayed. Record the receipt number, preserve any printed slip or payment-provider evidence, and call the pharmacist or administrator when the transaction state is unclear.

## Quick decision table

| Symptom | First action | Do not do |
| --- | --- | --- |
| Screen is blank or terminal does not load | Check power, UPS, display cable, then ask the administrator to restart the local launcher. | Do not delete `data/pharmaflow.db` or reinstall over the live data folder. |
| Printer does not print | Check paper, cover, power, cable/network, and printer self-test. Use **Print receipt** once, then use browser fallback if offered. | Do not resubmit the completed sale. |
| Power outage | Stop taking new cash, note the last confirmed receipt, and wait for stable power/UPS. | Do not unplug the PC while its disk activity light is active unless there is an immediate safety risk. |
| “Local service unavailable” | Check whether the local launcher is running and whether the PC has restarted. | Do not switch to an unapproved online or personal device. |
| Internet/Wi-Fi is down | Continue only with locally supported operations; record mobile-money confirmation through the approved provider device/process. | Do not assume the customer’s screenshot is proof of payment. |
| Sale appears twice | Stop, preserve both receipt numbers, and escalate for review. | Do not void, delete, or edit either record without the authorized workflow. |
| Audit verification fails | Stop affected operations and notify the administrator/pharmacist in charge. | Do not modify audit rows or replace the audit key. |

## Hardware failure

If the keyboard, mouse, monitor, barcode scanner, printer, or PC stops responding, first identify whether the problem affects only a peripheral or the whole terminal. Check power indicators and cables, and use the printer’s manufacturer self-test when available. A printer fault does not invalidate a committed sale: open the completed receipt and choose **Print receipt** once. If the configured ESC/POS printer is unavailable, PharmaFlow returns the receipt text for the browser print fallback.

If the terminal itself fails, write down the last receipt number that was visibly confirmed, the approximate time, cashier username, payment method, and whether cash was handed over. Do not start a second copy of the sale on another machine without pharmacist/administrator authorization. The administrator should preserve the failed PC, restore the last verified SQLite backup on an approved replacement PC, run **Reports & audit → Verify audit chain**, and reconcile the last receipt and physical stock before reopening the drawer.

## Power outage or forced shutdown

When power becomes unstable, stop beginning new sales. Finish only a sale whose payment and local confirmation are already clear. If the screen freezes, wait for the UPS or power to stabilize before pressing the power button. After an unexpected shutdown, restart the local launcher and sign in. SQLite’s transactional design should roll back an incomplete sale rather than leave a half-posted FEFO deduction, but the cashier must still verify the last completed receipt and physical cash before continuing.

The administrator should check the newest backup in `backups/`, inspect the service output for database errors, and verify the audit chain. If the drawer was open, recount the physical cash with a witness and record any variance. If the last customer received medicine but no receipt is available, stop and escalate; do not manufacture a receipt by repeating the sale.

## Network disconnection

PharmaFlow’s core records are local, so loss of the internet or a remote network should not stop ordinary catalogue search, FEFO allocation, local sales, audit logging, or receipt generation. Ethernet or Wi-Fi may still be needed for a network thermal printer. If the printer is network-connected but the terminal is otherwise working, confirm the printer IP address and use browser printing as the immediate fallback.

Mobile-money payments require a separate provider confirmation. Follow the pharmacy’s approved MTN MoMo or Vodafone Cash process, confirm the transaction on the authorized provider channel, then record the sale locally with the correct payment method. If the provider is unavailable, do not mark an unconfirmed payment as completed; ask the pharmacist in charge how to handle the customer and record the incident.

## Recovery checklist for administrators

| Sequence | Recovery action | Completion evidence |
| --- | --- | --- |
| 1 | Preserve the failed PC, removable media, receipts, and manual notes. | Incident number and custody record. |
| 2 | Identify the last confirmed receipt and drawer state. | Cashier statement and receipt pack. |
| 3 | Start the replacement local runtime without overwriting the backup source. | Replacement terminal ID and start time. |
| 4 | Restore the matching SQLite backup and audit-chain key. | Backup filename and key-set identifier. |
| 5 | Run **Verify audit chain**. | Verified result and entry count. |
| 6 | Compare last receipts, physical stock, and cash. | Reconciliation sheet with variance. |
| 7 | Open a new drawer only after the prior day/session is formally closed or the administrator documents an approved recovery procedure. | Drawer opening record and reviewer signature. |
| 8 | Resume sales and retain the incident evidence with the daily close pack. | Recovery sign-off. |

## Escalate immediately when

Escalate if a sale may have been committed twice, cash was accepted without a clear local receipt, medicine was supplied without a confirmed transaction, a controlled product is involved, physical stock differs from the batch ledger, the audit chain fails, a backup cannot be opened, or staff credentials may have been exposed. The cashier’s responsibility is to preserve evidence and prevent further duplication; the pharmacist or administrator decides the corrective action.
