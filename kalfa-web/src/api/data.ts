import { apiClient } from './client';
import type {
  AnalyticsDashboard,
  AuthUser,
  Debt,
  DebtDirection,
  ProductListItem,
  Transaction,
  TransactionType,
  UserCreatePayload,
  UserUpdatePayload,
} from '../types';

export interface ProductQuery {
  search?: string;
  lowStockOnly?: boolean;
  skip: number;
  limit: number;
}

export interface TransactionQuery {
  type?: TransactionType;
  skip: number;
  limit: number;
}

export interface DebtQuery {
  direction: DebtDirection;
  isPaid?: boolean;
}

export const analyticsApi = {
  dashboard: async (year: number, month: number): Promise<AnalyticsDashboard> => {
    const res = await apiClient.get<AnalyticsDashboard>('/analytics/dashboard', {
      params: { year, month },
    });
    return res.data;
  },
};

export const productsApi = {
  list: async ({ search, lowStockOnly, skip, limit }: ProductQuery): Promise<ProductListItem[]> => {
    const res = await apiClient.get<ProductListItem[]>('/products/', {
      params: {
        search: search || undefined,
        low_stock_only: lowStockOnly || undefined,
        skip,
        limit,
      },
    });
    return res.data;
  },
};

export const transactionsApi = {
  list: async ({ type, skip, limit }: TransactionQuery): Promise<Transaction[]> => {
    const res = await apiClient.get<Transaction[]>('/transactions/', {
      params: { type: type || undefined, skip, limit },
    });
    return res.data;
  },
};

export const debtsApi = {
  list: async ({ direction, isPaid }: DebtQuery): Promise<Debt[]> => {
    const res = await apiClient.get<Debt[]>('/debts/', {
      params: { direction, is_paid: isPaid },
    });
    return res.data;
  },
};

export const usersApi = {
  list: async (): Promise<AuthUser[]> => {
    const res = await apiClient.get<AuthUser[]>('/users/');
    return res.data;
  },

  create: async (data: UserCreatePayload): Promise<AuthUser> => {
    const res = await apiClient.post<AuthUser>('/users/', data);
    return res.data;
  },

  update: async (id: string, data: UserUpdatePayload): Promise<AuthUser> => {
    const res = await apiClient.patch<AuthUser>(`/users/${id}`, data);
    return res.data;
  },
};
