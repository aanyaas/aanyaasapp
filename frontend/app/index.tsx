import { Redirect } from "expo-router";
import { View, ActivityIndicator } from "react-native";
import { useApp } from "@/src/AppContext";
import { theme } from "@/src/theme";

export default function Index() {
  const { user, loading } = useApp();
  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: theme.color.surface }}>
        <ActivityIndicator color={theme.color.brand} />
      </View>
    );
  }
  return <Redirect href={user ? "/(tabs)" : "/(auth)/login"} />;
}
