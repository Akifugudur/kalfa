import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Card from './Card';
import FormField from './FormField';
import SectionLabel from './SectionLabel';
import { usersApi } from '../api/users';
import { useApi } from '../hooks/useApi';
import { validatePassword, validateUsername } from '../auth/validation';
import { Colors, FontSize, Radius, Spacing } from '../theme/colors';
import type { AuthUser, UserRole } from '../types/api';

export const ROLE_LABELS: Record<UserRole, string> = {
  owner: 'Dükkan sahibi',
  staff: 'Personel',
};

interface UsersSectionProps {
  currentUserId: string;
  /** Changing one's own password ends all of one's sessions on the server. */
  onOwnPasswordChanged: () => void;
}

type RowMessage = { userId: string; text: string; tone: 'error' | 'ok' };

function errorText(e: unknown, fallback: string): string {
  return e instanceof Error ? e.message : fallback;
}

/** Owner-only: list users, add one, (de)activate, reset a password. */
export default function UsersSection({ currentUserId, onOwnPasswordChanged }: UsersSectionProps) {
  const { data: users, loading, error, refetch } = useApi(() => usersApi.list(), []);

  // New user form
  const [showForm, setShowForm] = useState(false);
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('staff');
  const [formError, setFormError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  // Per-user actions
  const [resetFor, setResetFor] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rowMessage, setRowMessage] = useState<RowMessage | null>(null);

  const resetForm = () => {
    setFullName(''); setUsername(''); setPassword(''); setRole('staff'); setFormError(null);
  };

  const handleCreate = async () => {
    if (creating) return;
    const problem =
      (!fullName.trim() && 'Ad soyad girin') ||
      validateUsername(username) ||
      validatePassword(password) ||
      null;
    if (problem) { setFormError(problem); return; }
    setCreating(true);
    setFormError(null);
    try {
      await usersApi.create({
        full_name: fullName.trim(),
        username: username.trim().toLowerCase(),
        password,
        role,
      });
      resetForm();
      setShowForm(false);
      refetch();
    } catch (e: unknown) {
      setFormError(errorText(e, 'Kullanıcı eklenemedi'));
    } finally {
      setCreating(false);
    }
  };

  const toggleActive = async (u: AuthUser) => {
    setBusyId(u.id);
    setRowMessage(null);
    try {
      await usersApi.update(u.id, { is_active: !u.is_active });
      refetch();
    } catch (e: unknown) {
      setRowMessage({ userId: u.id, text: errorText(e, 'İşlem başarısız'), tone: 'error' });
    } finally {
      setBusyId(null);
    }
  };

  const openReset = (u: AuthUser) => {
    setRowMessage(null);
    setNewPassword('');
    setResetFor((current) => (current === u.id ? null : u.id));
  };

  const handleResetPassword = async (u: AuthUser) => {
    const problem = validatePassword(newPassword);
    if (problem) {
      setRowMessage({ userId: u.id, text: problem, tone: 'error' });
      return;
    }
    setBusyId(u.id);
    setRowMessage(null);
    try {
      await usersApi.update(u.id, { password: newPassword });
      setResetFor(null);
      setNewPassword('');
      if (u.id === currentUserId) {
        onOwnPasswordChanged();
        return;
      }
      setRowMessage({
        userId: u.id,
        text: 'Şifre değiştirildi. Kullanıcının açık oturumları kapatıldı.',
        tone: 'ok',
      });
    } catch (e: unknown) {
      setRowMessage({ userId: u.id, text: errorText(e, 'Şifre değiştirilemedi'), tone: 'error' });
    } finally {
      setBusyId(null);
    }
  };

  const list = users ?? [];

  return (
    <>
      <SectionLabel
        label="Kullanıcılar"
        actionLabel={showForm ? 'Vazgeç' : '+ Ekle'}
        onAction={() => { setShowForm((v) => !v); resetForm(); }}
      />

      {showForm && (
        <Card style={styles.form}>
          <FormField label="AD SOYAD" value={fullName} onChangeText={setFullName} placeholder="ör. Ahmet Yılmaz" height={46} />
          <FormField
            label="KULLANICI ADI"
            value={username}
            onChangeText={setUsername}
            placeholder="ör. ahmet"
            autoCapitalize="none"
            autoCorrect={false}
            height={46}
          />
          <FormField
            label="ŞİFRE (EN AZ 8 KARAKTER)"
            value={password}
            onChangeText={setPassword}
            placeholder="Şifre"
            secureTextEntry
            autoCapitalize="none"
            autoComplete="new-password"
            height={46}
          />
          <View style={styles.roleRow}>
            {(['staff', 'owner'] as const).map((r) => (
              <TouchableOpacity
                key={r}
                style={[styles.roleChip, role === r && styles.roleChipActive]}
                onPress={() => setRole(r)}
              >
                <Text style={[styles.roleChipText, role === r && styles.roleChipTextActive]}>
                  {ROLE_LABELS[r]}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          {formError && <Text style={styles.errorText}>{formError}</Text>}
          <TouchableOpacity style={[styles.primaryBtn, creating && styles.disabled]} onPress={handleCreate} disabled={creating}>
            <Text style={styles.primaryBtnText}>{creating ? 'Ekleniyor…' : 'Kullanıcı Ekle'}</Text>
          </TouchableOpacity>
        </Card>
      )}

      <Card>
        {loading && !users ? (
          <ActivityIndicator color={Colors.accent} style={{ paddingVertical: Spacing.md }} />
        ) : error && !users ? (
          <Text style={styles.emptyText}>{error}</Text>
        ) : list.length === 0 ? (
          <Text style={styles.emptyText}>Henüz kullanıcı yok</Text>
        ) : (
          list.map((u, i) => {
            const isSelf = u.id === currentUserId;
            const busy = busyId === u.id;
            const message = rowMessage?.userId === u.id ? rowMessage : null;
            return (
              <View key={u.id} style={[styles.row, i < list.length - 1 && styles.rowBorder]}>
                <View style={styles.rowTop}>
                  <View style={[styles.avatar, !u.is_active && styles.avatarInactive]}>
                    <Text style={styles.avatarText}>{(u.full_name[0] ?? '?').toUpperCase()}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.name, !u.is_active && styles.nameInactive]}>
                      {u.full_name}{isSelf ? ' (sen)' : ''}
                    </Text>
                    <Text style={styles.meta}>@{u.username} · {ROLE_LABELS[u.role]}</Text>
                  </View>
                  {!u.is_active && (
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>Pasif</Text>
                    </View>
                  )}
                </View>

                <View style={styles.actions}>
                  <TouchableOpacity onPress={() => openReset(u)} disabled={busy}>
                    <Text style={styles.actionText}>{resetFor === u.id ? 'Vazgeç' : 'Şifre sıfırla'}</Text>
                  </TouchableOpacity>
                  {!isSelf && (
                    <TouchableOpacity onPress={() => toggleActive(u)} disabled={busy}>
                      <Text style={[styles.actionText, u.is_active && { color: Colors.dangerMid }]}>
                        {u.is_active ? 'Pasifleştir' : 'Aktifleştir'}
                      </Text>
                    </TouchableOpacity>
                  )}
                  {busy && <ActivityIndicator size="small" color={Colors.accent} />}
                </View>

                {resetFor === u.id && (
                  <View style={styles.resetBox}>
                    <FormField
                      label="YENİ ŞİFRE"
                      value={newPassword}
                      onChangeText={setNewPassword}
                      placeholder="En az 8 karakter"
                      secureTextEntry
                      autoCapitalize="none"
                      autoComplete="new-password"
                      height={46}
                    />
                    {isSelf && (
                      <Text style={styles.meta}>Şifren değişince yeniden giriş yapman gerekecek.</Text>
                    )}
                    <TouchableOpacity
                      style={[styles.primaryBtn, busy && styles.disabled]}
                      onPress={() => handleResetPassword(u)}
                      disabled={busy}
                    >
                      <Text style={styles.primaryBtnText}>Şifreyi Kaydet</Text>
                    </TouchableOpacity>
                  </View>
                )}

                {message && (
                  <Text style={message.tone === 'error' ? styles.errorText : styles.okText}>
                    {message.text}
                  </Text>
                )}
              </View>
            );
          })
        )}
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  form: { gap: Spacing.md },
  roleRow: { flexDirection: 'row', gap: Spacing.sm },
  roleChip: {
    flex: 1, height: 40, borderRadius: Radius.md, borderWidth: 0.5, borderColor: Colors.border,
    alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.surface,
  },
  roleChipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  roleChipText: { fontSize: FontSize.sm, color: Colors.textSecondary, fontWeight: '500' },
  roleChipTextActive: { color: Colors.white, fontWeight: '600' },
  primaryBtn: {
    height: 44, borderRadius: Radius.md, backgroundColor: Colors.primary,
    alignItems: 'center', justifyContent: 'center',
  },
  primaryBtnText: { fontSize: FontSize.sm, fontWeight: '600', color: Colors.white },
  disabled: { opacity: 0.6 },
  errorText: { fontSize: FontSize.sm, color: Colors.dangerMid },
  okText: { fontSize: FontSize.sm, color: Colors.successMid },
  emptyText: { fontSize: FontSize.sm, color: Colors.textTertiary, textAlign: 'center', paddingVertical: Spacing.md },
  row: { paddingVertical: Spacing.sm, gap: Spacing.sm },
  rowBorder: { borderBottomWidth: 0.5, borderBottomColor: Colors.border },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  avatar: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: Colors.primaryLight, alignItems: 'center', justifyContent: 'center',
  },
  avatarInactive: { backgroundColor: Colors.surfaceSecondary },
  avatarText: { fontSize: FontSize.md, fontWeight: '700', color: Colors.primaryMid },
  name: { fontSize: FontSize.md, fontWeight: '600', color: Colors.textPrimary },
  nameInactive: { color: Colors.textTertiary },
  meta: { fontSize: FontSize.xs, color: Colors.textTertiary },
  badge: {
    paddingHorizontal: Spacing.sm, paddingVertical: 2, borderRadius: Radius.full,
    backgroundColor: Colors.surfaceSecondary,
  },
  badgeText: { fontSize: FontSize.xs, color: Colors.textSecondary, fontWeight: '600' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: Spacing.lg, paddingLeft: 36 + Spacing.md },
  actionText: { fontSize: FontSize.sm, color: Colors.accent, fontWeight: '500' },
  resetBox: { gap: Spacing.sm, paddingLeft: 36 + Spacing.md },
});
