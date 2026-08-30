import assert from "node:assert/strict";
import { allocateFefo } from "../server/fefo.js";

const batches = [
  { id: 1, product_id: 8, batch_no: "NEWER-01", expiry_date: "2027-12-01", quantity: 20, cost_price: 6.5 },
  { id: 2, product_id: 8, batch_no: "EXPIRED-01", expiry_date: "2026-01-01", quantity: 10, cost_price: 6.1 },
  { id: 3, product_id: 8, batch_no: "FIRST-01", expiry_date: "2026-09-05", quantity: 3, cost_price: 5.9 },
  { id: 4, product_id: 8, batch_no: "SECOND-01", expiry_date: "2026-11-20", quantity: 6, cost_price: 6.2 },
];

const allocations = allocateFefo(8, 7, batches, "2026-08-27");
assert.deepEqual(allocations.map((allocation) => [allocation.batchNo, allocation.quantity]), [["FIRST-01", 3], ["SECOND-01", 4]]);
assert.equal(allocations.reduce((sum, allocation) => sum + allocation.quantity, 0), 7);
assert.throws(() => allocateFefo(8, 30, batches, "2026-08-27"), /Insufficient non-expired stock/);
assert.throws(() => allocateFefo(8, 0, batches, "2026-08-27"), /positive whole number/);

console.log("FEFO allocation tests passed.");
