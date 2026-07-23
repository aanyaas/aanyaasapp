import { useEffect, useState } from "react";
import { View, Text, StyleSheet, ScrollView, Pressable, ActivityIndicator, useWindowDimensions, TextInput } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Image } from "expo-image";
import { Feather } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { api } from "@/src/api";
import { useApp } from "@/src/AppContext";
import { theme } from "@/src/theme";

type Product = { id: string; name: string; description: string; price: number; category: string; images: string[]; variants: string[]; material: string; rating: number; reviews_count: number };
type Review = { id: string; user_name: string; rating: number; comment: string; created_at: string };

export default function ProductDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { addToCart, wishlist, toggleWishlist, token } = useApp();
  const [p, setP] = useState<Product | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [variant, setVariant] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>("materials");
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [added, setAdded] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const [prod, revs] = await Promise.all([
          api<Product>(`/products/${id}`),
          api<Review[]>(`/products/${id}/reviews`),
        ]);
        setP(prod); setReviews(revs);
        if (prod.variants.length > 0) setVariant(prod.variants[0]);
      } catch {} finally { setLoading(false); }
    })();
  }, [id]);

  const submitReview = async () => {
    if (!comment.trim() || !token) return;
    try {
      const r = await api<Review>("/reviews", { method: "POST", token, body: { product_id: id, rating, comment: comment.trim() } });
      setReviews(prev => [r, ...prev]);
      setComment(""); setRating(5);
    } catch {}
  };

  if (loading || !p) return <View style={styles.center}><ActivityIndicator color={theme.color.brand} /></View>;

  const inWishlist = wishlist.includes(p.id);
  const heroH = width * 1.1;

  return (
    <View style={{ flex: 1, backgroundColor: theme.color.surface }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 140 }}>
        <View style={{ height: heroH }}>
          <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false}>
            {p.images.map((img, i) => (
              <Image key={i} source={img} style={{ width, height: heroH, backgroundColor: theme.color.surfaceSecondary }} contentFit="cover" />
            ))}
          </ScrollView>
          <SafeAreaView edges={["top"]} style={styles.topBar}>
            <Pressable testID="product-back-button" onPress={() => router.back()} style={styles.roundBtn}>
              <Feather name="arrow-left" size={20} color={theme.color.onSurface} />
            </Pressable>
            <Pressable testID="product-wishlist-toggle" onPress={() => toggleWishlist(p.id).catch(() => {})} style={styles.roundBtn}>
              <Feather name="heart" size={18} color={inWishlist ? theme.color.brand : theme.color.onSurface} />
            </Pressable>
          </SafeAreaView>
        </View>

        <View style={styles.info}>
          <Text style={styles.category}>{p.category.toUpperCase()}</Text>
          <Text style={styles.name}>{p.name}</Text>
          <Text style={styles.price}>${p.price.toFixed(2)}</Text>
          <View style={styles.ratingRow}>
            <Feather name="star" size={14} color={theme.color.brandSecondary} />
            <Text style={styles.ratingText}>{p.rating > 0 ? p.rating.toFixed(1) : "New"} · {p.reviews_count} reviews</Text>
          </View>

          {p.variants.length > 0 && (
            <View style={{ marginTop: theme.spacing.lg }}>
              <Text style={styles.label}>Size / Length</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: theme.spacing.sm, marginTop: theme.spacing.sm }}>
                {p.variants.map(v => {
                  const active = variant === v;
                  return (
                    <Pressable key={v} testID={`variant-${v}`} onPress={() => setVariant(v)} style={[styles.variant, active && styles.variantActive]}>
                      <Text style={[styles.variantText, active && styles.variantTextActive]}>{v}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}

          <Accordion title="Description" open={expanded === "desc"} onToggle={() => setExpanded(expanded === "desc" ? null : "desc")}>
            <Text style={styles.body}>{p.description}</Text>
          </Accordion>
          <Accordion title="Materials & Care" open={expanded === "materials"} onToggle={() => setExpanded(expanded === "materials" ? null : "materials")}>
            <Text style={styles.body}>{p.material}. Handcrafted in small batches. Store in a dry place, avoid contact with perfume and water to preserve the finish.</Text>
          </Accordion>
          <Accordion title={`Reviews (${reviews.length})`} open={expanded === "reviews"} onToggle={() => setExpanded(expanded === "reviews" ? null : "reviews")}>
            {token && (
              <View style={styles.reviewForm}>
                <View style={{ flexDirection: "row", gap: 4, marginBottom: theme.spacing.sm }}>
                  {[1, 2, 3, 4, 5].map(n => (
                    <Pressable key={n} onPress={() => setRating(n)} testID={`review-star-${n}`}>
                      <Feather name="star" size={22} color={n <= rating ? theme.color.brandSecondary : theme.color.border} />
                    </Pressable>
                  ))}
                </View>
                <TextInput
                  testID="review-comment-input" value={comment} onChangeText={setComment}
                  placeholder="Share your thoughts..." placeholderTextColor={theme.color.muted}
                  style={styles.reviewInput} multiline
                />
                <Pressable testID="submit-review-button" style={styles.reviewBtn} onPress={submitReview}>
                  <Text style={styles.reviewBtnText}>Post Review</Text>
                </Pressable>
              </View>
            )}
            {reviews.length === 0 ? (
              <Text style={styles.body}>No reviews yet. Be the first to share.</Text>
            ) : reviews.map(r => (
              <View key={r.id} style={styles.reviewItem}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <Text style={styles.reviewUser}>{r.user_name}</Text>
                  <View style={{ flexDirection: "row" }}>{Array.from({ length: r.rating }).map((_, i) => <Feather key={i} name="star" size={12} color={theme.color.brandSecondary} />)}</View>
                </View>
                <Text style={styles.reviewText}>{r.comment}</Text>
              </View>
            ))}
          </Accordion>
        </View>
      </ScrollView>

      <View style={styles.stickyBar}>
        <Pressable
          testID="add-to-cart-button"
          onPress={() => {
            addToCart({ product_id: p.id, name: p.name, price: p.price, image: p.images[0], quantity: 1, variant });
            setAdded(true); setTimeout(() => setAdded(false), 1200);
          }}
          style={styles.addBtn}
        >
          <Feather name={added ? "check" : "shopping-bag"} size={16} color={theme.color.onBrandPrimary} />
          <Text style={styles.addText}>{added ? "Added" : "Add to Cart"} · ${p.price.toFixed(2)}</Text>
        </Pressable>
      </View>
    </View>
  );
}

function Accordion({ title, open, onToggle, children }: any) {
  return (
    <View style={{ borderBottomWidth: 0.5, borderBottomColor: theme.color.divider }}>
      <Pressable onPress={onToggle} style={{ paddingVertical: theme.spacing.lg, flexDirection: "row", justifyContent: "space-between", alignItems: "center" }} testID={`accordion-${title}`}>
        <Text style={{ fontFamily: theme.font.display, fontSize: 17, color: theme.color.onSurface }}>{title}</Text>
        <Feather name={open ? "minus" : "plus"} size={18} color={theme.color.onSurfaceSecondary} />
      </Pressable>
      {open ? <View style={{ paddingBottom: theme.spacing.lg }}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: theme.color.surface },
  topBar: { position: "absolute", top: 0, left: 0, right: 0, flexDirection: "row", justifyContent: "space-between", paddingHorizontal: theme.spacing.lg },
  roundBtn: { width: 40, height: 40, borderRadius: 999, backgroundColor: "rgba(253,251,247,0.9)", justifyContent: "center", alignItems: "center", marginTop: theme.spacing.sm },
  info: { padding: theme.spacing.xl },
  category: { fontFamily: theme.font.text, color: theme.color.brand, fontSize: 11, letterSpacing: 3 },
  name: { fontFamily: theme.font.display, fontSize: 28, color: theme.color.onSurface, marginTop: theme.spacing.sm, lineHeight: 34 },
  price: { fontFamily: theme.font.display, fontSize: 22, color: theme.color.onSurface, marginTop: theme.spacing.md },
  ratingRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: theme.spacing.sm },
  ratingText: { fontFamily: theme.font.text, color: theme.color.muted, fontSize: 12 },
  label: { fontFamily: theme.font.text, color: theme.color.onSurfaceSecondary, fontSize: 12, letterSpacing: 1 },
  variant: { paddingHorizontal: 16, paddingVertical: 10, borderWidth: 1, borderColor: theme.color.border, borderRadius: theme.radius.md },
  variantActive: { backgroundColor: theme.color.surfaceInverse, borderColor: theme.color.surfaceInverse },
  variantText: { fontFamily: theme.font.text, color: theme.color.onSurface },
  variantTextActive: { color: theme.color.onSurfaceInverse },
  body: { fontFamily: theme.font.text, color: theme.color.onSurfaceSecondary, lineHeight: 22, fontSize: 14 },
  reviewForm: { marginBottom: theme.spacing.lg, gap: theme.spacing.sm },
  reviewInput: { borderWidth: 1, borderColor: theme.color.border, borderRadius: theme.radius.md, padding: theme.spacing.md, fontFamily: theme.font.text, color: theme.color.onSurface, minHeight: 80, textAlignVertical: "top" },
  reviewBtn: { alignSelf: "flex-start", backgroundColor: theme.color.surfaceInverse, paddingHorizontal: 20, paddingVertical: 10, borderRadius: theme.radius.md },
  reviewBtnText: { color: theme.color.onSurfaceInverse, fontFamily: theme.font.text, fontSize: 12, letterSpacing: 1 },
  reviewItem: { paddingVertical: theme.spacing.md, borderTopWidth: 0.5, borderTopColor: theme.color.divider },
  reviewUser: { fontFamily: theme.font.display, fontSize: 14, color: theme.color.onSurface },
  reviewText: { fontFamily: theme.font.text, color: theme.color.onSurfaceSecondary, marginTop: 4, fontSize: 13 },
  stickyBar: { position: "absolute", left: 0, right: 0, bottom: 0, padding: theme.spacing.lg, paddingBottom: theme.spacing.xl, backgroundColor: "rgba(253,251,247,0.98)", borderTopWidth: 0.5, borderTopColor: theme.color.border },
  addBtn: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: theme.spacing.sm, backgroundColor: theme.color.brand, paddingVertical: 16, borderRadius: theme.radius.md },
  addText: { color: theme.color.onBrandPrimary, fontFamily: theme.font.text, fontSize: 14, letterSpacing: 1 },
});
