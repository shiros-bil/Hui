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
  const providers = useStore((s) => s.providers);
  const [open, setOpen] = useState<number | null>(null);
  if (!chat) return null;
  const b = buildFor(chat);
  const prov = chatProvider(chat);
  if (!b) return <Screen><T>В чате нет персонажей</T></Screen>;
  const usage = Object.entries(chat.tokenUsage ?? {});
  const totals = usage.reduce((sum, [, u]) => ({
    total: sum.total + u.totalTokens,
    prompt: sum.prompt + u.promptTokens,
    output: sum.output + u.completionTokens,
    reasoning: sum.reasoning + u.reasoningTokens,
    reasoningReported: sum.reasoningReported || u.reasoningReported,
    cached: sum.cached + u.cachedTokens,
    requests: sum.requests + u.requests,
    reported: sum.reported + u.reportedRequests,
  }), { total: 0, prompt: 0, output: 0, reasoning: 0, reasoningReported: false, cached: 0, requests: 0, reported: 0 });
  const n = (value: number) => value.toLocaleString('ru-RU');
  return (
    <Screen>
      <Stack.Screen options={{ title: 'Context Inspector' }} />
      <Card>
        <T bold>~{b.totalTokens} токенов из {prov?.maxContext ?? '?'} (контекст)</T>
        <T size={13} color={c.sub}>Отвечает: {b.speaker.name} · сообщений: {b.messages.length} · отброшено из истории: {b.droppedMessages}</T>
      </Card>
      <Card>
        <T bold>{totals.requests ? n(totals.total) + ' токенов за чат' : 'Расход чата пока неизвестен'}</T>
        <T size={13} color={c.sub}>Вход: {n(totals.prompt)} · выход с мышлением: {n(totals.output)}</T>
        {totals.reasoningReported && <T size={13} color={c.sub}>Из выхода на мышление: {n(totals.reasoning)}</T>}
        {totals.cached > 0 && <T size={13} color={c.sub}>Из входа прочитано из кэша: {n(totals.cached)}</T>}
        {usage.map(([providerId, u]) => (
          <Row key={providerId} style={{ justifyContent: 'space-between', marginTop: 6 }}>
            <T size={13} color={c.sub} style={{ flex: 1 }}>{providers.find((p) => p.id === providerId)?.name ?? 'Удалённый провайдер'}</T>
            <T size={13}>{n(u.totalTokens)} ток.</T>
          </Row>
        ))}
        <T size={12} color={c.dim} style={{ marginTop: 8 }}>По данным API с этого обновления, включая повторные генерации и сжатие истории. Старые запросы без привязки к чату восстановить нельзя.</T>
        {totals.reported < totals.requests && <T size={12} color={c.dim}>Полные данные получены для {totals.reported} из {totals.requests} запросов. Провайдер вернул неполный учёт для остальных.</T>}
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
