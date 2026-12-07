import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { router, Stack } from 'expo-router';
import { useStore } from '../src/state/store';
import { appFetch, getKey } from '../src/state/engine';
import { newProvider } from '../src/core/providers';
import { checkOpenCode, windowsFromHeaders, type LimitWindow, type OpenCodeStatus } from '../src/core/opencode';
import { Bar, Btn, Card, Chip, Empty, Field, H, Row, Screen, T, useTheme } from '../src/ui/kit';

const NA = 'Недоступно';
function fmtReset(t?: number) {
  if (!t) return NA;
  const d = t - Date.now();
  if (d <= 0) return 'сброшен';
  const h = Math.floor(d / 3600000), m = Math.floor((d % 3600000) / 60000);
  return `через ${h ? `${h} ч ` : ''}${m} мин (${new Date(t).toLocaleString()})`;
}
const num = (n?: number, unit = '') => (n === undefined ? NA : `${unit === '$' ? '$' : ''}${n}${unit && unit !== '$' ? ' ' + unit : ''}`);

function WindowCard({ w }: { w: LimitWindow }) {
  const { c } = useTheme();
  return (
    <Card>
      <Row style={{ justifyContent: 'space-between', marginBottom: 8 }}><T bold>{w.label}</T><T bold>{w.percent !== undefined ? `${w.percent}%` : NA}</T></Row>
      <Bar percent={w.percent} />
      <T size={12} color={c.sub} style={{ marginTop: 8 }}>Использовано: {num(w.used, w.unit)} · Лимит: {num(w.limit, w.unit)} · Осталось: {num(w.remaining, w.unit)}</T>
      <T size={12} color={c.sub}>Сброс: {fmtReset(w.resetsAt)}</T>
    </Card>
  );
}

export default function OpenCode() {
  const { c } = useTheme();
  const st = useStore();
  const provs = st.providers.filter((p) => p.kind === 'opencode-go' || p.kind === 'opencode-zen');
  const [pid, setPid] = useState(provs[0]?.id);
  const prov = provs.find((p) => p.id === pid) ?? provs[0];
  const [status, setStatus] = useState<OpenCodeStatus | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    if (!prov) return;
    setBusy(true);
    const s = await checkOpenCode(prov, await getKey(prov.id), appFetch, st.settings.opencodeUsageUrl, st.lastHeaders[prov.id] ?? {});
    if (s.models.length) st.upsert('providers', { ...prov, models: s.models, model: prov.model || s.models[0] });
    setStatus(s);
    setBusy(false);
  }, [prov?.id, st.settings.opencodeUsageUrl]); // eslint-disable-line
  useEffect(() => { refresh(); }, [refresh]);
  // Live update from headers of real chat responses.
  const live = prov ? windowsFromHeaders(st.lastHeaders[prov.id] ?? {}) : [];
  const windows = status?.windows.length ? status.windows : live;

  if (!prov) return (
    <Screen>
      <Stack.Screen options={{ title: 'OpenCode Go' }} />
      <Empty icon="flash-outline" title="OpenCode Go не подключён" text="Нужен API-ключ из личного кабинета opencode.ai с активной подпиской Go. Ключ хранится только в Secure Storage устройства." action={<Btn title="Подключить" icon="key-outline" onPress={() => { const p = newProvider('opencode-go'); st.upsert('providers', p); router.push(`/provider/${p.id}`); }} />} />
    </Screen>
  );

  const authLabel = { ok: 'Действительна', invalid: 'Недействительна / истекла', error: 'Ошибка проверки', unknown: 'Не проверена' }[status?.auth ?? 'unknown'];
  const subLabel = { active: 'Активна (модели доступны)', inactive: 'Неактивна или лимит исчерпан', unknown: NA }[status?.subscription ?? 'unknown'];
  return (
    <Screen>
      <Stack.Screen options={{ title: 'OpenCode Go' }} />
      {provs.length > 1 && <Row style={{ flexWrap: 'wrap', gap: 0 }}>{provs.map((p) => <Chip key={p.id} label={p.name} active={p.id === prov.id} onPress={() => setPid(p.id)} />)}</Row>}
      <Card>
        <T size={22} bold>{prov.name}</T>
        <T size={12} color={c.dim}>{prov.baseUrl}</T>
        <View style={{ height: 10 }} />
        <T>Авторизация: <T bold color={status?.auth === 'ok' ? c.ok : status?.auth === 'unknown' ? c.sub : c.danger}>{authLabel}</T></T>
        <T>Подписка: <T bold>{subLabel}</T></T>
        <T size={12} color={c.dim}>Проверено: {status ? new Date(status.checkedAt).toLocaleTimeString() : '—'}</T>
        {status?.error ? <T size={12} color={c.danger} style={{ marginTop: 6 }}>{status.error}</T> : null}
        <Row style={{ marginTop: 12 }}>
          <Btn small icon="refresh" title="Обновить" loading={busy} onPress={refresh} />
          <Btn small kind="ghost" icon="key-outline" title="Ключ и параметры" onPress={() => router.push(`/provider/${prov.id}`)} />
        </Row>
      </Card>

      <H>Лимиты использования</H>
      {windows.length ? windows.map((w, i) => <WindowCard key={i} w={w} />) : <>
        <WindowCard w={{ label: 'Лимит 5 часов' }} />
        <WindowCard w={{ label: 'Недельный лимит' }} />
        <Card><T size={12} color={c.sub}>Сервис не вернул данных о квоте ни в ответах (заголовки rate-limit), ни через usage-endpoint, поэтому значения показаны как «Недоступно». Приложение не подставляет выдуманные цифры. Если OpenCode публикует endpoint использования для вашего аккаунта — укажите его ниже, ответ будет разобран автоматически.</T></Card>
      </>}
      <Field label="URL usage/quota endpoint (необязательно)" value={st.settings.opencodeUsageUrl} onChangeText={(v) => st.setSettings({ opencodeUsageUrl: v.trim() })} autoCapitalize="none" keyboardType="url" placeholder="https://…" hint="Запрос отправляется с вашим ключом в заголовке Authorization: Bearer." />

      <H>Доступные модели ({status?.models.length ?? prov.models.length})</H>
      <Row style={{ flexWrap: 'wrap', gap: 0 }}>{(status?.models.length ? status.models : prov.models).map((m) => <Chip key={m} label={m} active={m === prov.model} onPress={() => st.upsert('providers', { ...prov, model: m })} />)}</Row>
      <T size={12} color={c.dim}>Нажмите на модель, чтобы сделать её моделью по умолчанию. Модели MiniMax, Qwen и Claude автоматически отправляются через Anthropic-совместимый endpoint /messages.</T>

      {Object.keys(st.lastHeaders[prov.id] ?? {}).length > 0 && <>
        <H>Заголовки последнего ответа</H>
        <Card><T size={11} color={c.sub} selectable>{Object.entries(st.lastHeaders[prov.id]).filter(([k]) => /limit|quota|usage|reset|retry/i.test(k)).map(([k, v]) => `${k}: ${v}`).join('\n') || 'Нет заголовков о лимитах'}</T></Card>
      </>}
      <H>Сессии</H>
      <T size={12} color={c.sub}>Каждый диалог получает постоянный идентификатор, который отправляется в заголовке x-opencode-session во всех запросах генерации этого диалога, включая суммаризацию (OpenCode отклоняет генерацию без него ошибкой MissingSessionID); в запрос списка моделей не добавляется. ID сохраняется между перезапусками; новый чат — новый ID. User-Agent: ai-rp-studio/1.0.</T>
    </Screen>
  );
}
