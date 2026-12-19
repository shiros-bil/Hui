import React, { useState } from 'react';
import { ActivityIndicator, Animated, Easing, LayoutAnimation, Modal, Platform, UIManager, Image, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View, type TextInputProps, type ViewStyle } from 'react-native';
import { SmartImage } from './SmartImage';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '../state/store';

/** Favorite star color. */
export const STAR = '#FFC83D';
export const DARK = { bg: '#080808', card: '#111111', card2: '#181818', border: '#262626', text: '#F5F5F5', sub: '#9A9A9A', dim: '#5E5E5E', accent: '#FFFFFF', onAccent: '#080808', danger: '#FF5A5A', ok: '#7CFFA0' };
export const LIGHT = { bg: '#FAFAFA', card: '#FFFFFF', card2: '#F0F0F0', border: '#E2E2E2', text: '#0A0A0A', sub: '#5E5E5E', dim: '#9A9A9A', accent: '#0A0A0A', onAccent: '#FFFFFF', danger: '#D32F2F', ok: '#1B873F' };
export type Theme = typeof DARK;

export function useTheme() {
  const s = useStore((x) => x.settings);
  const c = s.theme === 'light' ? LIGHT : DARK;
  const fs = (n: number) => Math.round(n * s.fontScale);
  return { c, fs, s };
}

export function Screen({ children, scroll = true, pad = true, style }: { children: React.ReactNode; scroll?: boolean; pad?: boolean; style?: ViewStyle }) {
  const { c } = useTheme();
  const ins = useSafeAreaInsets();
  if (!scroll) return <View style={[{ flex: 1, backgroundColor: c.bg }, pad && { padding: 16 }, style]}>{children}</View>;
  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={[pad && { padding: 16, paddingBottom: 130 + ins.bottom }, style]} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}

export function T({ children, size = 15, color, bold, style, numberOfLines, selectable }: { children: React.ReactNode; size?: number; color?: string; bold?: boolean; style?: any; numberOfLines?: number; selectable?: boolean }) {
  const { c, fs } = useTheme();
  return <Text selectable={selectable} numberOfLines={numberOfLines} style={[{ color: color ?? c.text, fontSize: fs(size), fontWeight: bold ? '600' : '400' }, style]}>{children}</Text>;
}

export function H({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 18, marginBottom: 8 }}>
      <T size={13} bold style={{ letterSpacing: 1.2, textTransform: 'uppercase', opacity: 0.6 }}>{children}</T>
      {right}
    </View>
  );
}

export function Card({ children, onPress, onLongPress, style }: { children: React.ReactNode; onPress?: () => void; onLongPress?: () => void; style?: ViewStyle }) {
  const { c } = useTheme();
  const sc = React.useRef(new Animated.Value(1)).current;
  const to = (v: number) => Animated.spring(sc, { toValue: v, useNativeDriver: true, speed: 40, bounciness: 6 }).start();
  const interactive = !!(onPress || onLongPress);
  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} onPressIn={() => interactive && to(0.97)} onPressOut={() => interactive && to(1)} disabled={!interactive} style={style?.flex ? { flex: style.flex } : undefined}>
      <Animated.View style={[{ backgroundColor: c.card, borderColor: c.border, borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, padding: 14, marginBottom: 10, transform: [{ scale: sc }] }, style, style?.flex ? { flex: 1 } : null]}>
        {children}
      </Animated.View>
    </Pressable>
  );
}

export function Btn({ title, onPress, icon, kind = 'primary', disabled, loading, small, style }: { title?: string; onPress?: () => void; icon?: keyof typeof Ionicons.glyphMap; kind?: 'primary' | 'ghost' | 'danger'; disabled?: boolean; loading?: boolean; small?: boolean; style?: ViewStyle }) {
  const { c, fs } = useTheme();
  const bg = kind === 'primary' ? c.accent : 'transparent';
  const fg = kind === 'primary' ? c.onAccent : kind === 'danger' ? c.danger : c.text;
  return (
    <Pressable disabled={disabled || loading} onPress={onPress} style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: bg, borderColor: kind === 'primary' ? bg : c.border, borderWidth: 1, borderRadius: 12, paddingVertical: small ? 7 : 11, paddingHorizontal: small ? 10 : 16, opacity: disabled ? 0.4 : pressed ? 0.7 : 1 }, style]}>
      {loading ? <ActivityIndicator size="small" color={fg} /> : icon ? <Ionicons name={icon} size={small ? 16 : 18} color={fg} /> : null}
      {title ? <Text style={{ color: fg, fontWeight: '600', fontSize: fs(small ? 13 : 15) }}>{title}</Text> : null}
    </Pressable>
  );
}

