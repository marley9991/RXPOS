# Local Deployment Checklist

## Prepare the Pharmacy PC

Install Node.js LTS (version 20 or later), then install pnpm with `npm install -g pnpm`. Copy the complete PharmaFlow folder to a private location such as `C:\PharmaFlow` on Windows or `/opt/pharmaflow` on Linux. Do not place the folder in a publicly shared or cloud-synced directory.

Run the platform launcher in the `scripts` folder. On first run, the application creates `.env`, initializes the database and audit-chain key, takes the first backup, and creates an administrator credentials file. Read the temporary password locally, sign in, choose a new 12-character-or-longer password, and delete the temporary credential file.

## Configure the Receipt Printer

Connect the printer, print its vendor self-test page, and note either its local IP address and port or its serial/USB device name. Edit `.env`, use the correct interface format from `README.md`, set `THERMAL_PRINTER_ENABLED=true`, and restart PharmaFlow. Process a low-value test sale and select **Print receipt** only after the sale confirmation appears. The audit log should record `THERMAL_RECEIPT_PRINTED`; if no supported interface is configured, the browser print dialog is the intended fallback.

## Backup and Recovery

At server start and every 24 hours while the terminal is running, PharmaFlow creates a SQLite backup in `backups/` and retains the latest 14 files. At least weekly, copy the encrypted `backups/` contents to secured removable media kept away from the terminal. For a full recovery, stop PharmaFlow, preserve the existing `data/` directory, copy a selected backup to `data/pharmaflow.db`, and start the service again. Record the recovery and verify the audit chain before selling.

## Daily Operating Routine

Staff must use their own accounts and sign out between shifts. Cashiers should request a pharmacist’s credential re-entry for controlled stock; never share administrator passwords or use an approver’s user ID alone. Administrators should verify the audit chain at the end of each trading day and investigate any failed verification before accepting further transactions.

> Before live deployment, have the pharmacy’s compliance lead validate its record retention, controlled-substance documentation, and receipt requirements against local rules and existing regulator guidance.
