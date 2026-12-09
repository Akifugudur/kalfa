import { StyleSheet } from 'react-native';
import { Colors, FontSize, Radius, Spacing } from '../../theme/colors';

// Shared look of the login and setup screens (based on OnboardingScreen).
export const authStyles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  scroll: {
    flexGrow: 1, padding: Spacing.lg, gap: Spacing.xl,
    width: '100%', maxWidth: 480, alignSelf: 'center',
  },
  headerSection: { gap: Spacing.xs, marginTop: Spacing.xxxl },
  logo: { width: '70%', height: 70, alignSelf: 'center', marginBottom: Spacing.md },
  title: { fontSize: 26, fontWeight: '700', color: Colors.textPrimary },
  subtitle: { fontSize: FontSize.md, color: Colors.textSecondary, lineHeight: 20 },
  form: { gap: Spacing.md },
  error: {
    fontSize: FontSize.sm, color: Colors.dangerDark, backgroundColor: Colors.dangerLight,
    borderRadius: Radius.md, padding: Spacing.md, overflow: 'hidden',
  },
  primaryBtn: {
    height: 52, borderRadius: Radius.md, backgroundColor: Colors.primary,
    alignItems: 'center', justifyContent: 'center',
  },
  primaryBtnDisabled: { opacity: 0.6 },
  primaryBtnText: { fontSize: FontSize.md, fontWeight: '700', color: Colors.white },
  linkBtn: { alignItems: 'center', paddingVertical: Spacing.sm },
  linkText: { fontSize: FontSize.sm, color: Colors.accent, fontWeight: '500' },
  hint: { fontSize: FontSize.sm, color: Colors.textTertiary, textAlign: 'center' },
});
