import type { FefoAllocation, FefoBatch } from "./types.js";

/**
 * Allocates product stock in ascending expiry order. Expired batches are never eligible.
 * The caller must perform all resulting updates inside a single SQLite transaction.
 */
export function allocateFefo(productId: number, requestedQuantity: number, batches: FefoBatch[], today: string): FefoAllocation[] {
  if (!Number.isInteger(requestedQuantity) || requestedQuantity <= 0) throw new Error("Sale quantity must be a positive whole number.");
  let remaining = requestedQuantity;
  const allocations: FefoAllocation[] = [];
  const orderedBatches = [...batches]
    .filter((batch) => batch.product_id === productId && batch.quantity > 0 && batch.expiry_date >= today)
    .sort((a, b) => a.expiry_date.localeCompare(b.expiry_date) || a.id - b.id);

  for (const batch of orderedBatches) {
    if (remaining === 0) break;
    const quantity = Math.min(remaining, batch.quantity);
    allocations.push({ batchId: batch.id, productId, batchNo: batch.batch_no, expiryDate: batch.expiry_date, quantity, costPrice: batch.cost_price });
    remaining -= quantity;
  }

  if (remaining > 0) throw new Error(`Insufficient non-expired stock for product ${productId}. Requested ${requestedQuantity}, short by ${remaining}.`);
  return allocations;
}
