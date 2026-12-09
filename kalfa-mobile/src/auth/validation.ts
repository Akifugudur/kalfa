// Client-side checks mirroring the backend rules (app/schemas/auth.py).
export const PASSWORD_MIN = 8;
const USERNAME_RE = /^[a-z0-9._-]{3,50}$/;

export function validateUsername(value: string): string | null {
  if (!USERNAME_RE.test(value.trim().toLowerCase())) {
    return "Kullanıcı adı 3-50 karakter olmalı; yalnızca harf (a-z), rakam, '.', '_' ve '-' içerebilir";
  }
  return null;
}

export function validatePassword(value: string): string | null {
  if (value.length < PASSWORD_MIN) return `Şifre en az ${PASSWORD_MIN} karakter olmalı`;
  return null;
}
