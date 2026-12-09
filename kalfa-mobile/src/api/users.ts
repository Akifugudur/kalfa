import { apiClient } from './client';
import type { AuthUser, CreateUserPayload, UpdateUserPayload } from '../types/api';

// Owner-only endpoints.
export const usersApi = {
  list: async () => {
    const res = await apiClient.get<AuthUser[]>('/users/');
    return res.data;
  },

  create: async (data: CreateUserPayload) => {
    const res = await apiClient.post<AuthUser>('/users/', data);
    return res.data;
  },

  update: async (id: string, data: UpdateUserPayload) => {
    const res = await apiClient.patch<AuthUser>(`/users/${id}`, data);
    return res.data;
  },
};
