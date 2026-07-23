import { View, Text, StyleSheet, FlatList, Pressable, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Image } from "expo-image";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useApp } from "@/src/AppContext";
import { theme } from "@/src/theme";

export default function Cart() {
  const { cart, updateQty, removeFromCart, cartTotal } = useApp();
  const router = useRouter();

  const shipping = cart.length > 0 ? 6 : 0;
  const total = cartTotal + shipping;

  return (
    <View style={{ flex: 1, backgroundColor: theme.color.surface }}>
      <SafeAreaView edges={["top"]}>
        <Text style={styles.title}>Cart</Text>
      </SafeAreaView>
      {cart.length === 0 ? (
        <View style={styles.center}>
          <Feather name="shopping-bag" size={40} color={theme.color.brandTertiary} />
          <Text style={styles.emptyTitle}>Your cart is a blank canvas</Text>
          <Text style={styles.emptySub}>Add pieces you'd like to take home.</Text>
          <Pressable testID="cart-explore-btn" style={styles.primary} onPress={() => router.push("/(tabs)/shop")}>
            <Text style={styles.primaryText}>Explore Collections</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <ScrollView contentContainerStyle={{ paddingBottom: 220 }}>
            {cart.map((item, idx) => (
              <View key={`${item.product_id}-${item.variant || "def"}-${idx}`} style={styles.row} testID={`cart-item-${item.product_id}`}>
                <Image source={item.image} style={styles.thumb} contentFit="cover" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.name} numberOfLines={2}>{item.name}</Text>
                  {item.variant ? <Text style={styles.variant}>{item.variant}</Text> : null}
                  <Text style={styles.price}>${item.price.toFixed(2)}</Text>
                  <View style={styles.qtyRow}>
                    <Pressable testID={`cart-decrement-${item.product_id}`} style={styles.qtyBtn} onPress={() => updateQty(item.product_id, item.quantity - 1, item.variant)}>
                      <Feather name="minus" size={14} color={theme.color.onSurface} />
                    </Pressable>
                    <Text style={styles.qty}>{item.quantity}</Text>
                    <Pressable testID={`cart-increment-${item.product_id}`} style={styles.qtyBtn} onPress={() => updateQty(item.product_id, item.quantity + 1, item.variant)}>
                      <Feather name="plus" size={14} color={theme.color.onSurface} />
                    </Pressable>
                    <Pressable testID={`cart-remove-${item.product_id}`} onPress={() => removeFromCart(item.product_id, item.variant)} style={{ marginLeft: "auto" }}>
                      <Feather name="trash-2" size={16} color={theme.color.muted} />
                    </Pressable>
                  </View>
                </View>
              </View>
            ))}
            <View style={styles.summary}>
              <SummaryRow label="Subtotal" value={`$${cartTotal.toFixed(2)}`} />
              <SummaryRow label="Shipping" value={`$${shipping.toFixed(2)}`} />
              <View style={styles.divider} />
              <SummaryRow label="Total" value={`$${total.toFixed(2)}`} bold />
            </View>
          </ScrollView>
          <View style={styles.stickyBar}>
            <Pressable testID="proceed-to-checkout-button" style={styles.checkoutBtn} onPress={() => router.push("/checkout")}>
              <Text style={styles.checkoutText}>Proceed to Checkout · ${total.toFixed(2)}</Text>
            </Pressable>
          </View>
        </>
      )}
    </View>
  );
}

function SummaryRow({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: theme.spacing.sm }}>
      <Text style={{ fontFamily: theme.font.text, color: bold ? theme.color.onSurface : theme.color.onSurfaceSecondary, fontSize: bold ? 16 : 14 }}>{label}</Text>
      <Text style={{ fontFamily: bold ? theme.font.display : theme.font.text, color: theme.color.onSurface, fontSize: bold ? 18 : 14 }}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  title: { paddingHorizontal: theme.spacing.xl, paddingTop: theme.spacing.md, fontSize: 30, fontFamily: theme.font.display, color: theme.color.onSurface, marginBottom: theme.spacing.md },
  center: { flex: 1, justifyContent: "center", alignItems: "center", padding: theme.spacing.xl, gap: theme.spacing.md },
  emptyTitle: { fontFamily: theme.font.display, fontSize: 22, color: theme.color.onSurface, textAlign: "center" },
  emptySub: { fontFamily: theme.font.text, color: theme.color.muted },
  primary: { backgroundColor: theme.color.brand, paddingHorizontal: 24, paddingVertical: 14, borderRadius: theme.radius.md, marginTop: theme.spacing.md },
  primaryText: { color: theme.color.onBrandPrimary, fontFamily: theme.font.text, letterSpacing: 1 },
  row: { flexDirection: "row", gap: theme.spacing.md, paddingHorizontal: theme.spacing.xl, paddingVertical: theme.spacing.md, borderBottomWidth: 0.5, borderBottomColor: theme.color.divider },
  thumb: { width: 80, height: 100, backgroundColor: theme.color.surfaceSecondary },
  name: { fontFamily: theme.font.display, fontSize: 15, color: theme.color.onSurface },
  variant: { fontFamily: theme.font.text, color: theme.color.muted, fontSize: 12, marginTop: 2 },
  price: { fontFamily: theme.font.text, color: theme.color.onSurface, marginTop: 4 },
  qtyRow: { flexDirection: "row", alignItems: "center", gap: theme.spacing.md, marginTop: theme.spacing.sm },
  qtyBtn: { width: 28, height: 28, borderWidth: 1, borderColor: theme.color.border, justifyContent: "center", alignItems: "center", borderRadius: theme.radius.md },
  qty: { fontFamily: theme.font.text, minWidth: 20, textAlign: "center", color: theme.color.onSurface },
  summary: { paddingHorizontal: theme.spacing.xl, paddingTop: theme.spacing.lg, paddingBottom: theme.spacing.xl },
  divider: { height: 0.5, backgroundColor: theme.color.divider, marginVertical: theme.spacing.sm },
  stickyBar: { position: "absolute", left: 0, right: 0, bottom: 74, padding: theme.spacing.lg, backgroundColor: "rgba(253,251,247,0.98)", borderTopWidth: 0.5, borderTopColor: theme.color.border },
  checkoutBtn: { backgroundColor: theme.color.brand, paddingVertical: 16, alignItems: "center", borderRadius: theme.radius.md },
  checkoutText: { color: theme.color.onBrandPrimary, fontFamily: theme.font.text, fontSize: 14, letterSpacing: 1 },
});
