// "Turn to dust" delete effect: the avatar is cut into tiles (each tile shows its own piece of the image, so the
// particles have the picture's real colors) that drift away in a left-to-right wave while the row fades out.
import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Image, View, type ViewStyle } from 'react-native';
import { useTheme } from './kit';

const GRID = 7;

export function ShatterImage({ uri, size, radius = size / 2.6, fallback }: { uri?: string; size: number; radius?: number; fallback?: string }) {
  const { c } = useTheme();
  const t = size / GRID;
  const tiles = useMemo(() => Array.from({ length: GRID * GRID }, (_, i) => {
    const col = i % GRID, row = Math.floor(i / GRID);
    return {
      col, row,
      dx: 40 + Math.random() * 120 + col * 6,
      dy: -70 - Math.random() * 90 + row * 6,
      rot: (Math.random() - 0.5) * 540,
      delay: col * 45 + row * 12 + Math.random() * 90,
      v: new Animated.Value(0),
    };
  }), []);
  useEffect(() => {
    Animated.parallel(tiles.map((p) => Animated.timing(p.v, { toValue: 1, duration: 650, delay: p.delay, easing: Easing.out(Easing.quad), useNativeDriver: true }))).start();
  }, []); // eslint-disable-line
  return (
    <View style={{ width: size, height: size, overflow: 'visible' }}>
      {tiles.map((p, i) => (
        <Animated.View key={i} style={{
          position: 'absolute', left: p.col * t, top: p.row * t, width: t + 0.5, height: t + 0.5, overflow: 'hidden',
          borderRadius: p.v.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, t / 2, t / 2] }) as any,
          opacity: p.v.interpolate({ inputRange: [0, 0.15, 1], outputRange: [1, 1, 0] }),
          transform: [
            { translateX: p.v.interpolate({ inputRange: [0, 1], outputRange: [0, p.dx] }) },
            { translateY: p.v.interpolate({ inputRange: [0, 1], outputRange: [0, p.dy] }) },
            { rotate: p.v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${p.rot}deg`] }) },
            { scale: p.v.interpolate({ inputRange: [0, 1], outputRange: [1, 0.35] }) },
          ],
        }}>
          {uri
            ? <Image source={{ uri }} style={{ position: 'absolute', left: -p.col * t, top: -p.row * t, width: size, height: size }} />
            : <View style={{ flex: 1, backgroundColor: fallback ?? c.sub }} />}
        </Animated.View>
      ))}
      {/* keep the rounded silhouette for the first frame */}
      <View pointerEvents="none" style={{ position: 'absolute', width: size, height: size, borderRadius: radius }} />
    </View>
  );
}

/** Wraps a list row: when `dying` turns true the row fades/slides and shrinks, then calls onDone. */
export function DyingRow({ dying, onDone, children, style }: { dying: boolean; onDone: () => void; children: React.ReactNode; style?: ViewStyle }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!dying) return;
    Animated.timing(v, { toValue: 1, duration: 900, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(() => onDone());
  }, [dying]); // eslint-disable-line
  return (
    <Animated.View style={[style, dying && {
      opacity: v.interpolate({ inputRange: [0, 0.4, 1], outputRange: [1, 0.85, 0] }),
      transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, 24] }) }],
    }]}>
      {children}
    </Animated.View>
  );
}
