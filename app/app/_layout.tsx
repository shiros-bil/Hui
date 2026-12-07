import React, { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View, ActivityIndicator } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useStore } from '../src/state/store';
import { useTheme } from '../src/ui/kit';

export default function Root() {
  const ready = useStore((s) => s.ready);
  const init = useStore((s) => s.init);
  useEffect(() => { init(); }, [init]);
  const { c, s } = useTheme();
  if (!ready) return <View style={{ flex: 1, backgroundColor: '#080808', justifyContent: 'center' }}><ActivityIndicator color="#fff" /></View>;
  return (
    <SafeAreaProvider>
      <StatusBar style={s.theme === 'light' ? 'dark' : 'light'} />
      <Stack screenOptions={{ headerStyle: { backgroundColor: c.bg }, headerTintColor: c.text, headerShadowVisible: false, contentStyle: { backgroundColor: c.bg }, animation: 'slide_from_right', headerTitleStyle: { fontWeight: '600' } }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      </Stack>
    </SafeAreaProvider>
  );
}
