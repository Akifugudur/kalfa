import React from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import type { TextInputProps } from 'react-native';
import { Colors, FontSize, Radius, Spacing } from '../theme/colors';

interface FormFieldProps extends TextInputProps {
  label: string;
  height?: number;
}

/** Labelled text input in the style of the onboarding and settings forms. */
export default function FormField({ label, height = 50, style, ...input }: FormFieldProps) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        placeholderTextColor={Colors.textTertiary}
        {...input}
        style={[styles.input, { height }, style]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: Spacing.xs },
  label: { fontSize: 10, color: Colors.textTertiary, fontWeight: '600', letterSpacing: 0.5 },
  input: {
    borderWidth: 0.5, borderColor: Colors.border, borderRadius: Radius.md,
    padding: Spacing.md, fontSize: FontSize.md, color: Colors.textPrimary,
    backgroundColor: Colors.surface,
  },
});
