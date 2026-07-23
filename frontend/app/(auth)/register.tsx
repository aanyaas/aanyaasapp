import { useState } from "react";
import { View, Text, TextInput, Pressable, StyleSheet, KeyboardAvoidingView, Platform, ScrollView, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Link, useRouter } from "expo-router";
import { useApp } from "@/src/AppContext";
import { theme } from "@/src/theme";

export default function Register() {
  const { register } = useApp();
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const onSubmit = async () => {
    setErr(null);
    if (!name.trim() || !email.trim() || password.length < 6) { setErr("Please fill all fields (password ≥ 6 chars)."); return; }
    setLoading(true);
    try { await register(name.trim(), email.trim(), password); router.replace("/(tabs)"); }
    catch (e: any) { setErr(e.message || "Registration failed"); }
    finally { setLoading(false); }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.color.surface }}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
          <Text style={styles.brandMark}>ARTISAN AURA</Text>
          <Text style={styles.title}>Create an{"\n"}account.</Text>
          <Text style={styles.sub}>Join the community of collectors.</Text>
          <TextInput testID="register-name-input" placeholder="Full name" placeholderTextColor={theme.color.muted} value={name} onChangeText={setName} style={styles.input} />
          <TextInput testID="register-email-input" placeholder="Email" placeholderTextColor={theme.color.muted} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" style={styles.input} />
          <TextInput testID="register-password-input" placeholder="Password" placeholderTextColor={theme.color.muted} value={password} onChangeText={setPassword} secureTextEntry style={styles.input} />
          {err ? <Text style={styles.err}>{err}</Text> : null}
          <Pressable testID="register-submit-button" onPress={onSubmit} disabled={loading} style={({ pressed }) => [styles.primary, pressed && { opacity: 0.85 }]}>
            {loading ? <ActivityIndicator color={theme.color.onBrandPrimary} /> : <Text style={styles.primaryText}>Create Account</Text>}
          </Pressable>
          <Link href="/(auth)/login" asChild>
            <Pressable testID="go-to-login-link"><Text style={styles.linkText}>Already have an account? Sign in</Text></Pressable>
          </Link>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  form: { padding: theme.spacing.xl, gap: theme.spacing.md },
  brandMark: { color: theme.color.brand, fontSize: 12, letterSpacing: 4, fontFamily: theme.font.text, marginTop: theme.spacing.lg },
  title: { fontSize: 36, fontFamily: theme.font.display, color: theme.color.onSurface, lineHeight: 44, marginTop: theme.spacing.md },
  sub: { fontFamily: theme.font.text, color: theme.color.onSurfaceSecondary, marginBottom: theme.spacing.lg },
  input: { borderWidth: 1, borderColor: theme.color.border, paddingVertical: 14, paddingHorizontal: 16, borderRadius: theme.radius.md, fontFamily: theme.font.text, color: theme.color.onSurface, fontSize: 15 },
  primary: { backgroundColor: theme.color.brand, paddingVertical: 16, alignItems: "center", borderRadius: theme.radius.md, marginTop: theme.spacing.md },
  primaryText: { color: theme.color.onBrandPrimary, fontFamily: theme.font.text, fontSize: 15, letterSpacing: 1 },
  linkText: { textAlign: "center", color: theme.color.brand, fontFamily: theme.font.text, marginTop: theme.spacing.md },
  err: { color: theme.color.error, fontFamily: theme.font.text, textAlign: "center" },
});
