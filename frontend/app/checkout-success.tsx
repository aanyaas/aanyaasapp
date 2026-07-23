import { View, Text, StyleSheet, Pressable } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { theme } from "@/src/theme";

export default function CheckoutSuccess() {
  const router = useRouter();
  const { note } = useLocalSearchParams<{ note?: string }>();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.color.surface, justifyContent: "center", alignItems: "center", padding: theme.spacing.xl }}>
      <View style={styles.circle}><Feather name="check" size={40} color={theme.color.onBrandPrimary} /></View>
      <Text style={styles.title}>Order placed</Text>
      <Text style={styles.sub}>
        {note === "stripe_unavailable"
          ? "We couldn't complete online payment. Your order was saved as Cash on Delivery."
          : "Thank you for supporting our artisans. You'll receive updates by email."}
      </Text>
      <Pressable testID="success-view-orders" style={styles.primary} onPress={() => router.replace("/orders")}>
        <Text style={styles.primaryText}>View My Orders</Text>
      </Pressable>
      <Pressable testID="success-continue-shopping" onPress={() => router.replace("/(tabs)")}>
        <Text style={styles.link}>Continue Shopping</Text>
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  circle: { width: 84, height: 84, borderRadius: 999, backgroundColor: theme.color.brand, justifyContent: "center", alignItems: "center", marginBottom: theme.spacing.xl },
  title: { fontFamily: theme.font.display, fontSize: 30, color: theme.color.onSurface },
  sub: { fontFamily: theme.font.text, color: theme.color.onSurfaceSecondary, textAlign: "center", marginTop: theme.spacing.md, marginBottom: theme.spacing.xl, lineHeight: 22 },
  primary: { backgroundColor: theme.color.brand, paddingHorizontal: 32, paddingVertical: 14, borderRadius: theme.radius.md, marginBottom: theme.spacing.md },
  primaryText: { color: theme.color.onBrandPrimary, fontFamily: theme.font.text, letterSpacing: 1 },
  link: { color: theme.color.brand, fontFamily: theme.font.text, padding: theme.spacing.md },
});
