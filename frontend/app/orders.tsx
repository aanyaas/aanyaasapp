import { useCallback, useState } from "react";
import { View, Text, StyleSheet, ScrollView, Pressable, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useRouter, useFocusEffect } from "expo-router";
import { api } from "@/src/api";
import { useApp } from "@/src/AppContext";
import { theme } from "@/src/theme";

type Order = { id: string; total: number; payment_method: string; payment_status: string; order_status: string; created_at: string; items: any[] };

export default function Orders() {
  const { token } = useApp();
  const router = useRouter();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try { setOrders(await api<Order[]>("/orders", { token })); }
    catch {} finally { setLoading(false); }
  }, [token]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  return (
    <View style={{ flex: 1, backgroundColor: theme.color.surface }}>
      <SafeAreaView edges={["top"]}>
        <View style={styles.header}>
          <Pressable testID="orders-back" onPress={() => router.back()} style={styles.roundBtn}>
            <Feather name="arrow-left" size={20} color={theme.color.onSurface} />
          </Pressable>
          <Text style={styles.title}>My Orders</Text>
          <View style={styles.roundBtn} />
        </View>
      </SafeAreaView>
      {loading ? (
        <View style={styles.center}><ActivityIndicator color={theme.color.brand} /></View>
      ) : orders.length === 0 ? (
        <View style={styles.center}>
          <Feather name="package" size={40} color={theme.color.brandTertiary} />
          <Text style={styles.emptyTitle}>No orders yet</Text>
          <Text style={styles.emptySub}>Your future collections will appear here.</Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ padding: theme.spacing.xl, gap: theme.spacing.md }}>
          {orders.map(o => (
            <View key={o.id} style={styles.card} testID={`order-card-${o.id}`}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" }}>
                <View>
                  <Text style={styles.orderId}>Order #{o.id.slice(0, 8)}</Text>
                  <Text style={styles.orderDate}>{new Date(o.created_at).toLocaleDateString()}</Text>
                </View>
                <View style={[styles.badge, { backgroundColor: o.payment_status === "paid" ? theme.color.success : theme.color.brandSecondary }]}>
                  <Text style={styles.badgeText}>{o.payment_status.toUpperCase()}</Text>
                </View>
              </View>
              <View style={styles.divider} />
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <Text style={styles.meta}>{o.items.length} items · {o.payment_method === "stripe" ? "Card" : "Cash on Delivery"}</Text>
                <Text style={styles.total}>${o.total.toFixed(2)}</Text>
              </View>
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: theme.spacing.lg, paddingTop: theme.spacing.sm, paddingBottom: theme.spacing.md, borderBottomWidth: 0.5, borderBottomColor: theme.color.border },
  title: { fontFamily: theme.font.display, fontSize: 22, color: theme.color.onSurface },
  roundBtn: { width: 40, height: 40, borderRadius: 999, justifyContent: "center", alignItems: "center" },
  center: { flex: 1, justifyContent: "center", alignItems: "center", padding: theme.spacing.xl, gap: theme.spacing.md },
  emptyTitle: { fontFamily: theme.font.display, fontSize: 22, color: theme.color.onSurface },
  emptySub: { fontFamily: theme.font.text, color: theme.color.muted },
  card: { padding: theme.spacing.lg, borderWidth: 1, borderColor: theme.color.border, borderRadius: theme.radius.md, backgroundColor: theme.color.surface },
  orderId: { fontFamily: theme.font.display, fontSize: 16, color: theme.color.onSurface },
  orderDate: { fontFamily: theme.font.text, color: theme.color.muted, fontSize: 12, marginTop: 2 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeText: { color: theme.color.onBrandPrimary, fontFamily: theme.font.text, fontSize: 10, letterSpacing: 1 },
  divider: { height: 0.5, backgroundColor: theme.color.divider, marginVertical: theme.spacing.md },
  meta: { fontFamily: theme.font.text, color: theme.color.onSurfaceSecondary, fontSize: 13 },
  total: { fontFamily: theme.font.display, fontSize: 18, color: theme.color.onSurface },
});