export function IconBtn({ icon, onPress, color, size = 22, disabled }: { icon: keyof typeof Ionicons.glyphMap; onPress?: () => void; color?: string; size?: number; disabled?: boolean }) {
  const { c } = useTheme();
  return (
    <Pressable hitSlop={8} disabled={disabled} onPress={onPress} style={({ pressed }) => ({ padding: 6, opacity: disabled ? 0.3 : pressed ? 0.5 : 1 })}>
      <Ionicons name={icon} size={size} color={color ?? c.text} />
    </Pressable>
  );
}

export function Field({ label, hint, multiline, value, onChangeText, ...rest }: TextInputProps & { label?: string; hint?: string }) {
  const { c, fs } = useTheme();
  const [focus, setFocus] = useState(false);
  return (
    <View style={{ marginBottom: 12 }}>
      {label ? <T size={13} color={c.sub} style={{ marginBottom: 6 }}>{label}</T> : null}
      <TextInput
        key={multiline ? 'multiline' : 'single'}
        value={value}
        onChangeText={onChangeText}
        multiline={multiline}
        placeholderTextColor={c.dim}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        textAlignVertical={multiline ? 'top' : 'center'}
        style={{ color: c.text, fontSize: fs(15), backgroundColor: c.card, borderColor: focus ? c.sub : c.border, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, minHeight: multiline ? 96 : undefined, maxHeight: multiline ? 320 : undefined }}
        {...rest}
      />
      {hint ? <T size={12} color={c.dim} style={{ marginTop: 4 }}>{hint}</T> : null}
    </View>
  );
}

export function NumField({ label, value, onChange, step = 1, min = -Infinity, max = Infinity, hint }: { label: string; value: number; onChange: (n: number) => void; step?: number; min?: number; max?: number; hint?: string }) {
  const { c } = useTheme();
  const [txt, setTxt] = useState(String(value));
  React.useEffect(() => setTxt(String(value)), [value]);
  const set = (n: number) => { const v = Math.max(min, Math.min(max, Math.round(n * 1000) / 1000)); onChange(v); setTxt(String(v)); };
  return (
    <View style={{ marginBottom: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <T size={14} style={{ flex: 1 }}>{label}</T>
        <View style={{ flexDirection: 'row', alignItems: 'center', borderColor: c.border, borderWidth: 1, borderRadius: 12 }}>
          <IconBtn icon="remove" size={18} onPress={() => set(value - step)} />
          <TextInput value={txt} onChangeText={setTxt} onEndEditing={() => { const n = Number(txt.replace(',', '.')); if (!isNaN(n)) set(n); else setTxt(String(value)); }} keyboardType="numeric" style={{ color: c.text, minWidth: 64, textAlign: 'center', paddingVertical: 6 }} />
          <IconBtn icon="add" size={18} onPress={() => set(value + step)} />
        </View>
      </View>
      {hint ? <T size={12} color={c.dim} style={{ marginTop: 4 }}>{hint}</T> : null}
    </View>
  );
}

export function Toggle({ label, value, onChange, hint }: { label: string; value: boolean; onChange: (v: boolean) => void; hint?: string }) {
  const { c } = useTheme();
  return (
    <Pressable onPress={() => onChange(!value)} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8, marginBottom: 4 }}>
      <View style={{ flex: 1 }}>
        <T>{label}</T>
        {hint ? <T size={12} color={c.dim}>{hint}</T> : null}
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: c.accent, false: c.border }} thumbColor={value ? c.onAccent : c.sub} />
    </Pressable>
  );
}

