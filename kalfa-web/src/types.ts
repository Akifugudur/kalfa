// Shapes of the Kalfa API responses used by the panel (see kalfa-backend/app/schemas).

export type Role = 'owner' | 'staff';

export interface AuthUser {
  id: string;
  username: string;
  full_name: string;
  role: Role;
  is_active: boolean;
  created_at: string;
}

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: 'bearer';
  expires_in: number;
  user: AuthUser;
}

export interface AuthStatus {
  setup_required: boolean;
  /** The server needs its SETUP_TOKEN to create the first owner. */
  setup_token_required?: boolean;
}

export interface LoginPayload {
  username: string;
  password: string;
}

export interface NewUserFields {
  username: string;
  full_name: string;
  password: string;
}

export interface SetupPayload extends NewUserFields {
  /** Only sent when the server requires a setup token. */
  setup_token?: string;
}

export interface UserCreatePayload extends NewUserFields {
  role: Role;
}

export interface UserUpdatePayload {
  full_name?: string;
  role?: Role;
  is_active?: boolean;
  password?: string;
}

export interface ProductListItem {
  id: string;
  name: string;
  stock_quantity: number;
  sale_price: number;
  is_low_stock: boolean;
  unit: string;
}

export type TransactionType = 'sale' | 'collection' | 'expense' | 'other_income';
export type PaymentMethod = 'cash' | 'credit';

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number;
  note: string | null;
  category: string | null;
  product_id: string | null;
  quantity: number | null;
  purchase_price_snapshot: number | null;
  sale_price_snapshot: number | null;
  profit: number | null;
  payment_method: PaymentMethod;
  related_person: string | null;
  related_debt_id: string | null;
  transaction_date: string;
  created_at: string;
  is_income: boolean;
}

export type DebtDirection = 'i_owe' | 'they_owe';
export type DebtType = 'person' | 'credit_card' | 'supplier' | 'other';

export interface Debt {
  id: string;
  direction: DebtDirection;
  debt_type: DebtType;
  person_name: string;
  amount: number;
  remaining_amount: number;
  due_date: string | null;
  is_paid: boolean;
  note: string | null;
  created_at: string;
  updated_at: string;
}

export interface MonthlySummary {
  year: number;
  month: number;
  total_sales: number;
  total_expenses: number;
  total_income: number;
  net_profit: number;
  sale_count: number;
  expense_count: number;
}

export interface ProductStat {
  product_id: string;
  product_name: string;
  total_quantity: number;
  total_revenue: number;
  total_profit: number;
}

export interface CategoryStat {
  category: string;
  total_amount: number;
}

export interface LowStockProduct {
  id: string;
  name: string;
  stock_quantity: number;
  low_stock_threshold: number;
  unit: string;
}

export interface AnalyticsDashboard {
  summary: MonthlySummary;
  top_products: ProductStat[];
  expense_by_category: CategoryStat[];
  low_stock_products: LowStockProduct[];
}
