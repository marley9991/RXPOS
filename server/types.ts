export type Role = "admin" | "pharmacist" | "cashier";
export type PaymentMethod = "cash" | "momo" | "vodafone_cash";

export type StaffUser = {
  id: number;
  name: string;
  username: string;
  role: Role;
  must_change_password: number;
};

export type FefoBatch = {
  id: number;
  product_id: number;
  batch_no: string;
  expiry_date: string;
  quantity: number;
  cost_price: number;
};

export type FefoAllocation = {
  batchId: number;
  productId: number;
  batchNo: string;
  expiryDate: string;
  quantity: number;
  costPrice: number;
};
