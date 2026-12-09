import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

// Only the refresh token is persisted; the access token lives in memory.
// SecureStore has no web implementation, so the browser build uses
// localStorage instead.
const REFRESH_TOKEN_KEY = 'kalfa.refresh_token';

const isWeb = Platform.OS === 'web';

function webStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    // Storage can be blocked (e.g. some private browsing modes).
    return null;
  }
}

export async function loadRefreshToken(): Promise<string | null> {
  try {
    if (isWeb) return webStorage()?.getItem(REFRESH_TOKEN_KEY) ?? null;
    return await SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export async function saveRefreshToken(token: string): Promise<void> {
  if (isWeb) {
    try {
      webStorage()?.setItem(REFRESH_TOKEN_KEY, token);
    } catch {
      // Not persisted: the session simply ends when the page is closed.
    }
    return;
  }
  await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, token);
}

export async function deleteRefreshToken(): Promise<void> {
  try {
    if (isWeb) {
      webStorage()?.removeItem(REFRESH_TOKEN_KEY);
      return;
    }
    await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
  } catch {
    // Nothing stored or storage unavailable: nothing to remove.
  }
}
