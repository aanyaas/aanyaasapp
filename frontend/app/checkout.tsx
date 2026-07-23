import { useState } from "react";
import { View, Text, StyleSheet, ScrollView, Pressable, TextInput, ActivityIndicator, KeyboardAvoidingView, Platform } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { api } from "@/src/api";
import { useApp } from "@/src/AppContext";
import { theme } from "@/src/theme";

export default function Checkout() {
  const router = useRouter();
  const { cart, cartTotal, clearCart, token, user } = useApp();
  const [payment, setPayment] = useState<"stripe" | "cod">("stripe");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [address, setAddress] = useState({
    full_name: user?.name || "",
    line1: "", city: "", postal_code: "", country: "US", phone: "",
  });

  const shipping = 6;
  const total = cartTotal + shipping;

  const placeOrder = async () => {
    setErr(null);
    if (!address.full_name || !address.line1 || !address.city || !address.postal_code || !address.phone) {
      setErr("Please complete your shipping address."); return;
    }
    setLoading(true);
    try {
      const items = cart.map(c => ({ product_id: c.product_id, quantity: c.quantity, variant: c.variant, price: c.price }));
      const order = await api<any>("/orders", { method: "POST", token, body: { items, address, payment_method: payment } });
      if (payment === "stripe" && order.stripe_session_url) {
        const result = await WebBrowser.openBrowserAsync(order.stripe_session_url);
        // After browser closes, verify
        try { await api(`/orders/${order.id}/verify`, { method: "POST", token }); } catch {}
        clearCart();
        router.replace({ pathname: "/checkout-success", params: { order_id: order.id } });
      } else if (payment === "stripe") {
        // Stripe unavailable — treat as cod
        clearCart();
        router.replace({ pathname: "/checkout-success", params: { order_id: order.id, note: "stripe_unavailable" } });
      } else {
        clearCart();
        router.replace({ pathname: "/checkout-success", params: { order_id: order.id } });
      }
    } catch (e: any) {
      setErr(e.message || "Order failed");
    } finally { setLoading(false); }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.color.surface }}>
      <SafeAreaView edges={["top"]}>
        <View style={styles.header}>
          <Pressable testID="checkout-back-button" onPress={() => router.back()} style={styles.roundBtn}>
            <Feather name="arrow-left" size={20} color={theme.color.onSurface} />
          </Pressable>
          <Text style={styles.title}>Checkout</Text>
          <View style={styles.roundBtn} />
        </View>
      </SafeAreaView>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: theme.spacing.xl, paddingBottom: 160 }} keyboardShouldPersistTaps="handled">
          <Text style={styles.sectionTitle}>Shipping</Text>
          <TextInput testID="ship-name" placeholder="Full name" placeholderTextColor={theme.color.muted} value={address.full_name} onChangeText={v => setAddress({ ...address, full_name: v })} style={styles.input} />
          <TextInput testID="ship-line1" placeholder="Street address" placeholderTextColor={theme.color.muted} value={address.line1} onChangeText={v => setAddress({ ...address, line1: v })} style={styles.input} />
          <View style={{ flexDirection: "row", gap: theme.spacing.md }}>
            <TextInput testID="ship-city" placeholder="City" placeholderTextColor={theme.color.muted} value={address.city} onChangeText={v => setAddress({ ...address, city: v })} style={[styles.input, { flex: 2 }]} />
            <TextInput testID="ship-zip" placeholder="ZIP" placeholderTextColor={theme.color.muted} value={address.postal_code} onChangeText={v => setAddress({ ...address, postal_code: v })} style={[styles.input, { flex: 1 }]} />
          </View>
          <TextInput testID="ship-phone" placeholder="Phone" placeholderTextColor={theme.color.muted} value={address.phone} onChangeText={v => setAddress({ ...address, phone: v })} keyboardType="phone-pad" style={styles.input} />

          <Text style={[styles.sectionTitle, { marginTop: theme.spacing.xl }]}>Payment</Text>
          <PaymentOption testID="pay-stripe" icon="credit-card" label="Credit / Debit Card" sub="Secured by Stripe" selected={payment === "stripe"} onSelect={() => setPayment("stripe")} />
          <PaymentOption testID="pay-cod" icon="dollar-sign" label="Cash on Delivery" sub="Pay when your parcel arrives" selected={payment === "cod"} onSelect={() => setPayment("cod")} />

          <Text style={[styles.sectionTitle, { marginTop: theme.spacing.xl }]}>Summary</Text>
          <SumRow label="Subtotal" value={`$${cartTotal.toFixed(2)}`} />
          <SumRow label="Shipping" value={`$${shipping.toFixed(2)}`} />
          <View style={styles.divider} />
          <SumRow label="Total" value={`$${total.toFixed(2)}`} bold />

          {err ? <Text style={styles.err}>{err}</Text> : null}
        </ScrollView>
      </KeyboardAvoidingView>
      <View style={styles.stickyBar}>
        <Pressable testID="place-order-button" style={styles.primary} disabled={loading} onPress={placeOrder}>
          {loading ? <ActivityIndicator color={theme.color.onBrandPrimary} /> : <Text style={styles.primaryText}>{payment === "stripe" ? "Pay Now" : "Place Order"} · ${total.toFixed(2)}</Text>}
        </Pressable>
      </View>
    </View>
  );
}

