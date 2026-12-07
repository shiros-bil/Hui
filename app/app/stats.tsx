import React from 'react';
import { Stack } from 'expo-router';
import { useStore } from '../src/state/store';
import { Card, H, Row, Screen, T, useTheme } from '../src/ui/kit';

export default function Stats() {
  const { c } = useTheme();
  const st = useStore();
  const u = st.usage;
  const ok = u.filter((x) => x.ok);
  const byModel = new Map<string, { n: number; p: number; c: number; k: number }>();
  for (const x of ok) { const k = x.model; const v = byModel.get(k) ?? { n: 0, p: 0, c: 0, k: 0 }; v.n++; v.p += x.promptTokens; v.c += x.completionTokens; v.k += x.cachedTokens ?? 0; byModel.set(k, v); }
  const avg = ok.length ? Math.round(ok.reduce((s, x) => s + x.ms, 0) / ok.length) : 0;
  return (
    <Screen>
      <Stack.Screen options={{ title: 'Статистика' }} />
      <Row>
        {[['Запросов', u.length], ['Успешно', ok.length], ['Ошибок', u.length - ok.length], ['Сред. мс', avg]].map(([l, v]) => (
          <Card key={String(l)} style={{ flex: 1, alignItems: 'center' }}><T size={20} bold>{v}</T><T size={11} color={c.sub}>{l}</T></Card>
        ))}
      </Row>
      <H>По моделям</H>
      {[...byModel].map(([m, v]) => <Card key={m}><T bold>{m}</T><T size={12} color={c.sub}>{v.n} запросов · prompt {v.p} · completion {v.c} токенов · из кэша {v.k} ({v.p ? Math.round((v.k / v.p) * 100) : 0}%)</T></Card>)}
      <H>История API (последние 100)</H>
      {u.slice(0, 100).map((x, i) => (
        <T key={i} size={12} color={x.ok ? c.sub : c.danger}>{new Date(x.at).toLocaleString()} · {st.providers.find((p) => p.id === x.providerId)?.name ?? '?'} · {x.model} · {x.ok ? `${x.promptTokens}+${x.completionTokens} ток.${x.cachedTokens ? ` (кэш ${x.cachedTokens})` : ''} · ${x.ms} мс` : x.error}</T>
      ))}
    </Screen>
  );
}
