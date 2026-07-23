import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect } from "react";
import { LogBox } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import * as Font from "expo-font";

import { useIconFonts } from "@/src/hooks/use-icon-fonts";
import { AppProvider } from "@/src/AppContext";

LogBox.ignoreAllLogs(true);
SplashScreen.preventAutoHideAsync();

async function loadCustomFonts() {
  try {
    await Font.loadAsync({
      PlayfairDisplay_500Medium: "https://fonts.gstatic.com/s/playfairdisplay/v37/nuFvD-vYSZviVYUb_rj3ij__anPXJzDwcbmjWBN2PKdFvXDXbtM.ttf",
      DMSans_400Regular: "https://fonts.gstatic.com/s/dmsans/v15/rP2Hp2ywxg089UriCZOIHTWEBlwu8Q.ttf",
      DMSans_500Medium: "https://fonts.gstatic.com/s/dmsans/v15/rP2Hp2ywxg089UriCZaIHTWEBlw.ttf",
    });
  } catch {}
}

export default function RootLayout() {
  const [iconsLoaded, iconsError] = useIconFonts();
  const [customLoaded, setCustomLoaded] = React.useState(false);

  useEffect(() => {
    loadCustomFonts().finally(() => setCustomLoaded(true));
  }, []);

  useEffect(() => {
    if ((iconsLoaded || iconsError) && customLoaded) {
      SplashScreen.hideAsync();
    }
  }, [iconsLoaded, iconsError, customLoaded]);

  if ((!iconsLoaded && !iconsError) || !customLoaded) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AppProvider>
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: "#FDFBF7" } }} />
        </AppProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
import React from "react";
