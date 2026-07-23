import { useEffect, useState, useCallback } from "react";
import { View, Text, ScrollView, Pressable, StyleSheet, TextInput, ActivityIndicator, FlatList, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Image } from "expo-image";
import { Feather } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { api } from "@/src/api";
import { useApp } from "@/src/AppContext";
import { theme } from "@/src/theme";

type Product = { id: string; name: string; price: number; category: string; images: string[]; };

export default function Shop() {
  const params = useLocalSearchParams<{ category?: string }>();
  const router = useRouter();
  const { wishlist, toggleWishlist } = useApp();
  const { width } = useWindowDimensions();
  const cardW = (width - theme.spacing.xl * 2 - theme.spacing.md) / 2;

  const [cats, setCats] = useState<string[]>(["All"]);
  const [selected, setSelected] = useState<string>(params.category || "All");
  const [q, setQ] = useState("");
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => { api<string[]>("/products/categories").then(setCats).catch(() => {}); }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (selected && selected !== "All") qs.set("category", selected);
      if (q.trim()) qs.set("q", q.trim());
      const list = await api<Product[]>(`/products?${qs.toString()}`);
      setProducts(list);
    } catch {} finally { setLoading(false); }
  }, [selected, q]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  return (
    <View style={{ flex: 1, backgroundColor: theme.color.surface }}>
      <SafeAreaView edges={["top"]}>
        <View style={styles.header}>
          <Text style={styles.title}>Shop</Text>
          <View style={styles.searchWrap}>
            <Feather name="search" size={16} color={theme.color.muted} />
            <TextInput
              testID="shop-search-input"
              value={q} onChangeText={setQ}
              placeholder="Search jewelry, materials..." placeholderTextColor={theme.color.muted}
              style={styles.search}
            />
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
            {cats.map(c => {
              const active = c === selected;
              return (
                <Pressable
                  key={c}
                  testID={`filter-chip-${c.toLowerCase()}`}
                  onPress={() => setSelected(c)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{c}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </SafeAreaView>

      {loading ? (
        <View style={styles.center}><ActivityIndicator color={theme.color.brand} /></View>
      ) : products.length === 0 ? (
        <View style={styles.center}>
          <Text style={styles.emptyTitle}>No pieces found</Text>
          <Text style={styles.emptySub}>Try a different search or category.</Text>
        </View>
      ) : (
        <FlatList
          data={products}
          keyExtractor={p => p.id}
          numColumns={2}
          columnWrapperStyle={{ justifyContent: "space-between", paddingHorizontal: theme.spacing.xl }}
          contentContainerStyle={{ paddingBottom: 120, paddingTop: theme.spacing.md, gap: theme.spacing.lg }}
          renderItem={({ item: p }) => (
            <Pressable
              testID={`shop-card-${p.id}`}
              onPress={() => router.push(`/product/${p.id}`)}
              style={{ width: cardW, marginBottom: theme.spacing.lg }}
            >
              <View style={{ width: cardW, height: cardW * 1.25, backgroundColor: theme.color.surfaceSecondary }}>
                <Image source={p.images[0]} style={StyleSheet.absoluteFill} contentFit="cover" />
                <Pressable
                  testID={`shop-wishlist-${p.id}`}
                  style={styles.heart}
                  onPress={() => toggleWishlist(p.id).catch(() => {})}
                >
                  <Feather name="heart" size={16} color={wishlist.includes(p.id) ? theme.color.brand : theme.color.onSurface} />
                </Pressable>
              </View>
              <Text style={styles.cardName} numberOfLines={1}>{p.name}</Text>
              <Text style={styles.cardPrice}>${p.price.toFixed(2)}</Text>
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingTop: theme.spacing.md, backgroundColor: theme.color.surface, borderBottomWidth: 0.5, borderBottomColor: theme.color.border },
  title: { paddingHorizontal: theme.spacing.xl, fontSize: 30, fontFamily: theme.font.display, color: theme.color.onSurface, marginBottom: theme.spacing.md },
  searchWrap: { flexDirection: "row", alignItems: "center", gap: theme.spacing.sm, marginHorizontal: theme.spacing.xl, borderWidth: 1, borderColor: theme.color.border, borderRadius: theme.radius.md, paddingHorizontal: theme.spacing.md },
  search: { flex: 1, height: 44, fontFamily: theme.font.text, color: theme.color.onSurface, fontSize: 14 },
  chipsRow: { paddingHorizontal: theme.spacing.xl, paddingVertical: theme.spacing.md, gap: theme.spacing.sm, alignItems: "center" },
  chip: { height: 36, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: theme.color.border, justifyContent: "center", flexShrink: 0 },
  chipActive: { backgroundColor: theme.color.surfaceInverse, borderColor: theme.color.surfaceInverse },
  chipText: { fontFamily: theme.font.text, color: theme.color.onSurfaceSecondary, fontSize: 13 },
  chipTextActive: { color: theme.color.onSurfaceInverse },
  heart: { position: "absolute", top: 8, right: 8, backgroundColor: "rgba(253,251,247,0.9)", padding: 6, borderRadius: 999 },
  cardName: { marginTop: theme.spacing.sm, fontFamily: theme.font.display, fontSize: 15, color: theme.color.onSurface },
  cardPrice: { fontFamily: theme.font.text, fontSize: 14, color: theme.color.onSurfaceSecondary, marginTop: 2 },
  center: { flex: 1, justifyContent: "center", alignItems: "center", padding: theme.spacing.xl },
  emptyTitle: { fontFamily: theme.font.display, fontSize: 20, color: theme.color.onSurface },
  emptySub: { fontFamily: theme.font.text, fontSize: 13, color: theme.color.muted, marginTop: theme.spacing.sm },
});
