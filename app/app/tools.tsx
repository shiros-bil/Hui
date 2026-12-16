import React from 'react';
import { Stack } from 'expo-router';
import { Switch, View } from 'react-native';
import { Card, Row, Screen, T, useTheme } from '../src/ui/kit';
import { useStore } from '../src/state/store';
import { FILE_FORMATS } from '../src/core/fileTools';

export default function Tools() {
  const { c } = useTheme();
  const enabled = useStore(s => !!s.settings.fileTools);
  return <Screen>
    <Stack.Screen options={{ title: 'Инструменты' }} />
    <T size={12} color={c.dim} style={{ opacity: 0.65, marginVertical: 12 }}>ИНСТРУМЕНТЫ</T>
    <Card>
      <Row>
        <View style={{ flex: 1 }}>
          <T bold>Создание и редактирование файлов</T>
          <T size={12} color={c.dim} style={{ marginTop: 6 }}>Может немного увеличить расход токенов.</T>
        </View>
        <Switch accessibilityLabel="Создание и редактирование файлов" value={enabled} onValueChange={fileTools => useStore.getState().setSettings({ fileTools })} />
      </Row>
      <T size={13} color={c.sub} style={{ marginTop: 12 }}>ИИ может прикреплять файлы к ответам и изменять отдельные фрагменты существующих файлов. Сохранение доступно в меню сообщения.</T>
      <T size={12} color={c.dim} style={{ marginTop: 10 }}>20 текстовых форматов: {FILE_FORMATS.join(', ')}.</T>
    </Card>
  </Screen>;
}
