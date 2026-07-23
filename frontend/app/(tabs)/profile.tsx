import { View, Text, StyleSheet, ScrollView, Pressable } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useApp } from "@/src/AppContext";
import { theme } from "@/src/theme";

export default function Profile() {
  const { user, logout } = useApp();
  const router = useRouter();

  const rows = [
    { icon: "package", label: "My Orders", testID: "profile-orders", onPress: () => router.push("/orders") },
    { icon: "heart", label: "Wishlist", testID: "profile-wishlist", onPress: () => router.push("/(tabs)/wishlist") },
    { icon: "map-pin", label: "Shipping Addresses", testID: "profile-address", onPress: () => {} },
    { icon: "help-circle", label: "Help & Support", testID: "profile-support", onPress: () => {} },
    { icon: "info", label: "About ArtisanAura", testID: "profile-about", onPress: () => {} },
  ];

  const onLogout = async () => { await logout(); router.replace("/(auth)/login"); };
  const initials = user?.name ? user.name.split(" ").map(s => s[0]).slice(0, 2).join("").toUpperCase() : "AA";

  return (
    <View style={{ flex: 1, backgroundColor: theme.color.surface }}>
      <SafeAreaView edges={["top"]}>
        <Text style={styles.title}>Profile</Text>
      </SafeAreaView>
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
        <View style={styles.userCard}>
          <View style={styles.avatar}><Text style={styles.avatarText}>{initials}</Text></View>
          <View>
            <Text style={styles.name}>{user?.name || "Guest"}</Text>
            <Text style={styles.email}>{user?.email || ""}</Text>
          </View>
        </View>
        <View style={styles.list}>
          {rows.map(r => (
            <Pressable key={r.label} testID={r.testID} style={styles.row} onPress={r.onPress}>
              <Feather name={r.icon as any} size={18} color={theme.color.onSurfaceSecondary} />
              <Text style={styles.rowText}>{r.label}</Text>
              <Feather name="chevron-right" size={18} color={theme.color.muted} style={{ marginLeft: "auto" }} />
            </Pressable>
          ))}
        </View>
        <Pressable testID="profile-logout-button" onPress={onLogout} style={styles.logout}>
          <Feather name="log-out" size={16} color={theme.color.error} />
          <Text style={styles.logoutText}>Sign Out</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  title: { paddingHorizontal: theme.spacing.xl, paddingTop: theme.spacing.md, fontSize: 30, fontFamily: theme.font.display, color: theme.color.onSurface, marginBottom: theme.spacing.md },
  userCard: { flexDirection: "row", gap: theme.spacing.lg, alignItems: "center", padding: theme.spacing.xl, backgroundColor: theme.color.surfaceSecondary },
  avatar: { width: 60, height: 60, borderRadius: 999, backgroundColor: theme.color.brandTertiary, justifyContent: "center", alignItems: "center" },
  avatarText: { fontFamily: theme.font.display, fontSize: 22, color: theme.color.onBrandTertiary },
  name: { fontFamily: theme.font.display, fontSize: 20, color: theme.color.onSurface },
  email: { fontFamily: theme.font.text, color: theme.color.onSurfaceSecondary, marginTop: 2 },
  list: { marginTop: theme.spacing.lg },
  row: { flexDirection: "row", alignItems: "center", gap: theme.spacing.lg, paddingVertical: theme.spacing.lg, paddingHorizontal: theme.spacing.xl, borderBottomWidth: 0.5, borderBottomColor: theme.color.divider },
  rowText: { fontFamily: theme.font.text, fontSize: 15, color: theme.color.onSurface },
  logout: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: theme.spacing.sm, marginTop: theme.spacing.xl, padding: theme.spacing.lg },
  logoutText: { fontFamily: theme.font.text, color: theme.color.error, fontSize: 14 },
});