function PaymentOption({ icon, label, sub, selected, onSelect, testID }: any) {
  return (
    <Pressable testID={testID} onPress={onSelect} style={[styles.payOpt, selected && styles.payOptActive]}>
      <Feather name={icon} size={18} color={theme.color.onSurface} />
      <View style={{ flex: 1 }}>
        <Text style={styles.payLabel}>{label}</Text>
        <Text style={styles.paySub}>{sub}</Text>
      </View>
      <View style={[styles.radio, selected && styles.radioActive]}>
        {selected ? <View style={styles.radioDot} /> : null}
      </View>
    </Pressable>
  );
}

function SumRow({ label, value, bold }: any) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: theme.spacing.sm }}>
      <Text style={{ fontFamily: theme.font.text, color: bold ? theme.color.onSurface : theme.color.onSurfaceSecondary, fontSize: bold ? 16 : 14 }}>{label}</Text>
      <Text style={{ fontFamily: bold ? theme.font.display : theme.font.text, fontSize: bold ? 18 : 14, color: theme.color.onSurface }}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: theme.spacing.lg, paddingTop: theme.spacing.sm, paddingBottom: theme.spacing.md, borderBottomWidth: 0.5, borderBottomColor: theme.color.border },
  title: { fontFamily: theme.font.display, fontSize: 22, color: theme.color.onSurface },
  roundBtn: { width: 40, height: 40, borderRadius: 999, justifyContent: "center", alignItems: "center" },
  sectionTitle: { fontFamily: theme.font.display, fontSize: 20, color: theme.color.onSurface, marginBottom: theme.spacing.md },
  input: { borderWidth: 1, borderColor: theme.color.border, paddingVertical: 14, paddingHorizontal: 16, borderRadius: theme.radius.md, fontFamily: theme.font.text, color: theme.color.onSurface, marginBottom: theme.spacing.md, fontSize: 14 },
  payOpt: { flexDirection: "row", alignItems: "center", gap: theme.spacing.md, padding: theme.spacing.lg, borderWidth: 1, borderColor: theme.color.border, borderRadius: theme.radius.md, marginBottom: theme.spacing.md },
  payOptActive: { borderColor: theme.color.brand, backgroundColor: theme.color.surfaceSecondary },
  payLabel: { fontFamily: theme.font.text, fontSize: 15, color: theme.color.onSurface },
  paySub: { fontFamily: theme.font.text, fontSize: 12, color: theme.color.muted, marginTop: 2 },
  radio: { width: 20, height: 20, borderRadius: 999, borderWidth: 1, borderColor: theme.color.border, justifyContent: "center", alignItems: "center" },
  radioActive: { borderColor: theme.color.brand },
  radioDot: { width: 10, height: 10, borderRadius: 999, backgroundColor: theme.color.brand },
  divider: { height: 0.5, backgroundColor: theme.color.divider, marginVertical: theme.spacing.sm },
  err: { color: theme.color.error, fontFamily: theme.font.text, textAlign: "center", marginTop: theme.spacing.md },
  stickyBar: { position: "absolute", left: 0, right: 0, bottom: 0, padding: theme.spacing.lg, paddingBottom: theme.spacing.xl, backgroundColor: "rgba(253,251,247,0.98)", borderTopWidth: 0.5, borderTopColor: theme.color.border },
  primary: { backgroundColor: theme.color.brand, paddingVertical: 16, alignItems: "center", borderRadius: theme.radius.md },
  primaryText: { color: theme.color.onBrandPrimary, fontFamily: theme.font.text, fontSize: 14, letterSpacing: 1 },
});
