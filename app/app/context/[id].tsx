import React from 'react';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useStore } from '../../src/state/store';
import { buildFor } from '../../src/state/engine';
import { Card, Row, Screen, T, useTheme } from '../../src/ui/kit';

export default function ContextInspector() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c } = useTheme();
  const state = useStore();
  const chat = state.chats.find(x => x.id === id);
  if (!chat) return null;
  const built = buildFor(chat);
  if (!built) return <Screen><T>В чате нет персонажей</T></Screen>;
  const rows = [
    ['Карточка персонажа', built.overview.character],
    ['Скрытые системные инструкции и инструменты', built.overview.system],
    ['Персона', built.overview.persona],
    ['История чата', built.overview.history],
  ] as const;
  return <Screen>
    <Stack.Screen options={{ title: 'Контекст' }} />
    {rows.map(([title, tokens]) => <Card key={title} style={{ paddingVertical: 18, paddingHorizontal: 16 }}>
      <Row style={{ justifyContent: 'space-between', gap: 16 }}>
        <T bold size={14} style={{ flex: 1, lineHeight: 21 }}>{title}</T>
        <T size={13} color={c.sub} style={{ fontVariant: ['tabular-nums'] }}>~{tokens.toLocaleString('ru-RU')} ток.</T>
      </Row>
    </Card>)}
  </Screen>;
}
