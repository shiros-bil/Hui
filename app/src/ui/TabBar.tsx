import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from './kit';

export const TAB_ICONS: Record<string, [keyof typeof Ionicons.glyphMap, keyof typeof Ionicons.glyphMap]> = {
  index: ['home-outline', 'home'], characters: ['people-outline', 'people'], chats: ['chatbubbles-outline', 'chatbubbles'],
  lorebooks: ['book-outline', 'book'], chub: ['compass-outline', 'compass'], settings: ['settings-outline', 'settings'],
};

function Tab({ focused, label, icons, onPress, onLongPress }: { focused: boolean; label: string; icons: [any, any]; onPress: () => void; onLongPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} style={({ pressed }) => ({ flex: focused ? 2.3 : 1, height: 48, justifyContent: 'center', alignItems: 'center', opacity: pressed ? 0.6 : 1 })}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 12, borderRadius: 20, backgroundColor: focused ? c.accent : 'transparent' }}>
        <Ionicons name={focused ? icons[1] : icons[0]} size={21} color={focused ? c.onAccent : c.sub} />
        {focused ? <Text numberOfLines={1} style={{ color: c.onAccent, fontWeight: '600', fontSize: 13, maxWidth: 90 }}>{label}</Text> : null}
      </View>
    </Pressable>
  );
}

/** Floating pill tab bar: icons only, the active tab expands with its label. */
export function TabBar({ state, descriptors, navigation, emitter, navigateToTab }: any) {
  // expo-router 58 passes `emitter` + `navigateToTab`; older react-navigation passes `navigation`.
  const ev = emitter ?? navigation;
  const go = (route: any) => (navigateToTab ? navigateToTab(route.key) : navigation.navigate(route.name));
  const { c } = useTheme();
  const ins = useSafeAreaInsets();
  return (
    <View style={{ position: 'absolute', left: 12, right: 12, bottom: Math.max(ins.bottom, 10) + 22 }} pointerEvents="box-none">
      <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: c.card, borderColor: c.border, borderWidth: StyleSheet.hairlineWidth, borderRadius: 28, paddingHorizontal: 6, height: 60, shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 14 }}>
        {state.routes.map((route: any, i: number) => {
          const focused = state.index === i;
          const label = descriptors[route.key].options.title ?? route.name;
          return (
            <Tab key={route.key} focused={focused} label={label} icons={TAB_ICONS[route.name] ?? ['ellipse-outline', 'ellipse']}
              onPress={() => {
                const e = ev.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!focused && !e?.defaultPrevented) go(route);
              }}
              onLongPress={() => ev.emit({ type: 'tabLongPress', target: route.key })}
            />
          );
        })}
      </View>
    </View>
  );
}

/** Bottom padding screens need so content isn't hidden under the floating bar. */
export const TAB_BAR_SPACE = 112;
