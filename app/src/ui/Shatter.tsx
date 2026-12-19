// "Turn to dust" delete effect for a whole card: the row is snapshotted, cut into a few hundred tiles (each tile
// shows its own piece of the snapshot, so particles carry the card's real colors) and the tiles blow away in a
// smooth wave from the left edge to the right. One native-driven animation value drives every tile.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, View, type LayoutChangeEvent, type ViewStyle } from 'react-native';
import { captureRef } from 'react-native-view-shot';

const DURATION = 420;
const SPAN = 0.42; // part of the timeline a single particle is in flight

function Dust({ uri, w, h, v }: { uri: string; w: number; h: number; v: Animated.Value }) {
  const tiles = useMemo(() => {
    const t = Math.max(8, Math.sqrt((w * h) / 160)); // ~160 particles (faster than 420)
    const cols = Math.ceil(w / t), rows = Math.ceil(h / t);
    const out = [];
    for (let r = 0; r < rows; r++) for (let col = 0; col < cols; col++) {
      const x = col / Math.max(1, cols - 1);
      const start = Math.min(1 - SPAN, x * (1 - SPAN) * 0.92 + Math.random() * 0.08); // left → right wave
      const end = start + SPAN * (0.7 + Math.random() * 0.3);
      out.push({
        col, row: r, t, start, end,
        dx: 30 + Math.random() * 90,
        dy: -(20 + Math.random() * 70) + (Math.random() - 0.5) * 30,
        rot: (Math.random() - 0.5) * 360,
      });
    }
    return out;
  }, [w, h]);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: w, height: h }}>
      {tiles.map((p, i) => {
        const range = { inputRange: [0, p.start, p.end, 1] };
        return (
          <Animated.View key={i} style={{
            position: 'absolute', left: p.col * p.t, top: p.row * p.t, width: p.t + 0.6, height: p.t + 0.6, overflow: 'hidden',
            opacity: v.interpolate({ ...range, outputRange: [1, 1, 0, 0] }),
            transform: [
              { translateX: v.interpolate({ ...range, outputRange: [0, 0, p.dx, p.dx] }) },
              { translateY: v.interpolate({ ...range, outputRange: [0, 0, p.dy, p.dy] }) },
              { rotate: v.interpolate({ ...range, outputRange: ['0deg', '0deg', `${p.rot}deg`, `${p.rot}deg`] }) },
              { scale: v.interpolate({ ...range, outputRange: [1, 1, 0.25, 0.25] }) },
            ],
          }}>
            <Image source={{ uri }} fadeDuration={0} style={{ position: 'absolute', left: -p.col * p.t, top: -p.row * p.t, width: w, height: h }} />
          </Animated.View>
        );
      })}
    </View>
  );
}

/** Wraps a list row: when `dying` turns true the whole row crumbles into dust, then onDone is called. */
export function DyingRow({ dying, onDone, children, style }: { dying: boolean; onDone: () => void; children: React.ReactNode; style?: ViewStyle }) {
  const ref = useRef<any>(null);
  const size = useRef({ w: 0, h: 0 });
  const v = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(1)).current;
  const [snap, setSnap] = useState<string | null>(null);

  useEffect(() => {
    if (!dying) return;
    let cancelled = false;
    const fallback = () => Animated.timing(fade, { toValue: 0, duration: 200, useNativeDriver: true }).start(() => onDone());
    captureRef(ref, { format: 'png', quality: 1, result: 'tmpfile' })
      .then((uri) => {
        if (cancelled) return;
        setSnap(uri);
        // give the tiles a frame to mount before the original disappears and the wave starts
        requestAnimationFrame(() => Animated.timing(v, { toValue: 1, duration: DURATION, easing: Easing.inOut(Easing.quad), useNativeDriver: true }).start(() => onDone()));
      })
      .catch(fallback);
    return () => { cancelled = true; };
  }, [dying]); // eslint-disable-line

  return (
    <View style={[style, { zIndex: snap ? 10 : 0 }]} onLayout={(e: LayoutChangeEvent) => { size.current = { w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height }; }}>
      <Animated.View ref={ref as any} collapsable={false} style={{ opacity: snap ? 0 : fade }}>
        {children}
      </Animated.View>
      {snap ? <Dust uri={snap} w={size.current.w} h={size.current.h} v={v} /> : null}
    </View>
  );
}
