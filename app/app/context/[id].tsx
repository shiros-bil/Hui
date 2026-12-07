import React, { useState } from 'react';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useStore } from '../../src/state/store';
import { buildFor, chatProvider } from '../../src/state/engine';
import { Card, H, Row, Screen, T, useTheme, Btn } from '../../src/ui/kit';
import * as Clipboard from 'expo-clipboard';

export default function ContextInspector() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c } = useTheme();
  const chat = useStore((s) => s.chats.find((x) => x.id === id));
  const [open, setOpen] = useState<number | null>(null);
  if (!chat) return null;
  const b = buildFor(chat);
  const prov = chatProvider(chat);
  if (!b) return <Screen><T>В чате нет персонажей</T></Screen>;
  return (
    <Screen>
      <Stack.Screen options={{ title: 'Context Inspector' }} />
      <Card>
        <T bold>~{b.totalTokens} токенов из {prov?.maxContext ?? '?'} (контекст)</T>
        <T size={13} color={c.sub}>Отвечает: {b.speaker.name} · сообщений: {b.messages.length} · отброшено из истории: {b.droppedMessages}</T>
        <T size={12} color={c.dim}>Оценка токенов эвристическая (символов на токен задаётся в настройках).</T>
      </Card>
      <H>Активные записи лорбуков ({b.activated.length})</H>
      {b.activated.length ? b.activated.map((a) => (
        <T key={a.entry.id} size={13} color={c.sub}>• {a.book} → {a.entry.title || a.entry.keys.join(', ')} ({a.reason}, prio {a.entry.priority})</T>
      )) : <T size={13} color={c.dim}>Нет совпадений</T>}
      <H right={<Btn small kind="ghost" title="Копировать JSON" onPress={() => Clipboard.setStringAsync(JSON.stringify(b.messages, null, 2))} />}>Что отправляется модели</H>
      {b.sections.map((s, i) => (
        <Card key={i} onPress={() => setOpen(open === i ? null : i)}>
          <Row style={{ justifyContent: 'space-between' }}>
            <T bold size={13} style={{ flex: 1 }} numberOfLines={1}>{s.block}</T>
            <T size={11} color={c.dim}>{s.role} · {s.tokens} ток.</T>
          </Row>
          <T size={13} color={c.sub} numberOfLines={open === i ? undefined : 3} selectable>{s.content}</T>
        </Card>
      ))}
    </Screen>
  );
}
