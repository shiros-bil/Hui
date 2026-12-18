import React, { useEffect, useRef } from 'react';
import { Stack } from 'expo-router';
import { Animated, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Card, Row, Screen, T, Toggle, useTheme } from '../src/ui/kit';
import { useStore } from '../src/state/store';

export default function Tools() {
  const { c } = useTheme();
  const blitz = useStore(s => !!s.settings.blitzReplies);
  const enabled = useStore(s => !!s.settings.fileTools);
  const google = useStore(s => !!s.settings.autoTranslate);
  const ai = useStore(s => !!s.settings.aiTranslate);
  const progress = useRef(new Animated.Value(enabled ? 1 : 0)).current;
  useEffect(() => {
    const animation = Animated.spring(progress, { toValue: enabled ? 1 : 0, useNativeDriver: true, damping: 18, stiffness: 220, mass: 0.7 });
    animation.start();
    return () => animation.stop();
  }, [enabled, progress]);
  return <Screen>
    <Stack.Screen options={{ title: 'Доп' }} />
    <T size={12} color={c.sub} style={{ marginVertical: 12 }}>ДОП</T>
    <Card>
      <Row style={{ gap: 12 }}>
        <View style={{ flex: 1, gap: 5 }}>
          <T bold>Создание и редактирование файлов</T>
          <T size={12} color={c.sub}>Может немного увеличить расход токенов.</T>
        </View>
        <Pressable accessibilityRole="switch" accessibilityLabel="Создание и редактирование файлов" accessibilityState={{ checked: enabled }} hitSlop={8} onPress={() => useStore.getState().setSettings({ fileTools: !enabled })} style={({ pressed }) => ({ width: 52, height: 32, borderRadius: 18, padding: 4, backgroundColor: enabled ? c.accent : c.border, opacity: pressed ? 0.75 : 1 })}>
          <Animated.View style={{ width: 24, height: 24, borderRadius: 14, backgroundColor: enabled ? c.onAccent : c.sub, alignItems: 'center', justifyContent: 'center', transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [0, 20] }) }] }}>
            <Ionicons name={enabled ? 'checkmark' : 'remove'} size={16} color={enabled ? c.accent : c.card} />
          </Animated.View>
        </Pressable>
      </Row>
      <T size={13} color={c.sub} style={{ marginTop: 12 }}>ИИ может прикреплять файлы к ответам и редактировать их. Сохранение и отправка — в меню сообщения.</T>
    </Card>

    <T size={12} color={c.sub} style={{ marginVertical: 12 }}>РП МЕХАНИКИ</T>
    <Card>
      <Row style={{ gap: 12 }}>
        <View style={{ flex: 1 }}><T bold>Блиц-ответ</T><T size={12} color={c.sub} style={{ marginTop: 5 }}>Выбор действия во время сцены</T></View>
        <Pressable accessibilityRole="switch" accessibilityLabel="Блиц-ответ" accessibilityState={{ checked: blitz }} hitSlop={8} onPress={() => useStore.getState().setSettings({ blitzReplies: !blitz })} style={{ width: 52, height: 32, borderRadius: 18, padding: 4, backgroundColor: blitz ? c.accent : c.border }}>
          <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: blitz ? c.onAccent : c.sub, marginLeft: blitz ? 20 : 0, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={blitz ? 'checkmark' : 'remove'} size={16} color={blitz ? c.accent : c.card} /></View>
        </Pressable>
      </Row>
      <T size={13} color={c.sub} style={{ marginTop: 12 }}>ИИ сам предложит до трёх действий, когда это уместно. Можно написать свой вариант. Выбор и последствия останутся в сообщении сцены.</T>
    </Card>

    <T size={12} color={c.sub} style={{ marginVertical: 12 }}>ПЕРЕВОД</T>
    <Card>
      <Toggle
        label="Перевод через Google"
        hint="Автоперевод карточек, каталога и сообщений через Google"
        value={google}
        onChange={(v) => useStore.getState().setSettings(v ? { autoTranslate: true, aiTranslate: false } : { autoTranslate: false })}
      />
      <View style={{ height: 1, backgroundColor: c.border, marginVertical: 4 }} />
      <Toggle
        label="Перевод через ИИ"
        hint="ИИ переводит только стартовое приветствие и только по кнопке перевода в чате; остальное — через Google"
        value={ai}
        onChange={(v) => useStore.getState().setSettings(v ? { aiTranslate: true, autoTranslate: false } : { aiTranslate: false })}
      />
      <T size={12} color={c.dim} style={{ marginTop: 8 }}>Одновременно может быть включён только один способ: при включении другого предыдущий выключается автоматически. Модель для ИИ-перевода выбирается в настройках провайдера.</T>
    </Card>
  </Screen>;
}
