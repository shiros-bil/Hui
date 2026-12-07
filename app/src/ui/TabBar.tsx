import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from './kit';

export const TAB_ICONS: Record<string, [keyof typeof Ionicons.glyphMap, keyof typeof Ionicons.glyphMap]> = {
  index: ['home-outline', 'home'], characters: ['people-outline', 'people'], chats: ['chatbubbles-outline', 'chatbubbles'],
  lorebooks: ['book-outline', 'book'], chub: ['compass-outline', 'compass'], settings: ['settings-outline', 'settings'],
};

const GROW = 1.3; // extra flex the active tab gets (1 -> 2.3)
const PAD = 6;

/**
 * Floating pill tab bar. A rounded highlight slides to the active tab while that tab widens and
 * reveals its label. All tabs are driven by one animated "position" value so widths and the
 * highlight stay in sync during the transition.
 */
export function TabBar({ state, descriptors, navigation, emitter, navigateToTab }: any) {
  const { c } = useTheme();
  const ins = useSafeAreaInsets();
  // expo-router 58 passes `emitter` + `navigateToTab`; older react-navigation passes `navigation`.
  const ev = emitter ?? navigation;
  const go = (route: any) => (navigateToTab ? navigateToTab(route.key) : navigation.navigate(route.name));
  const n = state.routes.length;
  const pos = useRef(new Animated.Value(state.index)).current;
  const [w, setW] = useState(0);
  useEffect(() => {
    Animated.spring(pos, { toValue: state.index, useNativeDriver: false, damping: 18, stiffness: 180, mass: 0.9 }).start();
  }, [state.index]); // eslint-disable-line
  const unit = w > 0 ? (w - PAD * 2) / (n + GROW) : 0;

  return (
    <View style={{ position: 'absolute', left: 12, right: 12, bottom: Math.max(ins.bottom, 8) + 8 }} pointerEvents="box-none">
      <View
        onLayout={(e) => setW(e.nativeEvent.layout.width)}
        style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: c.card, borderColor: c.border, borderWidth: StyleSheet.hairlineWidth, borderRadius: 30, paddingHorizontal: PAD, height: 60, shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 14 }}
      >
        {unit > 0 && (
          <Animated.View pointerEvents="none" style={{
            position: 'absolute', top: 9, height: 42, borderRadius: 21, backgroundColor: c.accent,
            width: unit * (1 + GROW) - 8,
            left: Animated.add(PAD + 4, Animated.multiply(pos, unit)),
          }} />
        )}
        {state.routes.map((route: any, i: number) => {
          const focused = state.index === i;
          const label = descriptors[route.key].options.title ?? route.name;
          const icons = TAB_ICONS[route.name] ?? ['ellipse-outline', 'ellipse'];
          const near = pos.interpolate({ inputRange: [i - 1, i, i + 1], outputRange: [0, 1, 0], extrapolate: 'clamp' });
          const flex = pos.interpolate({ inputRange: [i - 1, i, i + 1], outputRange: [1, 1 + GROW, 1], extrapolate: 'clamp' });
          return (
            <Animated.View key={route.key} style={{ flex }}>
              <Pressable
                onPress={() => {
                  const e = ev.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                  if (!focused && !e?.defaultPrevented) go(route);
                }}
                onLongPress={() => ev.emit({ type: 'tabLongPress', target: route.key })}
                style={{ height: 60, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, overflow: 'hidden' }}
              >
                <View style={{ width: 21, height: 21 }}>
                  <Animated.View style={{ position: 'absolute', opacity: near.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }}><Ionicons name={icons[0]} size={21} color={c.sub} /></Animated.View>
                  <Animated.View style={{ position: 'absolute', opacity: near }}><Ionicons name={icons[1]} size={21} color={c.onAccent} /></Animated.View>
                </View>
                {focused ? (
                  <Animated.Text numberOfLines={1} style={{ color: c.onAccent, fontWeight: '600', fontSize: 13, maxWidth: 90, opacity: near }}>{label}</Animated.Text>
                ) : null}
              </Pressable>
            </Animated.View>
          );
        })}
      </View>
    </View>
  );
}

/** Bottom padding screens need so content isn't hidden under the floating bar. */
export const TAB_BAR_SPACE = 96;
