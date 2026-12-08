// App-styled replacement for Alert.alert: same call shape, themed card instead of the system dialog.
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Pressable, ScrollView, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { T, useTheme } from './kit';

export interface DialogButton { text: string; style?: 'default' | 'cancel' | 'destructive'; onPress?: () => void }
interface Req { title: string; message?: string; buttons: DialogButton[] }

const queue: Req[] = [];
let push: (() => void) | null = null;

/** Drop-in for Alert.alert(title, message?, buttons?). */
export function alert(title: string, message?: string, buttons?: DialogButton[]) {
  queue.push({ title, message, buttons: buttons?.length ? buttons : [{ text: 'OK' }] });
  push?.();
}

export function DialogHost() {
  const { c } = useTheme();
  const [cur, setCur] = useState<Req | null>(null);
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    push = () => setCur((x) => x ?? queue.shift() ?? null);
    push();
    return () => { push = null; };
  }, []);
  useEffect(() => {
    if (!cur) return;
    v.setValue(0);
    Animated.timing(v, { toValue: 1, duration: 180, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [cur]); // eslint-disable-line

  const close = (b?: DialogButton) => {
    Animated.timing(v, { toValue: 0, duration: 120, useNativeDriver: true }).start(() => {
      setCur(queue.shift() ?? null);
      if (b?.onPress) setTimeout(b.onPress, 30);
    });
  };
  if (!cur) return null;
  const cancel = cur.buttons.find((b) => b.style === 'cancel');
  const danger = cur.buttons.some((b) => b.style === 'destructive');
  const vertical = cur.buttons.length > 2;
  const ordered = vertical ? [...cur.buttons.filter((b) => b.style === 'destructive'), ...cur.buttons.filter((b) => !b.style || b.style === 'default'), ...(cancel ? [cancel] : [])] : cur.buttons;

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={() => close(cancel)}>
      <Animated.View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', opacity: v, alignItems: 'center', justifyContent: 'center', padding: 28 }}>
        <Pressable style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }} onPress={() => cancel && close(cancel)} />
        <Animated.View style={{ width: '100%', maxWidth: 380, backgroundColor: c.card, borderRadius: 26, borderWidth: 1, borderColor: c.border, padding: 22, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }] }}>
          {danger && <View style={{ width: 46, height: 46, borderRadius: 16, backgroundColor: c.danger + '22', alignItems: 'center', justifyContent: 'center', marginBottom: 14 }}><Ionicons name="trash-outline" size={22} color={c.danger} /></View>}
          <T size={18} bold>{cur.title}</T>
          {cur.message ? <ScrollView style={{ maxHeight: 320, marginTop: 8 }}><T color={c.sub} size={14} selectable>{cur.message}</T></ScrollView> : null}
          <View style={{ flexDirection: vertical ? 'column' : 'row', gap: 8, marginTop: 20 }}>
            {ordered.map((b, i) => {
              const isCancel = b.style === 'cancel';
              const isDanger = b.style === 'destructive';
              const primary = !isCancel && (isDanger || i === ordered.length - 1 || vertical);
              const bg = isDanger ? c.danger : primary && !vertical ? c.accent : isCancel ? 'transparent' : c.card2;
              const fg = isDanger ? '#fff' : primary && !vertical ? c.onAccent : c.text;
              return (
                <Pressable key={i} onPress={() => close(b)} style={({ pressed }) => ({ flex: vertical ? undefined : 1, height: 46, borderRadius: 15, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, backgroundColor: bg, borderWidth: isCancel ? 1 : 0, borderColor: c.border, opacity: pressed ? 0.75 : 1 })}>
                  <T bold size={15} color={fg} numberOfLines={1}>{b.text}</T>
                </Pressable>
              );
            })}
          </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}
