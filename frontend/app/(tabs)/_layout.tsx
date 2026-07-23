import { Tabs } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { theme } from "@/src/theme";
import { useApp } from "@/src/AppContext";
import { View, Text, StyleSheet } from "react-native";
import { BlurView } from "expo-blur";
import { Platform } from "react-native";

function TabIcon({ name, color, focused, badge }: { name: any; color: string; focused: boolean; badge?: number }) {
  return (
    <View>
      <Feather name={name} size={22} color={color} />
      {badge && badge > 0 ? (
        <View style={styles.badge}><Text style={styles.badgeText}>{badge > 9 ? "9+" : badge}</Text></View>
      ) : null}
    </View>
  );
}

export default function TabsLayout() {
  const { cartCount } = useApp();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.color.brand,
        tabBarInactiveTintColor: theme.color.muted,
        tabBarLabelStyle: { fontFamily: theme.font.text, fontSize: 11, letterSpacing: 0.5 },
        tabBarStyle: {
          position: "absolute",
          backgroundColor: Platform.OS === "ios" ? "rgba(253,251,247,0.85)" : "rgba(253,251,247,0.98)",
          borderTopWidth: 0.5,
          borderTopColor: theme.color.border,
          height: 74,
          paddingTop: 8,
          paddingBottom: 18,
        },
        tabBarBackground: () => Platform.OS === "ios" ? <BlurView intensity={40} tint="light" style={{ flex: 1 }} /> : null,
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Home", tabBarIcon: ({ color, focused }) => <TabIcon name="home" color={color} focused={focused} /> }} />
      <Tabs.Screen name="shop" options={{ title: "Shop", tabBarIcon: ({ color, focused }) => <TabIcon name="grid" color={color} focused={focused} /> }} />
      <Tabs.Screen name="wishlist" options={{ title: "Saved", tabBarIcon: ({ color, focused }) => <TabIcon name="heart" color={color} focused={focused} /> }} />
      <Tabs.Screen name="cart" options={{ title: "Cart", tabBarIcon: ({ color, focused }) => <TabIcon name="shopping-bag" color={color} focused={focused} badge={cartCount} /> }} />
      <Tabs.Screen name="profile" options={{ title: "Profile", tabBarIcon: ({ color, focused }) => <TabIcon name="user" color={color} focused={focused} /> }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  badge: {
    position: "absolute", top: -6, right: -10, backgroundColor: theme.color.brand,
    borderRadius: 999, minWidth: 18, height: 18, paddingHorizontal: 5, justifyContent: "center", alignItems: "center",
  },
  badgeText: { color: theme.color.onBrandPrimary, fontSize: 10, fontFamily: theme.font.text },
});
