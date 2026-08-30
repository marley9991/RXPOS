import crypto from "node:crypto";
import { z } from "zod";
import { db, writeAudit } from "./database.js";
import { allocateFefo } from "./fefo.js";
import { recordSaleToDrawer } from "./drawer.js";
import type { PaymentMethod, StaffUser } from "./types.js";

const saleInputSchema = z.object({
  cart: z.array(z.object({ productId: z.number().int().positive(), quantity: z.number().int().positive() })).min(1),
  paymentMethod: z.enum(["cash", "momo", "vodafone_cash"]),
  amountPaid: z.number().nonnegative(),
  controlledApprovalToken: z.string().min(20).optional(),
});

type SaleInput = z.infer<typeof saleInputSchema>;

export type Receipt = {
  saleId: number;
  receiptNo: string;
  createdAt: string;
  cashier: string;
  paymentMethod: PaymentMethod;
  amountPaid: number;
  changeGiven: number;
  total: number;
  items: Array<{ name: string; genericName: string | null; quantity: number; unitPrice: number; lineTotal: number; batchNo: string; expiryDate: string }>;
};

function today() { return new Date().toISOString().slice(0, 10); }

export function createSale(input: unknown, cashier: StaffUser): Receipt {
  const parsed = saleInputSchema.parse(input);
  const create = db.transaction((sale: SaleInput): Receipt => {
    const resolved = sale.cart.map((line) => {
      const product = db.prepare("SELECT id, name, generic_name, unit_price, controlled_substance FROM products WHERE id = ? AND active = 1").get(line.productId) as { id: number; name: string; generic_name: string | null; unit_price: number; controlled_substance: number } | undefined;
      if (!product) throw new Error(`Product ${line.productId} is not available.`);
      return { ...line, product };
    });
    const controlled = resolved.filter((line) => line.product.controlled_substance === 1);
    if (controlled.length && cashier.role !== "pharmacist" && cashier.role !== "admin") {
      if (!sale.controlledApprovalToken) throw new Error("A pharmacist authorization is required for this controlled-substance sale.");
      const approvalHash = crypto.createHash("sha256").update(sale.controlledApprovalToken).digest("hex");
      const approval = db.prepare("SELECT id, approver_id, product_ids FROM controlled_approvals WHERE token_hash = ? AND cashier_id = ? AND consumed_at IS NULL AND expires_at > datetime('now')").get(approvalHash, cashier.id) as { id: number; approver_id: number; product_ids: string } | undefined;
      if (!approval) throw new Error("The pharmacist approval is missing, expired, or has already been used.");
      const approvedProductIds = JSON.parse(approval.product_ids) as number[];
      if (!controlled.every((line) => approvedProductIds.includes(line.product.id))) throw new Error("The pharmacist approval does not match the controlled items in this sale.");
      const consumed = db.prepare("UPDATE controlled_approvals SET consumed_at = datetime('now') WHERE id = ? AND consumed_at IS NULL").run(approval.id);
      if (consumed.changes !== 1) throw new Error("The pharmacist approval was already used. Please request a new approval.");
      writeAudit(approval.approver_id, "CONTROLLED_SALE_APPROVAL_CONSUMED", { cashierId: cashier.id, productIds: controlled.map((line) => line.product.id) });
    }
    const total = resolved.reduce((sum, line) => sum + line.product.unit_price * line.quantity, 0);
    if (sale.amountPaid < total) throw new Error("Amount paid cannot be lower than the sale total.");
    const transactionNumber = db.prepare("SELECT COALESCE(MAX(id), 0) + 1 AS next FROM sales").get() as { next: number };
    const receiptNo = `RCPT-${String(transactionNumber.next).padStart(6, "0")}`;
    const createdAt = new Date().toISOString();
    const saleRow = db.prepare("INSERT INTO sales (receipt_no, cashier_id, total_amount, payment_method, amount_paid, change_given, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .run(receiptNo, cashier.id, total, sale.paymentMethod, sale.amountPaid, sale.amountPaid - total, createdAt);
    const saleId = Number(saleRow.lastInsertRowid);
    const receiptItems: Receipt["items"] = [];
    for (const line of resolved) {
      const batches = db.prepare("SELECT id, product_id, batch_no, expiry_date, quantity, cost_price FROM batches WHERE product_id = ? ORDER BY expiry_date ASC, id ASC").all(line.product.id) as Array<{ id: number; product_id: number; batch_no: string; expiry_date: string; quantity: number; cost_price: number }>;
      const allocations = allocateFefo(line.product.id, line.quantity, batches, today());
      for (const allocation of allocations) {
        const update = db.prepare("UPDATE batches SET quantity = quantity - ? WHERE id = ? AND quantity >= ?").run(allocation.quantity, allocation.batchId, allocation.quantity);
        if (update.changes !== 1) throw new Error(`Stock changed while allocating ${line.product.name}. The transaction was rolled back.`);
        db.prepare("INSERT INTO sale_items (sale_id, batch_id, product_id, quantity, unit_price, line_total) VALUES (?, ?, ?, ?, ?, ?)")
          .run(saleId, allocation.batchId, line.product.id, allocation.quantity, line.product.unit_price, allocation.quantity * line.product.unit_price);
        receiptItems.push({ name: line.product.name, genericName: line.product.generic_name, quantity: allocation.quantity, unitPrice: line.product.unit_price, lineTotal: allocation.quantity * line.product.unit_price, batchNo: allocation.batchNo, expiryDate: allocation.expiryDate });
      }
    }
    writeAudit(cashier.id, "SALE_CREATED", { saleId, receiptNo, total, paymentMethod: sale.paymentMethod, itemCount: receiptItems.reduce((sum, item) => sum + item.quantity, 0), fefo: receiptItems.map((item) => ({ batchNo: item.batchNo, quantity: item.quantity, expiryDate: item.expiryDate })) });
    recordSaleToDrawer(cashier, total, sale.paymentMethod, receiptNo);
    return { saleId, receiptNo, createdAt, cashier: cashier.name, paymentMethod: sale.paymentMethod, amountPaid: sale.amountPaid, changeGiven: sale.amountPaid - total, total, items: receiptItems };
  });
  return create(parsed);
}

export function getReceipt(saleId: number): Receipt | undefined {
  const sale = db.prepare(`SELECT s.id, s.receipt_no, s.created_at, s.payment_method, s.amount_paid, s.change_given, s.total_amount, u.name AS cashier FROM sales s JOIN users u ON u.id = s.cashier_id WHERE s.id = ?`).get(saleId) as { id: number; receipt_no: string; created_at: string; payment_method: PaymentMethod; amount_paid: number; change_given: number; total_amount: number; cashier: string } | undefined;
  if (!sale) return undefined;
  const items = db.prepare(`SELECT p.name, p.generic_name AS genericName, si.quantity, si.unit_price AS unitPrice, si.line_total AS lineTotal, b.batch_no AS batchNo, b.expiry_date AS expiryDate FROM sale_items si JOIN products p ON p.id = si.product_id JOIN batches b ON b.id = si.batch_id WHERE si.sale_id = ? ORDER BY si.id`).all(saleId) as Receipt["items"];
  return { saleId: sale.id, receiptNo: sale.receipt_no, createdAt: sale.created_at, cashier: sale.cashier, paymentMethod: sale.payment_method, amountPaid: sale.amount_paid, changeGiven: sale.change_given, total: sale.total_amount, items };
}
