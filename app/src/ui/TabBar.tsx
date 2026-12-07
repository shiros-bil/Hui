import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from './kit';

export const TAB_ICONS: Record<string, [keyof typeof Ionicons.glyphMap, keyof typeof Ionicons.glyphMap]> = {
  index: ['home-outline', 'home'], characters: ['people-outline', 'people'], chats: ['chatbubbles-outline', 'chatbubbles'],
  lorebooks: ['book-outline', 'book'], chub: ['compass-outline', 'compass'], settings: ['settings-outline', 'settings'],
};

function Tab({ focused, label, icons, onPress, onLongPress }: { focused: boolean; label: string; icons: [any, any]; onPress: () => void; onLongPress: () => void }) {
  const { c } = useTheme();
  const v = useRef(new Animated.Value(focused ? 1 : 0)).current;
  const press = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: focused ? 1 : 0, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [focused]); // eslint-disable-line
  const flex = v.interpolate({ inputRange: [0, 1], outputRange: [1, 2.3] });
  return (
    <Animated.View style={{ flex }}>
      <Pressable
        onPress={onPress}
        onLongPress={onLongPress}
        onPressIn={() => Animated.spring(press, { toValue: 0.9, useNativeDriver: false, speed: 50 }).start()}
        onPressOut={() => Animated.spring(press, { toValue: 1, useNativeDriver: false, speed: 30, bounciness: 10 }).start()}
        style={{ height: 48, justifyContent: 'center', alignItems: 'center' }}
      >
        <Animated.View style={{
          flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 12, borderRadius: 20,
          backgroundColor: v.interpolate({ inputRange: [0, 1], outputRange: ['rgba(0,0,0,0)', c.accent] }),
          transform: [{ scale: press }],
        }}>
          <Ionicons name={focused ? icons[1] : icons[0]} size={21} color={focused ? c.onAccent : c.sub} />
          {focused && (
            <Animated.Text numberOfLines={1} style={{ color: c.onAccent, fontWeight: '600', fontSize: 13, opacity: v, maxWidth: 90 }}>{label}</Animated.Text>
          )}
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

/** Floating pill tab bar: icons only, the active tab expands with its label. */
export function TabBar({ state, descriptors, navigation }: any) {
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
                const e = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!focused && !e.defaultPrevented) navigation.navigate(route.name);
              }}
              onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
            />
          );
        })}
      </View>
    </View>
  );
}

/** Bottom padding screens need so content isn't hidden under the floating bar. */
export const TAB_BAR_SPACE = 112;
