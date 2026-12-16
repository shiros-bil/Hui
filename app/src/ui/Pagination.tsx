import React from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { T, useTheme } from './kit';

export function Pagination({ page, hasNext, loading, onChange }: { page: number; hasNext: boolean; loading: boolean; onChange: (page: number) => void }) {
  const { c } = useTheme();
  const arrow = (direction: -1 | 1) => {
    const disabled = loading || (direction < 0 ? page <= 1 : !hasNext);
    return <Pressable accessibilityRole="button" accessibilityLabel={direction < 0 ? 'Предыдущая страница' : 'Следующая страница'} accessibilityState={{ disabled }} disabled={disabled} onPress={() => onChange(page + direction)} style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 16, backgroundColor: disabled ? c.card2 : direction > 0 ? c.accent : c.card2, justifyContent: 'center', alignItems: 'center', opacity: disabled ? 0.3 : pressed ? 0.7 : 1, transform: [{ scale: pressed ? 0.93 : 1 }] })}>
      <Ionicons name={direction < 0 ? 'chevron-back' : 'chevron-forward'} size={22} color={direction > 0 && !disabled ? c.onAccent : c.text} />
    </Pressable>;
  };
  return <View style={{ marginTop: 18, padding: 8, borderRadius: 24, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
    {arrow(-1)}
    <View accessibilityLiveRegion="polite" style={{ flex: 1, alignItems: 'center', gap: 3 }}>
      <T size={10} color={c.sub} style={{ letterSpacing: 1.6 }}>СТРАНИЦА</T>
      {loading ? <ActivityIndicator size="small" color={c.text} /> : <T size={20} bold>{String(page).padStart(2, '0')}</T>}
    </View>
    {arrow(1)}
  </View>;
}
