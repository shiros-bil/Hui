import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useStore } from '../state/store';
import { appFetch, getKey } from '../state/engine';
import { checkOpenCode, windowsFromHeaders, type LimitWindow, type OpenCodeStatus } from '../core/opencode';
import { Bar, Btn, Card, Chip, FadeIn, Field, H, Row, T, useTheme } from './kit';
import type { ProviderConfig } from '../core/types';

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

/** OpenCode Go/Zen status, limits and models — embedded in the provider screen. */
export function OpenCodePanel({ prov }: { prov: ProviderConfig }) {
  const { c } = useTheme();
  const st = useStore();
  const [status, setStatus] = useState<OpenCodeStatus | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    setBusy(true);
    const s = await checkOpenCode(prov, await getKey(prov.id), appFetch, st.settings.opencodeUsageUrl, st.lastHeaders[prov.id] ?? {});
    const cur = useStore.getState().providers.find((p) => p.id === prov.id);
    if (s.models.length && cur) useStore.getState().upsert('providers', { ...cur, models: s.models, model: cur.model || s.models[0] });
    setStatus(s);
    setBusy(false);
  }, [prov.id, st.settings.opencodeUsageUrl]); // eslint-disable-line
  useEffect(() => { refresh(); }, [refresh]);
  const live = windowsFromHeaders(st.lastHeaders[prov.id] ?? {});
  const windows = status?.windows.length ? status.windows : live;
  const authLabel = { ok: 'Действительна', invalid: 'Недействительна / истекла', error: 'Ошибка проверки', unknown: 'Не проверена' }[status?.auth ?? 'unknown'];
  const subLabel = { active: 'Активна (модели доступны)', inactive: 'Неактивна или лимит исчерпан', unknown: NA }[status?.subscription ?? 'unknown'];
  return (
    <FadeIn>
      <H>OpenCode Go — подписка</H>
      <Card>
        <T>Авторизация: <T bold color={status?.auth === 'ok' ? c.ok : status?.auth === 'unknown' ? c.sub : c.danger}>{busy && !status ? '…' : authLabel}</T></T>
        <T>Подписка: <T bold>{subLabel}</T></T>
        <T size={12} color={c.dim}>Проверено: {status ? new Date(status.checkedAt).toLocaleTimeString() : '—'}</T>
        {status?.error ? <T size={12} color={c.danger} style={{ marginTop: 6 }}>{status.error}</T> : null}
        <Row style={{ marginTop: 12 }}><Btn small icon="refresh" title="Обновить" loading={busy} onPress={refresh} /></Row>
      </Card>
      <H>Лимиты использования</H>
      {windows.length ? windows.map((w, i) => <FadeIn key={i} index={i}><WindowCard w={w} /></FadeIn>) : <>
        <WindowCard w={{ label: 'Лимит 5 часов' }} />
        <WindowCard w={{ label: 'Недельный лимит' }} />
        <T size={12} color={c.dim}>Сервис не вернул данных о квоте (ни в заголовках ответов, ни через usage-endpoint), поэтому показано «Недоступно». Выдуманные цифры не подставляются.</T>
      </>}
      <Field label="URL usage/quota endpoint (необязательно)" value={st.settings.opencodeUsageUrl} onChangeText={(v) => st.setSettings({ opencodeUsageUrl: v.trim() })} autoCapitalize="none" keyboardType="url" placeholder="https://…" />
      {status?.models.length ? <>
        <H>Модели по подписке ({status.models.length})</H>
        <Row style={{ flexWrap: 'wrap', gap: 0 }}>{status.models.map((m) => <Chip key={m} label={m} active={m === prov.model} onPress={() => { const cur = useStore.getState().providers.find((p) => p.id === prov.id); if (cur) useStore.getState().upsert('providers', { ...cur, model: m }); }} />)}</Row>
      </> : null}
      {Object.keys(st.lastHeaders[prov.id] ?? {}).length > 0 && <Card><T size={11} color={c.sub} selectable>{Object.entries(st.lastHeaders[prov.id]).filter(([k]) => /limit|quota|usage|reset|retry/i.test(k)).map(([k, v]) => `${k}: ${v}`).join('\n') || 'Нет заголовков о лимитах в последнем ответе'}</T></Card>}
      <T size={12} color={c.dim}>Каждый диалог отправляет свой постоянный x-opencode-session. MiniMax, Qwen и Claude идут через /messages, остальные — через /chat/completions.</T>
    </FadeIn>
  );
}
