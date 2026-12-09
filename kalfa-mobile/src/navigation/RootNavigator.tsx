import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { createStackNavigator } from '@react-navigation/stack';
import { shopApi } from '../api/shop';
import { useAuth } from '../auth/AuthContext';
import TabNavigator from './TabNavigator';
import LoginScreen from '../screens/auth/LoginScreen';
import SetupScreen from '../screens/auth/SetupScreen';
import OnboardingScreen from '../screens/OnboardingScreen';
import SettingsScreen from '../screens/SettingsScreen';
import PlusModal from '../modals/PlusModal';
import MinusModal from '../modals/MinusModal';
import SaleModal from '../modals/SaleModal';
import CollectionModal from '../modals/CollectionModal';
import ExpenseModal from '../modals/ExpenseModal';
import ProductDetailScreen from '../screens/ProductDetailScreen';
import AddProductScreen from '../screens/AddProductScreen';
import AddDebtScreen from '../screens/AddDebtScreen';
import { Colors, FontSize, Radius, Spacing } from '../theme/colors';
import type { RootStackParamList } from './types';

const Stack = createStackNavigator<RootStackParamList>();

type AppRoute = 'Onboarding' | 'Tabs';

function Splash({ error, onRetry }: { error?: string | null; onRetry?: () => void }) {
  return (
    <View style={styles.splash}>
      <Image
        source={require('../../assets/logo.png')}
        style={{ width: 240, height: 90 }}
        resizeMode="contain"
      />
      {error ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>Sunucuya bağlanılamadı: {error}</Text>
          {onRetry && (
            <TouchableOpacity style={styles.retryBtn} onPress={onRetry}>
              <Text style={styles.retryText}>Tekrar dene</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : (
        <ActivityIndicator color={Colors.accent} size="large" />
      )}
    </View>
  );
}

export default function RootNavigator() {
  const { status, user, isOwner, startupError, retryStartup } = useAuth();
  const [appRoute, setAppRoute] = useState<AppRoute | null>(null);

  // After sign-in: owners finish the shop onboarding first. Onboarding is
  // owner-only on the API, so staff always go straight to the tabs.
  useEffect(() => {
    if (status !== 'signedIn') {
      setAppRoute(null);
      return;
    }
    if (!isOwner) {
      setAppRoute('Tabs');
      return;
    }
    let cancelled = false;
    setAppRoute(null);
    shopApi.get()
      .then((profile) => {
        if (!cancelled) setAppRoute(profile?.onboarding_complete ? 'Tabs' : 'Onboarding');
      })
      .catch(() => {
        if (!cancelled) setAppRoute('Onboarding');
      });
    return () => { cancelled = true; };
  }, [status, user?.id, isOwner]);

  if (status === 'loading') {
    return <Splash error={startupError} onRetry={retryStartup} />;
  }

  if (status === 'setup' || status === 'signedOut') {
    return (
      <Stack.Navigator key={status} screenOptions={{ headerShown: false }}>
        {status === 'setup' ? (
          <Stack.Screen name="Setup" component={SetupScreen} />
        ) : (
          <Stack.Screen name="Login" component={LoginScreen} />
        )}
      </Stack.Navigator>
    );
  }

  if (!appRoute) {
    return <Splash />;
  }

  return (
    // Keyed by user so a different account never inherits screen history.
    <Stack.Navigator
      key={`app-${user?.id}`}
      initialRouteName={appRoute}
      screenOptions={{ headerShown: false }}
    >
      {isOwner && <Stack.Screen name="Onboarding" component={OnboardingScreen} />}
      <Stack.Screen name="Tabs" component={TabNavigator} />
      <Stack.Screen name="Settings" component={SettingsScreen} />

      {/* Modallar — ekranın altından kayar */}
      <Stack.Group
        screenOptions={{
          presentation: 'transparentModal',
          cardOverlayEnabled: true,
          cardStyle: { backgroundColor: 'transparent' },
        }}
      >
        <Stack.Screen name="PlusModal" component={PlusModal} />
        <Stack.Screen name="SaleModal" component={SaleModal} />
        <Stack.Screen name="CollectionModal" component={CollectionModal} />
        <Stack.Screen name="ProductDetail" component={ProductDetailScreen} />
        <Stack.Screen name="AddProduct" component={AddProductScreen} />
        <Stack.Screen name="AddDebt" component={AddDebtScreen} />
        {/* Expenses are owner-only on the API. */}
        {isOwner && <Stack.Screen name="MinusModal" component={MinusModal} />}
        {isOwner && <Stack.Screen name="ExpenseModal" component={ExpenseModal} />}
      </Stack.Group>
    </Stack.Navigator>
  );
}

const styles = StyleSheet.create({
  splash: {
    flex: 1, alignItems: 'center', justifyContent: 'center',
    backgroundColor: Colors.background, gap: 24, padding: Spacing.lg,
  },
  errorBox: { alignItems: 'center', gap: Spacing.md, maxWidth: 360 },
  errorText: { fontSize: FontSize.sm, color: Colors.textSecondary, textAlign: 'center' },
  retryBtn: {
    height: 44, paddingHorizontal: Spacing.xl, borderRadius: Radius.md,
    backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center',
  },
  retryText: { fontSize: FontSize.sm, fontWeight: '600', color: Colors.white },
});
