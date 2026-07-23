import { useEffect, useState, useCallback } from "react";
import { View, Text, StyleSheet, ActivityIndicator, FlatList, Pressable, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Image } from "expo-image";
import { Feather } from "@expo/vector-icons";
import { useRouter, useFocusEffect } from "expo-router";
import { api } from "@/src/api";
import { useApp } from "@/src/AppContext";
import { theme } from "@/src/theme";

type Product = { id: string; name: string; price: number; images: string[] };

export default function Wishlist() {
  const { token, addToCart, toggleWishlist } = useApp();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const cardW = (width - theme.spacing.xl * 2 - theme.spacing.md) / 2;
  const [items, setItems] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!token) { setItems([]); setLoading(false); return; }
    setLoading(true);
    try { const list = await api<Product[]>("/wishlist", { token }); setItems(list); }
    catch {} finally { setLoading(false); }
  }, [token]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  return (
    <View style={{ flex: 1, backgroundColor: theme.color.surface }}>
      <SafeAreaView edges={["top"]}>
        <Text style={styles.title}>Saved</Text>
      </SafeAreaView>
      {loading ? (
        <View style={styles.center}><ActivityIndicator color={theme.color.brand} /></View>
      ) : items.length === 0 ? (
        <View style={styles.center}>
          <Feather name="heart" size={40} color={theme.color.brandTertiary} />
          <Text style={styles.emptyTitle}>Your wishlist is empty</Text>
          <Text style={styles.emptySub}>Save pieces you love to find them again.</Text>
          <Pressable testID="wishlist-explore-btn" style={styles.primary} onPress={() => router.push("/(tabs)/shop")}>
            <Text style={styles.primaryText}>Explore Collections</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={p => p.id}
          numColumns={2}
          columnWrapperStyle={{ justifyContent: "space-between", paddingHorizontal: theme.spacing.xl }}
          contentContainerStyle={{ paddingBottom: 120, paddingTop: theme.spacing.md }}
          renderItem={({ item: p }) => (
            <View style={{ width: cardW, marginBottom: theme.spacing.xl }}>
              <Pressable testID={`wishlist-card-${p.id}`} onPress={() => router.push(`/product/${p.id}`)}>
                <View style={{ width: cardW, height: cardW * 1.25, backgroundColor: theme.color.surfaceSecondary }}>
                  <Image source={p.images[0]} style={StyleSheet.absoluteFill} contentFit="cover" />
                  <Pressable style={styles.heart} onPress={() => toggleWishlist(p.id).catch(() => {})} testID={`wishlist-remove-${p.id}`}>
                    <Feather name="heart" size={16} color={theme.color.brand} />
                  </Pressable>
                </View>
                <Text style={styles.cardName} numberOfLines={1}>{p.name}</Text>
                <Text style={styles.cardPrice}>${p.price.toFixed(2)}</Text>
              </Pressable>
              <Pressable
                testID={`wishlist-move-to-cart-${p.id}`}
                style={styles.secondary}
                onPress={() => addToCart({ product_id: p.id, name: p.name, price: p.price, image: p.images[0], quantity: 1 })}
              >
                <Text style={styles.secondaryText}>Move to Cart</Text>
              </Pressable>
            </View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  title: { paddingHorizontal: theme.spacing.xl, paddingTop: theme.spacing.md, fontSize: 30, fontFamily: theme.font.display, color: theme.color.onSurface, marginBottom: theme.spacing.md },
  center: { flex: 1, justifyContent: "center", alignItems: "center", padding: theme.spacing.xl, gap: theme.spacing.md },
  emptyTitle: { fontFamily: theme.font.display, fontSize: 22, color: theme.color.onSurface },
  emptySub: { fontFamily: theme.font.text, color: theme.color.muted, textAlign: "center" },
  primary: { backgroundColor: theme.color.brand, paddingHorizontal: 24, paddingVertical: 14, borderRadius: theme.radius.md, marginTop: theme.spacing.md },
  primaryText: { color: theme.color.onBrandPrimary, fontFamily: theme.font.text, letterSpacing: 1 },
  heart: { position: "absolute", top: 8, right: 8, backgroundColor: "rgba(253,251,247,0.9)", padding: 6, borderRadius: 999 },
  cardName: { marginTop: theme.spacing.sm, fontFamily: theme.font.display, fontSize: 15, color: theme.color.onSurface },
  cardPrice: { fontFamily: theme.font.text, fontSize: 14, color: theme.color.onSurfaceSecondary, marginTop: 2 },
  secondary: { marginTop: theme.spacing.sm, borderWidth: 1, borderColor: theme.color.onSurface, paddingVertical: 10, alignItems: "center", borderRadius: theme.radius.md },
  secondaryText: { fontFamily: theme.font.text, color: theme.color.onSurface, fontSize: 12, letterSpacing: 0.5 },
});