export function Chip({ label, active, onPress, onLongPress, star }: { label: string; active?: boolean; onPress?: () => void; onLongPress?: () => void; star?: boolean }) {
  const { c, fs } = useTheme();
  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: active ? c.accent : c.border, backgroundColor: active ? c.accent : 'transparent', marginRight: 6, marginBottom: 6 }}>
      <Text style={{ color: active ? c.onAccent : c.sub, fontSize: fs(13) }}>{star ? <Text style={{ color: STAR }}>★ </Text> : null}{label}</Text>
    </Pressable>
  );
}

export function Segmented<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 8 }}>{options.map((o) => <Chip key={o.value} label={o.label} active={o.value === value} onPress={() => onChange(o.value)} />)}</View>;
}

export function Avatar({ uri, name, size = 48 }: { uri?: string; name?: string; size?: number }) {
  const { c } = useTheme();
  if (uri) return <SmartImage uri={uri} size={size} style={{ width: size, height: size, borderRadius: size / 2.6, backgroundColor: c.card2 }} />;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2.6, backgroundColor: c.card2, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: c.border }}>
      <Text style={{ color: c.sub, fontSize: size * 0.4, fontWeight: '600' }}>{(name ?? '?').slice(0, 1).toUpperCase()}</Text>
    </View>
  );
}

export function Empty({ icon, title, text, action }: { icon: keyof typeof Ionicons.glyphMap; title: string; text?: string; action?: React.ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingVertical: 48, gap: 8 }}>
      <Ionicons name={icon} size={42} color={c.dim} />
      <T bold size={17}>{title}</T>
      {text ? <T color={c.sub} style={{ textAlign: 'center', maxWidth: 300 }}>{text}</T> : null}
      {action ? <View style={{ marginTop: 10 }}>{action}</View> : null}
    </View>
  );
}

export function Row({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 8 }, style]}>{children}</View>;
}

export function Bar({ percent }: { percent?: number }) {
  const { c } = useTheme();
  const p = Math.max(0, Math.min(100, percent ?? 0));
  return (
    <View style={{ height: 8, backgroundColor: c.card2, borderRadius: 4, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: c.border }}>
      <View style={{ width: `${p}%`, height: '100%', backgroundColor: p > 85 ? c.danger : c.accent }} />
    </View>
  );
}

// ---------- Animations ----------
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) UIManager.setLayoutAnimationEnabledExperimental(true);

/** Smoothly animate the next layout change (list insert/remove, expand/collapse). */
export function animateLayout() {
  LayoutAnimation.configureNext(LayoutAnimation.create(220, LayoutAnimation.Types.easeInEaseOut, LayoutAnimation.Properties.opacity));
}

/** Fade + slide-up on mount, staggered by index. */
export function FadeIn({ children, index = 0, style }: { children: React.ReactNode; index?: number; style?: ViewStyle }) {
  const v = React.useRef(new Animated.Value(0)).current;
  React.useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 320, delay: Math.min(index, 12) * 40, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, []); // eslint-disable-line
  return <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }]}>{children}</Animated.View>;
}

// ---------- Dropdown ----------
export interface DropItem<V extends string> { value: V; label: string; sub?: string; icon?: keyof typeof Ionicons.glyphMap; avatar?: string; left?: React.ReactNode }

