import React from 'react';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useStore } from '../../src/state/store';
import { buildFor, chatProvider } from '../../src/state/engine';
import { Card, Row, Screen, T, useTheme } from '../../src/ui/kit';

export default function ContextInspector() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c } = useTheme();
  const state = useStore();
  const chat = state.chats.find(x => x.id === id);
  if (!chat) return null;
  const built = buildFor(chat);
  if (!built) return <Screen><T>В чате нет персонажей</T></Screen>;
  const provider = chatProvider(chat);
  const totals = Object.values(chat.tokenUsage ?? {}).reduce((sum, usage) => ({
    total: sum.total + usage.totalTokens,
    input: sum.input + usage.promptTokens,
    output: sum.output + usage.completionTokens,
    reasoning: sum.reasoning + usage.reasoningTokens,
    reasoningReported: sum.reasoningReported || usage.reasoningReported,
    cached: sum.cached + usage.cachedTokens,
    requests: sum.requests + usage.requests,
    reported: sum.reported + usage.reportedRequests,
  }), { total: 0, input: 0, output: 0, reasoning: 0, reasoningReported: false, cached: 0, requests: 0, reported: 0 });
  const n = (value: number) => value.toLocaleString('ru-RU');
  const rows = [
    ['Карточка персонажа', built.overview.character],
    ['Скрытые системные инструкции и инструменты', built.overview.system],
    ['Персона', built.overview.persona],
    ['История чата', built.overview.history],
  ] as const;
  return <Screen>
    <Stack.Screen options={{ title: 'Контекст' }} />
    <Card style={{ padding: 16 }}>
      <T size={13} color={c.sub}>Контекст модели</T>
      <T bold size={19} style={{ marginTop: 7 }}>~{n(built.totalTokens)} / {provider ? n(provider.maxContext) : '?'} ток.</T>
      <T size={12} color={c.sub} style={{ marginTop: 7 }}>Отвечает: {built.speaker.name} · отброшено сообщений: {built.droppedMessages}</T>
    </Card>
    <Card style={{ padding: 16 }}>
      <T size={13} color={c.sub}>Расход за чат</T>
      <T bold size={19} style={{ marginTop: 7 }}>{totals.requests ? `${n(totals.total)} ток.` : 'Пока нет данных'}</T>
      {totals.requests > 0 && <>
        <T size={12} color={c.sub} style={{ marginTop: 7 }}>Вход: {n(totals.input)} · выход: {n(totals.output)}</T>
        {totals.reasoningReported && <T size={12} color={c.sub} style={{ marginTop: 4 }}>Из выхода на мышление: {n(totals.reasoning)}</T>}
        {totals.cached > 0 && <T size={12} color={c.sub} style={{ marginTop: 4 }}>Из входа прочитано из кэша: {n(totals.cached)}</T>}
        {totals.reported < totals.requests && <T size={12} color={c.dim} style={{ marginTop: 4 }}>Часть расхода рассчитана приблизительно</T>}
      </>}
    </Card>
    {rows.map(([title, tokens]) => <Card key={title} style={{ paddingVertical: 18, paddingHorizontal: 16 }}>
      <Row style={{ justifyContent: 'space-between', gap: 16 }}>
        <T bold size={14} style={{ flex: 1, lineHeight: 21 }}>{title}</T>
        <T size={13} color={c.sub} style={{ fontVariant: ['tabular-nums'] }}>~{tokens.toLocaleString('ru-RU')} ток.</T>
      </Row>
    </Card>)}
  </Screen>;
}
