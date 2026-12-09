import React, { useState } from 'react';
import {
  Image, KeyboardAvoidingView, Platform, ScrollView, Text, TouchableOpacity, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import FormField from '../../components/FormField';
import { useAuth } from '../../auth/AuthContext';
import { authStyles as styles } from './authStyles';

export default function LoginScreen() {
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleLogin = async () => {
    if (submitting) return;
    if (!username.trim() || !password) {
      setError('Kullanıcı adı ve şifre girin');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await login({ username: username.trim(), password });
      // On success the navigator switches to the app; this screen unmounts.
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Giriş yapılamadı');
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
            <Text style={styles.title}>Giriş yap</Text>
            <Text style={styles.subtitle}>Dükkan hesabınla devam et.</Text>
          </View>

          <View style={styles.form}>
            <FormField
              label="KULLANICI ADI"
              value={username}
              onChangeText={setUsername}
              placeholder="ör. ahmet"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="username"
              textContentType="username"
              returnKeyType="next"
            />
            <FormField
              label="ŞİFRE"
              value={password}
              onChangeText={setPassword}
              placeholder="Şifre"
              secureTextEntry
              autoCapitalize="none"
              autoComplete="password"
              textContentType="password"
              returnKeyType="go"
              onSubmitEditing={handleLogin}
            />
            {error && <Text style={styles.error}>{error}</Text>}
          </View>

          <TouchableOpacity
            style={[styles.primaryBtn, submitting && styles.primaryBtnDisabled]}
            onPress={handleLogin}
            disabled={submitting}
          >
            <Text style={styles.primaryBtnText}>{submitting ? 'Giriş yapılıyor…' : 'Giriş yap'}</Text>
          </TouchableOpacity>

          <Text style={styles.hint}>Hesabın yoksa dükkan sahibinden iste.</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
