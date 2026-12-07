import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Stack } from 'expo-router';
import { useStore } from '../src/state/store';
import type { UsageRecord } from '../src/core/types';
import { ProviderLogo } from '../src/ui/ProviderLogo';
import { Card, Empty, H, Row, Screen, Segmented, T, animateLayout, useTheme } from '../src/ui/kit';

type Period = 'day' | 'week' | 'month' | 'all';
const SPAN: Record<Period, number> = { day: 864e5, week: 7 * 864e5, month: 30 * 864e5, all: Infinity };

const fmt = (n: number) => n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(n >= 1e4 ? 0 : 1)}K` : String(n);
const sec = (ms: number) => `${(ms / 1000).toFixed(ms >= 1e4 ? 0 : 1)} с`;

interface Agg { n: number; ok: number; inp: number; out: number; cache: number; ms: number; fm: number; fn: number }
const empty = (): Agg => ({ n: 0, ok: 0, inp: 0, out: 0, cache: 0, ms: 0, fm: 0, fn: 0 });
function add(a: Agg, x: UsageRecord) {
  a.n++;
  if (!x.ok) return;
  a.ok++; a.inp += x.promptTokens; a.out += x.completionTokens; a.cache += x.cachedTokens ?? 0; a.ms += x.ms;
  if (x.firstMs) { a.fm += x.firstMs; a.fn++; }
}

function Meter({ part, total, color }: { part: number; total: number; color: string }) {
  const { c } = useTheme();
  return (
    <View style={{ height: 6, borderRadius: 3, backgroundColor: c.card2, overflow: 'hidden', marginTop: 6 }}>
      <View style={{ width: `${total ? Math.max(2, (part / total) * 100) : 0}%`, height: '100%', borderRadius: 3, backgroundColor: color }} />
    </View>
  );
}

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  const { c } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: c.card2, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 12 }}>
      <T size={11} color={c.sub}>{label}</T>
      <T size={20} bold style={{ marginTop: 2 }}>{value}</T>
      {sub ? <T size={11} color={c.dim}>{sub}</T> : null}
    </View>
  );
}

export default function Stats() {
  const { c } = useTheme();
  const usage = useStore((s) => s.usage);
  const providers = useStore((s) => s.providers);
  const [period, setPeriod] = useState<Period>('all');
  const [open, setOpen] = useState<Record<string, boolean>>({});

  const { total, byProv, rows } = useMemo(() => {
    const since = Date.now() - SPAN[period];
    const rows = usage.filter((x) => x.at >= since);
    const total = empty();
    const byProv = new Map<string, { agg: Agg; models: Map<string, Agg> }>();
    for (const x of rows) {
      add(total, x);
      const p = byProv.get(x.providerId) ?? { agg: empty(), models: new Map() };
      add(p.agg, x);
      const m = p.models.get(x.model) ?? empty();
      add(m, x);
      p.models.set(x.model, m);
      byProv.set(x.providerId, p);
    }
    return { total, byProv: [...byProv].sort((a, b) => (b[1].agg.inp + b[1].agg.out) - (a[1].agg.inp + a[1].agg.out)), rows };
  }, [usage, period]);

  const tokens = total.inp + total.out;
  const errors = rows.filter((x) => !x.ok);
  const days = useMemo(() => {
    const m = new Map<string, UsageRecord[]>();
    for (const x of rows.slice(0, 100)) { const d = new Date(x.at).toLocaleDateString(); m.set(d, [...(m.get(d) ?? []), x]); }
    return [...m];
  }, [rows]);

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Статистика' }} />
      <Segmented value={period} onChange={setPeriod} options={[{ value: 'day', label: 'Сутки' }, { value: 'week', label: '7 дней' }, { value: 'month', label: '30 дней' }, { value: 'all', label: 'Всё' }]} />

      {!rows.length ? <Empty icon="stats-chart-outline" title="Пока нет запросов" text="Здесь появятся токены, время ответа и ошибки по каждому провайдеру и модели." /> : <>
        <Card style={{ paddingVertical: 18 }}>
          <T size={12} color={c.sub}>Токенов всего</T>
          <T size={38} bold style={{ marginTop: 2 }}>{fmt(tokens)}</T>
          <Row style={{ marginTop: 6, gap: 14, flexWrap: 'wrap' }}>
            <T size={13} color={c.sub}><Ionicons name="arrow-up" size={12} color={c.sub} /> вход {fmt(total.inp)}</T>
            <T size={13} color={c.sub}><Ionicons name="arrow-down" size={12} color={c.sub} /> ответ {fmt(total.out)}</T>
            {total.cache > 0 && <T size={13} color={c.ok}><Ionicons name="flash" size={12} color={c.ok} /> из кэша {Math.round((total.cache / Math.max(1, total.inp)) * 100)}%</T>}
          </Row>
          <View style={{ flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden', marginTop: 12, backgroundColor: c.card2 }}>
            <View style={{ flex: Math.max(0, total.inp - total.cache), backgroundColor: c.accent }} />
            <View style={{ flex: total.cache, backgroundColor: c.ok }} />
            <View style={{ flex: total.out, backgroundColor: c.sub }} />
          </View>
        </Card>
        <Row style={{ gap: 8, marginBottom: 10 }}>
          <Tile label="Запросы" value={String(total.n)} sub={`${total.ok} успешно`} />
          <Tile label="Ошибки" value={String(total.n - total.ok)} sub={total.n ? `${Math.round(((total.n - total.ok) / total.n) * 100)}%` : undefined} />
          <Tile label="Начало ответа" value={total.fn ? sec(total.fm / total.fn) : total.ok ? sec(total.ms / total.ok) : '—'} sub={total.fn && total.ok ? `целиком ${sec(total.ms / total.ok)}` : undefined} />
        </Row>

        <H>По провайдерам</H>
        {byProv.map(([pid, p]) => {
          const prov = providers.find((x) => x.id === pid);
          const ptok = p.agg.inp + p.agg.out;
          const isOpen = open[pid] ?? byProv.length === 1;
          return (
            <Card key={pid}>
              <Pressable onPress={() => { animateLayout(); setOpen((o) => ({ ...o, [pid]: !isOpen })); }}>
                <Row>
                  <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: c.card2, alignItems: 'center', justifyContent: 'center' }}>
                    {prov ? <ProviderLogo kind={prov.kind} size={22} color={c.text} /> : <Ionicons name="help" size={20} color={c.sub} />}
                  </View>
                  <View style={{ flex: 1 }}>
                    <T bold numberOfLines={1}>{prov?.name ?? 'Удалённый провайдер'}</T>
                    <T size={12} color={c.sub}>{p.agg.n} запр. · {fmt(ptok)} ток. · {p.models.size} {p.models.size === 1 ? 'модель' : p.models.size < 5 ? 'модели' : 'моделей'}</T>
                  </View>
                  <Ionicons name={isOpen ? 'chevron-up' : 'chevron-down'} size={18} color={c.sub} />
                </Row>
                <Meter part={ptok} total={tokens} color={c.accent} />
              </Pressable>
              {isOpen && <View style={{ marginTop: 10, borderTopWidth: 1, borderTopColor: c.border }}>
                {[...p.models].sort((a, b) => (b[1].inp + b[1].out) - (a[1].inp + a[1].out)).map(([model, m]) => (
                  <View key={model} style={{ paddingTop: 12 }}>
                    <Row style={{ justifyContent: 'space-between' }}>
                      <T bold size={14} numberOfLines={1} style={{ flex: 1 }}>{model}</T>
                      <T size={12} color={c.sub}>{fmt(m.inp + m.out)}</T>
                    </Row>
                    <T size={12} color={c.sub}>
                      {m.n} запр.{m.n - m.ok ? ` · ${m.n - m.ok} ошиб.` : ''} · ↑ {fmt(m.inp)} · ↓ {fmt(m.out)}{m.cache ? ` · кэш ${Math.round((m.cache / Math.max(1, m.inp)) * 100)}%` : ''}{m.fn ? ` · старт ${sec(m.fm / m.fn)}` : ''}{m.ok ? ` · всё ${sec(m.ms / m.ok)}` : ''}
                    </T>
                    <Meter part={m.inp + m.out} total={ptok} color={c.sub} />
                  </View>
                ))}
              </View>}
            </Card>
          );
        })}

        {errors.length > 0 && <>
          <H>Ошибки</H>
          {errors.slice(0, 10).map((x, i) => (
            <Card key={i} style={{ borderColor: c.danger, paddingVertical: 10 }}>
              <T size={12} color={c.dim}>{new Date(x.at).toLocaleString()} · {x.model}</T>
              <T size={13} color={c.danger} numberOfLines={3}>{x.error}</T>
            </Card>
          ))}
        </>}

        <H>История</H>
        {days.map(([day, list]) => (
          <View key={day} style={{ marginBottom: 10 }}>
            <T size={12} bold color={c.dim} style={{ marginBottom: 4 }}>{day}</T>
            <Card style={{ paddingVertical: 4 }}>
              {list.map((x, i) => (
                <Row key={i} style={{ paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: c.border }}>
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: x.ok ? c.ok : c.danger }} />
                  <T size={12} color={c.dim} style={{ width: 44 }}>{new Date(x.at).toLocaleTimeString().slice(0, 5)}</T>
                  <T size={13} numberOfLines={1} style={{ flex: 1 }}>{x.model}</T>
                  <T size={12} color={c.sub}>{x.ok ? `${fmt(x.promptTokens)} → ${fmt(x.completionTokens)} · ${x.firstMs ? `${sec(x.firstMs)} / ` : ''}${sec(x.ms)}` : 'ошибка'}</T>
                </Row>
              ))}
            </Card>
          </View>
        ))}
      </>}
    </Screen>
  );
}
