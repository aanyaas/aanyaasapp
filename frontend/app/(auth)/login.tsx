import { useState } from "react";
import { View, Text, TextInput, Pressable, StyleSheet, KeyboardAvoidingView, Platform, ScrollView, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Link, useRouter } from "expo-router";
import { useApp } from "@/src/AppContext";
import { theme } from "@/src/theme";

export default function Login() {
  const { login } = useApp();
  const router = useRouter();
  const [email, setEmail] = useState("demo@artisanaura.com");
  const [password, setPassword] = useState("Demo@1234");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const onLogin = async () => {
    setErr(null); setLoading(true);
    try { await login(email.trim(), password); router.replace("/(tabs)"); }
    catch (e: any) { setErr(e.message || "Login failed"); }
    finally { setLoading(false); }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.color.surface }}>
      <View style={styles.heroWrap}>
        <Image source="https://images.pexels.com/photos/10474291/pexels-photo-10474291.jpeg?w=900" style={StyleSheet.absoluteFill} contentFit="cover" />
        <LinearGradient colors={["transparent", "rgba(44,40,38,0.85)"]} style={StyleSheet.absoluteFill} />
        <SafeAreaView style={styles.heroInner}>
          <Text style={styles.brandMark}>ARTISAN AURA</Text>
          <Text style={styles.heroTitle}>Wearable art{"\n"}from patient hands.</Text>
        </SafeAreaView>
      </View>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
          <Text style={styles.formTitle}>Welcome back</Text>
          <Text style={styles.formSub}>Sign in to continue your journey.</Text>
          <TextInput
            testID="login-email-input" placeholder="Email" placeholderTextColor={theme.color.muted}
            value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address"
            style={styles.input}
          />
          <TextInput
            testID="login-password-input" placeholder="Password" placeholderTextColor={theme.color.muted}
            value={password} onChangeText={setPassword} secureTextEntry style={styles.input}
          />
          {err ? <Text style={styles.err}>{err}</Text> : null}
          <Pressable testID="login-submit-button" onPress={onLogin} disabled={loading} style={({ pressed }) => [styles.primary, pressed && { opacity: 0.85 }]}>
            {loading ? <ActivityIndicator color={theme.color.onBrandPrimary} /> : <Text style={styles.primaryText}>Sign In</Text>}
          </Pressable>
          <View style={{ height: 12 }} />
          <Link href="/(auth)/register" asChild>
            <Pressable testID="go-to-register-link"><Text style={styles.linkText}>New here? Create an account</Text></Pressable>
          </Link>
          <Text style={styles.demoNote}>Demo · demo@artisanaura.com / Demo@1234</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  heroWrap: { height: 300, overflow: "hidden" },
  heroInner: { flex: 1, justifyContent: "space-between", padding: theme.spacing.xl },
  brandMark: { color: theme.color.onSurfaceInverse, fontSize: 12, letterSpacing: 4, fontFamily: theme.font.text },
  heroTitle: { color: theme.color.onSurfaceInverse, fontSize: 32, fontFamily: theme.font.display, lineHeight: 40 },
  form: { padding: theme.spacing.xl, gap: theme.spacing.md },
  formTitle: { fontSize: 28, fontFamily: theme.font.display, color: theme.color.onSurface, marginTop: theme.spacing.md },
  formSub: { fontFamily: theme.font.text, color: theme.color.onSurfaceSecondary, marginBottom: theme.spacing.lg },
  input: { borderWidth: 1, borderColor: theme.color.border, paddingVertical: 14, paddingHorizontal: 16, borderRadius: theme.radius.md, fontFamily: theme.font.text, color: theme.color.onSurface, fontSize: 15 },
  primary: { backgroundColor: theme.color.brand, paddingVertical: 16, alignItems: "center", borderRadius: theme.radius.md, marginTop: theme.spacing.md },
  primaryText: { color: theme.color.onBrandPrimary, fontFamily: theme.font.text, fontSize: 15, letterSpacing: 1 },
  linkText: { textAlign: "center", color: theme.color.brand, fontFamily: theme.font.text },
  err: { color: theme.color.error, fontFamily: theme.font.text, textAlign: "center" },
  demoNote: { textAlign: "center", color: theme.color.muted, fontFamily: theme.font.text, fontSize: 12, marginTop: theme.spacing.xl },
});
