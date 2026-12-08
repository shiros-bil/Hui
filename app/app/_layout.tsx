import React, { useEffect } from 'react';
import { Stack, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View, ActivityIndicator, Text, Pressable, Platform, AppState } from 'react-native';
import * as NavigationBar from 'expo-navigation-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useStore } from '../src/state/store';
import { useTheme } from '../src/ui/kit';
import { UpscaleHost } from '../src/ui/SmartImage';
import { PersonaPickerHost } from '../src/ui/PersonaPicker';
import { DialogHost } from '../src/ui/Dialog';

/** Shown instead of closing the app if a screen throws. */
export function ErrorBoundary({ error, retry }: { error: Error; retry: () => Promise<void> }) {
  return (
    <View style={{ flex: 1, backgroundColor: '#080808', justifyContent: 'center', padding: 24, gap: 12 }}>
      <Text style={{ color: '#fff', fontSize: 20, fontWeight: '600' }}>Что-то пошло не так</Text>
      <Text style={{ color: '#9A9A9A' }} selectable>{error.message}</Text>
      <Pressable onPress={retry} style={{ backgroundColor: '#fff', borderRadius: 12, padding: 12, alignItems: 'center' }}><Text style={{ color: '#080808', fontWeight: '600' }}>Повторить</Text></Pressable>
      <Pressable onPress={() => { try { router.replace('/'); } catch {} retry(); }} style={{ borderColor: '#262626', borderWidth: 1, borderRadius: 12, padding: 12, alignItems: 'center' }}><Text style={{ color: '#fff' }}>На главную</Text></Pressable>
    </View>
  );
}

export default function Root() {
  const ready = useStore((s) => s.ready);
  const init = useStore((s) => s.init);
  useEffect(() => { init(); }, [init]);
  // Hide Android's on-screen navigation buttons (swipe up from the bottom edge shows them temporarily).
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const hide = () => NavigationBar.setVisibilityAsync('hidden').catch(() => {});
    hide();
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') hide(); });
    return () => sub.remove();
  }, []);
  const { c, s } = useTheme();
  if (!ready) return <View style={{ flex: 1, backgroundColor: '#080808', justifyContent: 'center' }}><ActivityIndicator color="#fff" /></View>;
  return (
    <SafeAreaProvider>
      <StatusBar style={s.theme === 'light' ? 'dark' : 'light'} />
      <Stack screenOptions={{ headerStyle: { backgroundColor: c.bg }, headerTintColor: c.text, headerShadowVisible: false, contentStyle: { backgroundColor: c.bg }, animation: 'ios_from_right', animationDuration: 280, gestureEnabled: true, fullScreenGestureEnabled: true, headerTitleStyle: { fontWeight: '600' } }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      </Stack>
      <UpscaleHost />
      <PersonaPickerHost />
      <DialogHost />
    </SafeAreaProvider>
  );
}