export function Dropdown<V extends string>({ label, value, items, onChange, placeholder = 'Выбрать…', searchable, footer }: { label?: string; value?: V; items: DropItem<V>[]; onChange: (v: V) => void; placeholder?: string; searchable?: boolean; footer?: React.ReactNode }) {
  const { c, fs } = useTheme();
  const ins = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const cur = items.find((i) => i.value === value);
  const list = q ? items.filter((i) => (i.label + ' ' + (i.sub ?? '')).toLowerCase().includes(q.toLowerCase())) : items;
  return (
    <View style={{ marginBottom: 12 }}>
      {label ? <T size={13} color={c.sub} style={{ marginBottom: 6 }}>{label}</T> : null}
      <Pressable onPress={() => setOpen(true)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.card, borderColor: c.border, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 11, opacity: pressed ? 0.7 : 1 })}>
        {cur?.left ?? (cur?.icon ? <Ionicons name={cur.icon} size={18} color={c.text} /> : null)}
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={{ color: cur ? c.text : c.dim, fontSize: fs(15) }}>{cur?.label ?? placeholder}</Text>
          {cur?.sub ? <Text numberOfLines={1} style={{ color: c.dim, fontSize: fs(12) }}>{cur.sub}</Text> : null}
        </View>
        <Ionicons name="chevron-down" size={18} color={c.sub} />
      </Pressable>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: '#000b', justifyContent: 'flex-end' }} onPress={() => setOpen(false)}>
          <Pressable style={{ backgroundColor: c.card, borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, borderColor: c.border, maxHeight: '75%', paddingBottom: ins.bottom + 8 }}>
            <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: c.border, marginVertical: 10 }} />
            {label ? <T bold style={{ paddingHorizontal: 16, marginBottom: 6 }}>{label}</T> : null}
            {searchable && <View style={{ paddingHorizontal: 12 }}><Field placeholder="Поиск" value={q} onChangeText={setQ} autoCapitalize="none" /></View>}
            <ScrollView keyboardShouldPersistTaps="handled">
              {list.map((i, n) => (
                <FadeIn key={i.value} index={n}>
                  <Pressable onPress={() => { setOpen(false); setQ(''); onChange(i.value); }} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: pressed ? c.card2 : 'transparent' })}>
                    {i.left ? i.left : i.avatar !== undefined ? <Avatar uri={i.avatar || undefined} name={i.label} size={34} /> : i.icon ? <Ionicons name={i.icon} size={20} color={c.text} /> : null}
                    <View style={{ flex: 1 }}>
                      <T numberOfLines={1}>{i.label}</T>
                      {i.sub ? <T size={12} color={c.dim} numberOfLines={1}>{i.sub}</T> : null}
                    </View>
                    {i.value === value ? <Ionicons name="checkmark" size={20} color={c.text} /> : null}
                  </Pressable>
                </FadeIn>
              ))}
              {!list.length && <T color={c.dim} style={{ padding: 16 }}>Ничего нет</T>}
            </ScrollView>
            {footer ? <View style={{ paddingHorizontal: 12, paddingTop: 8 }} onTouchEnd={() => setOpen(false)}>{footer}</View> : null}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

/** Collapsible section with smooth expand/collapse. */
export function Section({ title, icon, children, initiallyOpen = true, right }: { title: string; icon?: keyof typeof Ionicons.glyphMap; children: React.ReactNode; initiallyOpen?: boolean; right?: React.ReactNode }) {
  const { c } = useTheme();
  const [open, setOpen] = useState(initiallyOpen);
  const rot = React.useRef(new Animated.Value(initiallyOpen ? 1 : 0)).current;
  const toggle = () => {
    animateLayout();
    Animated.timing(rot, { toValue: open ? 0 : 1, duration: 200, useNativeDriver: true }).start();
    setOpen(!open);
  };
  return (
    <View style={{ backgroundColor: c.card, borderColor: c.border, borderWidth: StyleSheet.hairlineWidth, borderRadius: 18, marginBottom: 12, overflow: 'hidden' }}>
      <Pressable onPress={toggle} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, backgroundColor: pressed ? c.card2 : 'transparent' })}>
        {icon ? <Ionicons name={icon} size={18} color={c.text} /> : null}
        <T bold style={{ flex: 1 }}>{title}</T>
        {right}
        <Animated.View style={{ transform: [{ rotate: rot.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] }) }] }}>
          <Ionicons name="chevron-down" size={18} color={c.sub} />
        </Animated.View>
      </Pressable>
      {open ? <View style={{ paddingHorizontal: 14, paddingBottom: 6 }}>{children}</View> : null}
    </View>
  );
}

export function Pill({ label, tone = 'sub' }: { label: string; tone?: 'ok' | 'danger' | 'sub' | 'accent' }) {
  const { c, fs } = useTheme();
  const col = tone === 'ok' ? c.ok : tone === 'danger' ? c.danger : tone === 'accent' ? c.text : c.sub;
  return (
    <View style={{ borderWidth: 1, borderColor: col, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 }}>
      <Text style={{ color: col, fontSize: fs(11), fontWeight: '600' }}>{label}</Text>
    </View>
  );
}

/** Rounded settings group. */
export function Group({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  const { c } = useTheme();
  return <View style={[{ backgroundColor: c.card, borderRadius: 20, borderWidth: 1, borderColor: c.border, paddingHorizontal: 14, paddingVertical: 4, marginBottom: 8 }, style]}>{children}</View>;
}
