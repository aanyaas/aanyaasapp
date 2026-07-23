import { useEffect, useState, useCallback } from "react";
import { View, Text, ScrollView, Pressable, StyleSheet, ActivityIndicator, RefreshControl, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { api } from "@/src/api";
import { useApp } from "@/src/AppContext";
import { theme } from "@/src/theme";

type Product = { id: string; name: string; description: string; price: number; category: string; images: string[]; material: string; featured: boolean; rating: number };

const CATEGORY_IMAGES: Record<string, string> = {
  Necklaces: "https://images.unsplash.com/photo-1644292954997-b3f09acc4c1e?w=600&q=80",
  Earrings: "https://images.pexels.com/photos/9704263/pexels-photo-9704263.jpeg?w=600",
  Rings: "https://images.pexels.com/photos/7167019/pexels-photo-7167019.jpeg?w=600",
  Bracelets: "https://images.pexels.com/photos/37129473/pexels-photo-37129473.jpeg?w=600",
  Accessories: "https://images.unsplash.com/photo-1584917865442-de89df76afd3?w=600&q=80",
};

export default function Home() {
  const router = useRouter();
  const { user, wishlist, toggleWishlist } = useApp();
  const { width } = useWindowDimensions();
  const cardW = (width - theme.spacing.xl * 2 - theme.spacing.md) / 2;
  const [products, setProducts] = useState<Product[]>([]);
  const [featured, setFeatured] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const [all, feat] = await Promise.all([
        api<Product[]>("/products"),
        api<Product[]>("/products?featured=true"),
      ]);
      setProducts(all); setFeatured(feat);
    } catch {} finally { setLoading(false); setRefreshing(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  if (loading) return <View style={styles.center}><ActivityIndicator color={theme.color.brand} /></View>;

  return (
    <View style={{ flex: 1, backgroundColor: theme.color.surface }}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 120 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={theme.color.brand} />}
      >
        {/* Hero */}
        <View style={styles.hero}>
          <Image source="https://images.pexels.com/photos/10474291/pexels-photo-10474291.jpeg?w=1200" style={StyleSheet.absoluteFill} contentFit="cover" />
          <LinearGradient colors={["transparent", "rgba(44,40,38,0.85)"]} style={StyleSheet.absoluteFill} />
          <SafeAreaView edges={["top"]} style={styles.heroContent}>
            <View style={styles.heroTop}>
              <Text style={styles.brandMark}>ARTISAN AURA</Text>
              <Text style={styles.hello}>Hi, {user?.name?.split(" ")[0] || "friend"}</Text>
            </View>
            <View>
              <Text style={styles.heroTitle}>Handcrafted{"\n"}with intention.</Text>
              <Text style={styles.heroSub}>New collection · Autumn Ochre</Text>
            </View>
          </SafeAreaView>
        </View>

        {/* Categories */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Shop by category</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: theme.spacing.xl, gap: theme.spacing.md }}>
            {Object.entries(CATEGORY_IMAGES).map(([cat, img]) => (
              <Pressable
                key={cat}
                testID={`category-card-${cat.toLowerCase()}`}
                onPress={() => router.push({ pathname: "/(tabs)/shop", params: { category: cat } })}
                style={styles.catCard}
              >
                <Image source={img} style={StyleSheet.absoluteFill} contentFit="cover" />
                <LinearGradient colors={["transparent", "rgba(44,40,38,0.7)"]} style={StyleSheet.absoluteFill} />
                <Text style={styles.catText}>{cat}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>

        {/* Featured */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Featured pieces</Text>
          <View style={styles.grid}>
            {featured.slice(0, 6).map(p => (
              <Pressable
                key={p.id}
                testID={`product-card-${p.id}`}
                style={[styles.card, { width: cardW }]}
                onPress={() => router.push(`/product/${p.id}`)}
              >
                <View style={[styles.cardImg, { width: cardW, height: cardW * 1.25 }]}>
                  <Image source={p.images[0]} style={StyleSheet.absoluteFill} contentFit="cover" />
                  <Pressable
                    testID={`wishlist-toggle-${p.id}`}
                    style={styles.heart}
                    onPress={(e) => { e.stopPropagation?.(); toggleWishlist(p.id).catch(() => {}); }}
                  >
                    <Feather name="heart" size={16} color={wishlist.includes(p.id) ? theme.color.brand : theme.color.onSurface} />
                  </Pressable>
                </View>
                <Text style={styles.cardName} numberOfLines={1}>{p.name}</Text>
                <Text style={styles.cardPrice}>${p.price.toFixed(2)}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        {/* All */}
        <View style={styles.section}>
          <View style={styles.rowBetween}>
            <Text style={styles.sectionTitle}>Explore all</Text>
            <Pressable onPress={() => router.push("/(tabs)/shop")}><Text style={styles.linkText}>See all →</Text></Pressable>
          </View>
          <View style={styles.grid}>
            {products.slice(0, 6).map(p => (
              <Pressable
                key={p.id}
                testID={`explore-card-${p.id}`}
                style={[styles.card, { width: cardW }]}
                onPress={() => router.push(`/product/${p.id}`)}
              >
                <View style={[styles.cardImg, { width: cardW, height: cardW * 1.25 }]}>
                  <Image source={p.images[0]} style={StyleSheet.absoluteFill} contentFit="cover" />
                </View>
                <Text style={styles.cardName} numberOfLines={1}>{p.name}</Text>
                <Text style={styles.cardPrice}>${p.price.toFixed(2)}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: theme.color.surface },
  hero: { height: 380, overflow: "hidden" },
  heroContent: { flex: 1, padding: theme.spacing.xl, justifyContent: "space-between" },
  heroTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  brandMark: { color: theme.color.onSurfaceInverse, fontSize: 11, letterSpacing: 4, fontFamily: theme.font.text },
  hello: { color: theme.color.onSurfaceInverse, fontSize: 13, fontFamily: theme.font.text, opacity: 0.85 },
  heroTitle: { color: theme.color.onSurfaceInverse, fontSize: 40, fontFamily: theme.font.display, lineHeight: 46 },
  heroSub: { color: theme.color.onSurfaceInverse, fontSize: 13, marginTop: theme.spacing.md, opacity: 0.9, letterSpacing: 2, fontFamily: theme.font.text },
  section: { marginTop: theme.spacing.xxl },
  sectionTitle: { fontSize: 22, fontFamily: theme.font.display, color: theme.color.onSurface, marginBottom: theme.spacing.lg, paddingHorizontal: theme.spacing.xl },
  catCard: { width: 140, height: 180, borderRadius: theme.radius.md, overflow: "hidden", justifyContent: "flex-end", padding: theme.spacing.md },
  catText: { color: theme.color.onSurfaceInverse, fontFamily: theme.font.display, fontSize: 18 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing.md, paddingHorizontal: theme.spacing.xl, justifyContent: "space-between" },
  card: { marginBottom: theme.spacing.lg },
  cardImg: { borderRadius: theme.radius.sm, overflow: "hidden", backgroundColor: theme.color.surfaceSecondary },
  heart: { position: "absolute", top: 8, right: 8, backgroundColor: "rgba(253,251,247,0.9)", padding: 6, borderRadius: 999 },
  cardName: { marginTop: theme.spacing.sm, fontFamily: theme.font.display, fontSize: 15, color: theme.color.onSurface },
  cardPrice: { fontFamily: theme.font.text, fontSize: 14, color: theme.color.onSurfaceSecondary, marginTop: 2 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: theme.spacing.xl, marginBottom: theme.spacing.md },
  linkText: { color: theme.color.brand, fontFamily: theme.font.text, fontSize: 13 },
});
