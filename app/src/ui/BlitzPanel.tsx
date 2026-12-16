import React, { useEffect, useRef, useState } from 'react';
import { Animated, AppState, Easing, Pressable, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { blitzRemaining, type BlitzEvent } from '../core/blitz';
import { Row, T, useTheme } from './kit';

export function BlitzPanel({ event, busy, onChoose, onTimeout, onStart }: { event: BlitzEvent; busy: boolean; onChoose: (action: string) => void; onTimeout: () => void; onStart: () => number | undefined }) {
  const { c } = useTheme();
  const [custom, setCustom] = useState('');
  const [closing, setClosing] = useState(false);
  const [remaining, setRemaining] = useState(event.seconds ?? 0);
  const progress = useRef(new Animated.Value(1)).current;
  const opacity = useRef(new Animated.Value(1)).current;
  const deadline = useRef<number | undefined>(undefined);
  const settled = useRef(false);
  const mounted = useRef(true);
  const live = useRef({ busy, onChoose, onTimeout, onStart });
  live.current = { busy, onChoose, onTimeout, onStart };
  const finish = (action?: string) => {
    if (settled.current || live.current.busy) return;
    const expired = !!deadline.current && blitzRemaining(deadline.current) === 0;
    settled.current = true;
    setClosing(true);
    progress.stopAnimation();
    if (!expired && action) { live.current.onChoose(action); return; }
    Animated.timing(opacity, { toValue: 0, duration: 240, useNativeDriver: true }).start(({ finished }) => {
      if (finished && mounted.current) live.current.onTimeout();
    });
  };
  useEffect(() => {
    mounted.current = true;
    if (!event.seconds) return () => { mounted.current = false; };
    deadline.current = live.current.onStart();
    if (!deadline.current) return () => { mounted.current = false; };
    const sync = () => {
      if (!deadline.current || settled.current || AppState.currentState !== 'active') return;
      const ms = blitzRemaining(deadline.current);
      setRemaining(Math.ceil(ms / 1000));
      if (ms === 0) finish();
    };
    const animate = () => {
      if (!deadline.current || settled.current) return;
      const ms = blitzRemaining(deadline.current);
      progress.setValue(Math.min(1, ms / (event.seconds! * 1000)));
      Animated.timing(progress, { toValue: 0, duration: ms, easing: Easing.linear, useNativeDriver: false }).start();
      sync();
    };
    animate();
    const interval = setInterval(sync, 50);
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') animate(); });
    return () => { mounted.current = false; clearInterval(interval); subscription.remove(); progress.stopAnimation(); opacity.stopAnimation(); };
  }, []); // Each scene/menu mounts with its own stable key.
  const blocked = busy || closing;
  const light = c.bg === '#FAFAFA';
  const chanceColor = (chance: number) => chance < 40 ? (light ? '#BA3232' : '#FF7777') : chance < 70 ? (light ? '#876000' : '#E8C96B') : (light ? '#237441' : '#82D6A0');
  return <Animated.View pointerEvents={closing ? 'none' : 'auto'} style={{ opacity, padding: 14, marginBottom: 10, borderRadius: 20, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, gap: 12 }}>
    <Row style={{ justifyContent: 'space-between', gap: 8 }}>
      <Row style={{ gap: 8 }}><View style={{ width: 26, height: 26, borderRadius: 8, backgroundColor: c.card2, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="flash" size={14} color={c.text} /></View><T size={11} bold color={c.sub} style={{ letterSpacing: 1.4 }}>БЛИЦ-ОТВЕТ</T></Row>
      <View style={{ backgroundColor: c.card2, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 9 }}><T size={11} color={c.sub}>{event.seconds ? `${remaining} с` : 'Без таймера'}</T></View>
    </Row>
    {event.seconds ? <View accessibilityRole="progressbar" accessibilityLabel={`Осталось ${remaining} секунд`} accessibilityValue={{ min: 0, max: event.seconds, now: remaining }} style={{ height: 3, backgroundColor: c.border, borderRadius: 2, overflow: 'hidden' }}><Animated.View style={{ height: 3, backgroundColor: '#FFFFFF', width: progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }} /></View> : null}
    <T size={14} style={{ lineHeight: 21 }}>{event.situation}</T>
    <View style={{ gap: 6 }}>
      {event.options.map((option, i) => <Pressable key={i} disabled={blocked} accessibilityRole="button" onPress={() => finish(option.label)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46, paddingHorizontal: 11, paddingVertical: 10, borderRadius: 12, backgroundColor: pressed ? c.border : c.card2, borderWidth: 1, borderColor: c.border, opacity: blocked ? 0.4 : 1 })}>
        <T size={11} color={c.dim} style={{ width: 16, textAlign: 'center' }}>{String(i + 1).padStart(2, '0')}</T>
        <T size={13} style={{ flex: 1, lineHeight: 19 }}>{option.label}</T>
        {option.chance !== undefined && <View style={{ paddingHorizontal: 7, paddingVertical: 4, borderRadius: 7, backgroundColor: chanceColor(option.chance) + '18' }}><T size={11} bold color={chanceColor(option.chance)}>{option.chance}%</T></View>}
      </Pressable>)}
    </View>
    <View style={{ borderTopWidth: 1, borderTopColor: c.border, paddingTop: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: c.card2, borderWidth: 1, borderColor: c.border, borderRadius: 13, paddingLeft: 11, paddingRight: 4, paddingVertical: 4, gap: 6 }}>
        <TextInput accessibilityLabel="Свой вариант действия" placeholder="Свой вариант…" placeholderTextColor={c.sub} value={custom} onChangeText={setCustom} maxLength={500} editable={!blocked} returnKeyType="send" style={{ flex: 1, minWidth: 0, color: c.text, fontSize: 13, paddingVertical: 7, paddingHorizontal: 0 }} onSubmitEditing={() => { if (!blocked && custom.trim()) finish(custom.trim()); }} />
        <Pressable accessibilityRole="button" accessibilityLabel="Отправить свой вариант" disabled={blocked || !custom.trim()} onPress={() => finish(custom.trim())} style={({ pressed }) => ({ width: 34, height: 34, borderRadius: 10, backgroundColor: custom.trim() ? c.accent : 'transparent', opacity: blocked ? 0.4 : pressed ? 0.7 : 1, alignItems: 'center', justifyContent: 'center' })}><Ionicons name="arrow-up" size={19} color={custom.trim() ? c.onAccent : c.dim} /></Pressable>
      </View>
    </View>
  </Animated.View>;
}
