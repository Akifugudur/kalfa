import React, { useState } from 'react';
import {
  Image, KeyboardAvoidingView, Platform, ScrollView, Text, TouchableOpacity, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import FormField from '../../components/FormField';
import { useAuth } from '../../auth/AuthContext';
import { PASSWORD_MIN, validatePassword, validateUsername } from '../../auth/validation';
import { authStyles as styles } from './authStyles';

export default function SetupScreen() {
  const { setup, retryStartup, setupTokenRequired } = useAuth();
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [passwordAgain, setPasswordAgain] = useState('');
  const [setupToken, setSetupToken] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [failedOnServer, setFailedOnServer] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSetup = async () => {
    if (submitting) return;
    const problem =
      (setupTokenRequired && !setupToken.trim() && 'Kurulum anahtarını girin') ||
      (!fullName.trim() && 'Adınızı girin') ||
      validateUsername(username) ||
      validatePassword(password) ||
      (password !== passwordAgain && 'Şifreler eşleşmiyor') ||
      null;
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await setup({
        full_name: fullName.trim(),
        username: username.trim().toLowerCase(),
        password,
        ...(setupTokenRequired ? { setup_token: setupToken.trim() } : {}),
      });
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Hesap oluşturulamadı');
      setFailedOnServer(true);
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.headerSection}>
            <Image
              source={require('../../../assets/logo.png')}
              style={styles.logo}
              resizeMode="contain"
            />
            <Text style={styles.title}>Hoş geldin!</Text>
            <Text style={styles.subtitle}>
              Önce dükkan sahibi hesabını oluşturalım. Çalışanlarına daha sonra Ayarlar'dan hesap açabilirsin.
            </Text>
          </View>

          <View style={styles.form}>
            {setupTokenRequired && (
              <FormField
                label="KURULUM ANAHTARI"
                value={setupToken}
                onChangeText={setSetupToken}
                placeholder="Sunucu yöneticisinden alın"
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
              />
            )}
            <FormField
              label="AD SOYAD"
              value={fullName}
              onChangeText={setFullName}
              placeholder="Ad Soyad"
              autoComplete="name"
              textContentType="name"
            />
            <FormField
              label="KULLANICI ADI"
              value={username}
              onChangeText={setUsername}
              placeholder="ör. ahmet"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="username"
              textContentType="username"
            />
            <FormField
              label={`ŞİFRE (EN AZ ${PASSWORD_MIN} KARAKTER)`}
              value={password}
              onChangeText={setPassword}
              placeholder="Şifre"
              secureTextEntry
              autoCapitalize="none"
              autoComplete="new-password"
              textContentType="newPassword"
            />
            <FormField
              label="ŞİFRE (TEKRAR)"
              value={passwordAgain}
              onChangeText={setPasswordAgain}
              placeholder="Şifre"
              secureTextEntry
              autoCapitalize="none"
              autoComplete="new-password"
              textContentType="newPassword"
              returnKeyType="go"
              onSubmitEditing={handleSetup}
            />
            {error && <Text style={styles.error}>{error}</Text>}
          </View>

          <TouchableOpacity
            style={[styles.primaryBtn, submitting && styles.primaryBtnDisabled]}
            onPress={handleSetup}
            disabled={submitting}
          >
            <Text style={styles.primaryBtnText}>{submitting ? 'Oluşturuluyor…' : 'Hesabı oluştur'}</Text>
          </TouchableOpacity>

          {failedOnServer && (
            // E.g. someone else finished the setup meanwhile: check again.
            <TouchableOpacity style={styles.linkBtn} onPress={retryStartup}>
              <Text style={styles.linkText}>Kurulum yapıldıysa giriş ekranına geç</Text>
            </TouchableOpacity>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
