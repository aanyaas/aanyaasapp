import { View, Text, StyleSheet, Pressable } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { theme } from "@/src/theme";

export default function CheckoutCancel() {
  const router = useRouter();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.color.surface, justifyContent: "center", alignItems: "center", padding: theme.spacing.xl }}>
      <Feather name="x-circle" size={64} color={theme.color.error} />
      <Text style={styles.title}>Payment cancelled</Text>
      <Text style={styles.sub}>Your cart is safe. You can try again anytime.</Text>
      <Pressable style={styles.primary} onPress={() => router.replace("/(tabs)/cart")}>
        <Text style={styles.primaryText}>Back to Cart</Text>
      </Pressable>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  title: { fontFamily: theme.font.display, fontSize: 28, marginTop: theme.spacing.lg, color: theme.color.onSurface },
  sub: { fontFamily: theme.font.text, color: theme.color.onSurfaceSecondary, marginTop: theme.spacing.sm, textAlign: "center" },
  primary: { backgroundColor: theme.color.brand, paddingHorizontal: 32, paddingVertical: 14, borderRadius: theme.radius.md, marginTop: theme.spacing.xl },
  primaryText: { color: theme.color.onBrandPrimary, fontFamily: theme.font.text, letterSpacing: 1 },
});
