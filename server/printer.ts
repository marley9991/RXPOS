import { config } from "./config.js";
import type { Receipt } from "./sales.js";

const money = (amount: number) => `GH₵ ${amount.toFixed(2)}`;

export function receiptAsText(receipt: Receipt): string {
  const rule = "------------------------------------------";
  const lines = [
    "PHARMAFLOW PHARMACY",
    "OFFLINE SALES RECEIPT",
    rule,
    `Receipt: ${receipt.receiptNo}`,
    `Date: ${new Date(receipt.createdAt).toLocaleString()}`,
    `Cashier: ${receipt.cashier}`,
    rule,
    ...receipt.items.flatMap((item) => [
      item.name,
      `${item.quantity} x ${money(item.unitPrice)}  ${money(item.lineTotal)}`,
      `Batch ${item.batchNo} · EXP ${item.expiryDate}`,
    ]),
    rule,
    `TOTAL: ${money(receipt.total)}`,
    `PAID:  ${money(receipt.amountPaid)}`,
    `CHANGE: ${money(receipt.changeGiven)}`,
    `Method: ${receipt.paymentMethod.toUpperCase()}`,
    rule,
    "Thank you. Keep this receipt for your records.",
  ];
  return lines.join("\n");
}

export async function printThermalReceipt(receipt: Receipt): Promise<{ printed: boolean; reason?: string }> {
  if (!config.thermalPrinter.enabled || !config.thermalPrinter.interface) return { printed: false, reason: "Thermal printing is disabled or no printer interface is configured." };
  const module = await import("node-thermal-printer") as unknown as { printer: new (options: { type: unknown; interface: string }) => { alignCenter(): void; alignLeft(): void; bold(value: boolean): void; println(text: string): void; cut(): void; execute(): Promise<void> }; types: Record<string, unknown> };
  const printerType = module.types[config.thermalPrinter.type] ?? module.types.EPSON;
  const printer = new module.printer({ type: printerType, interface: config.thermalPrinter.interface });
  printer.alignCenter();
  printer.bold(true);
  printer.println("PHARMAFLOW PHARMACY");
  printer.println("OFFLINE SALES RECEIPT");
  printer.bold(false);
  printer.alignLeft();
  for (const line of receiptAsText(receipt).split("\n").slice(2)) printer.println(line);
  printer.alignCenter();
  printer.println(" ");
  printer.println("Thank you for your visit.");
  printer.cut();
  await printer.execute();
  return { printed: true };
}
