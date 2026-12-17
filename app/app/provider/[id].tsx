import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useStore } from '../../src/state/store';
import { secrets } from '../../src/core/db';
import { appFetch, SUMMARY_LEVELS } from '../../src/state/engine';
import { humanError, listModels, presetOf, testConnection } from '../../src/core/providers';
import type { ReasoningLevel, ApiFormat, ProviderConfig } from '../../src/core/types';
import { safeJson } from '../../src/core/util';
import { Btn, Dropdown, FadeIn, Field, NumField, Pill, Row, Screen, Section, Segmented, T, Toggle, useTheme } from '../../src/ui/kit';
import { ProviderLogo } from '../../src/ui/ProviderLogo';
import { PROVIDER_BLURB, PROVIDER_ICON } from '../../src/ui/providerIcon';
import { confirm } from '../../src/ui/files';
import { alert } from '../../src/ui/Dialog';

export default function ProviderEdit() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c } = useTheme();
  const st = useStore();
  const p = st.providers.find((x) => x.id === id);
  const [key, setKey] = useState('');
  const [hasKey, setHasKey] = useState(false);
  const [busy, setBusy] = useState<'' | 'test' | 'models'>('');
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [manual, setManual] = useState('');
  useEffect(() => { secrets.get(`key:${id}`).then((k) => setHasKey(!!k)); }, [id]);
  if (!p) return null;
  const preset = presetOf(p.kind);
  const caps = preset.caps;
  const active = (st.settings.activeProviderId ?? st.providers[0]?.id) === p.id;
  const set = (x: Partial<ProviderConfig>) => st.upsert('providers', { ...p, ...x });
  const setP = (k: keyof ProviderConfig['params'], v: any) => set({ params: { ...p.params, [k]: v } });
  const saveKey = async () => { if (key.trim()) { await secrets.set(`key:${p.id}`, key.trim()); setKey(''); setHasKey(true); } };
  const getK = async () => { await saveKey(); return (await secrets.get(`key:${p.id}`)) ?? ''; };
  const test = async () => { setBusy('test'); setStatus(null); try { setStatus({ ok: true, text: await testConnection(p, await getK(), appFetch) }); } catch (e) { setStatus({ ok: false, text: humanError(e) }); } setBusy(''); };
  const loadModels = async () => { setBusy('models'); try { const m = await listModels(p, await getK(), appFetch); set({ models: m, model: p.model || m[0] || '' }); setStatus({ ok: true, text: `Загружено моделей: ${m.length}` }); } catch (e) { alert('Ошибка', humanError(e)); } setBusy(''); };
  const insecure = p.baseUrl.startsWith('http://') && !/\/\/(localhost|127\.|10\.|192\.168\.)/.test(p.baseUrl);

  return (
    <Screen>
      <Stack.Screen options={{ title: '' }} />
      <FadeIn>
        <View style={{ alignItems: 'center', paddingVertical: 8, marginBottom: 12 }}>
          <View style={{ width: 72, height: 72, borderRadius: 22, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center', marginBottom: 10 }}>
            <ProviderLogo kind={p.kind} size={36} color={c.onAccent} />
          </View>
          <T size={22} bold>{p.name}</T>
          <T size={13} color={c.sub}>{preset.label} · {PROVIDER_BLURB[p.kind]}</T>
          <Row style={{ marginTop: 10, gap: 6 }}>
            {active ? <Pill label="по умолчанию" tone="accent" /> : null}
            <Pill label={hasKey ? 'ключ сохранён' : 'нет ключа'} tone={hasKey ? 'ok' : 'danger'} />
            {status ? <Pill label={status.ok ? 'подключено' : 'ошибка'} tone={status.ok ? 'ok' : 'danger'} /> : null}
          </Row>
          {!active && <Btn small kind="ghost" title="Сделать по умолчанию" style={{ marginTop: 10 }} onPress={() => st.setSettings({ activeProviderId: p.id })} />}
        </View>
      </FadeIn>

      <FadeIn index={1}>
        <Section title="Подключение" icon="link-outline">
          <Field label="Название" value={p.name} onChangeText={(v) => set({ name: v })} />
          <Field label={hasKey ? 'API-ключ (сохранён — введите новый, чтобы заменить)' : 'API-ключ'} value={key} onChangeText={setKey} secureTextEntry placeholder={preset.keyHint} autoCapitalize="none" onEndEditing={saveKey} />
          <Field label="Base URL" value={p.baseUrl} onChangeText={(v) => set({ baseUrl: v.trim() })} autoCapitalize="none" keyboardType="url" hint={insecure ? '⚠ Не HTTPS: ключ будет передан открытым текстом' : undefined} />
          {p.kind === 'custom' && <>
            <T size={13} color={c.sub}>Формат API</T>
            <Segmented<ApiFormat> value={p.format} onChange={(v) => set({ format: v })} options={[{ value: 'openai', label: 'OpenAI' }, { value: 'anthropic', label: 'Anthropic' }, { value: 'gemini', label: 'Gemini' }]} />
          </>}
          <Row style={{ marginBottom: 10 }}>
            <Btn icon="pulse-outline" title="Проверить" loading={busy === 'test'} onPress={test} style={{ flex: 1 }} />
            {hasKey && <Btn kind="ghost" icon="trash-outline" onPress={() => confirm('Удалить ключ?', p.name, async () => { await secrets.del(`key:${p.id}`); setHasKey(false); })} />}
          </Row>
          {status ? <T size={13} color={status.ok ? c.ok : c.danger} style={{ marginBottom: 10 }}>{status.text}</T> : null}
        </Section>
      </FadeIn>

      <FadeIn index={2}>
        <Section title="Модель" icon="hardware-chip-outline" right={<T size={12} color={c.dim}>{p.models.length}</T>}>
          <Dropdown label="Модель по умолчанию" value={p.model} searchable items={Array.from(new Set([...(p.model ? [p.model] : []), ...p.models])).map((m) => ({ value: m, label: m }))} onChange={(m) => set({ model: m })} placeholder={p.models.length ? 'Выберите модель' : 'Загрузите список или добавьте вручную'} />
          <Btn kind="ghost" icon="cloud-download-outline" title="Загрузить список моделей" loading={busy === 'models'} disabled={!caps.listModels} onPress={loadModels} style={{ marginBottom: 10 }} />
          <Row style={{ alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}><Field value={manual} onChangeText={setManual} placeholder="Добавить ID модели вручную" autoCapitalize="none" /></View>
            <Btn icon="add" onPress={() => { const m = manual.trim(); if (m) { set({ models: Array.from(new Set([...p.models, m])), model: m }); setManual(''); } }} />
          </Row>
          <NumField label="Макс. контекст (токены)" value={p.maxContext} step={1024} min={512} max={2000000} onChange={(v) => set({ maxContext: v })} />
          <NumField label="Макс. токенов ответа" value={p.params.maxTokens} step={50} min={16} max={64000} onChange={(v) => setP('maxTokens', v)} />
          <T size={12} color={c.dim} style={{ margin: -4, marginBottom: 10 }}>Для моделей с мышлением к лимиту автоматически добавляется бюджет размышлений (у GLM-5.3+ и других OpenAI-совместимых моделей размышления и ответ делят один лимит).</T>
          <Toggle label="Streaming" hint="Ответ печатается по мере генерации" value={p.stream} onChange={(v) => set({ stream: v })} />
          <T size={13} color={c.sub}>Бюджет мышления</T>
          <Segmented<ReasoningLevel> value={p.reasoning ?? 'auto'} onChange={(v) => set({ reasoning: v === 'auto' ? undefined : v })} options={[{ value: 'auto', label: 'Авто' }, { value: 'off', label: 'Выкл' }, { value: 'min', label: 'Мин' }, { value: 'low', label: 'Низкий' }, { value: 'medium', label: 'Средний' }, { value: 'high', label: 'Высокий' }, { value: 'max', label: 'Максимум' }]} />
          <T size={12} color={c.dim} style={{ marginBottom: 10 }}>{({ auto: 'Как решит модель/провайдер.', off: 'Без размышлений: быстрее и дешевле, весь лимит уходит на ответ. Если модель не умеет отключать мышление, будет минимальным (у GLM-5.3+ — low).', min: 'Совсем коротко подумать (~1K токенов).', low: 'Немного подумать (~2K токенов).', medium: 'Средне (~8K токенов).', high: 'Глубоко (~24K токенов): дольше и дороже. У GLM-5.3+ отправляется максимальный уровень max.', max: 'Максимально глубоко (~48K токенов): для моделей с уровнем max (GLM-5.3+, GPT-5.x и др.), дольше и дороже.' } as Record<string, string>)[p.reasoning ?? 'auto']} Работает только у моделей с мышлением; если модель не поддерживает настройку, запрос уйдёт без неё.</T>
          <Dropdown label="Модель для сжатия контекста" value={p.summaryModel || ''} searchable items={[{ value: '', label: 'Та же, что в чате' }, ...Array.from(new Set([...(p.model ? [p.model] : []), ...p.models])).map((m) => ({ value: m, label: m }))]} onChange={(m) => set({ summaryModel: m || undefined })} />
          <T size={12} color={c.dim} style={{ marginTop: -4, marginBottom: 10 }}>Пишет краткое содержание истории, когда чат становится длинным. Подойдёт быстрая и дешёвая модель.</T>
          <T size={13} color={c.sub}>Сила сжатия</T>
          <Segmented<'1' | '2' | '3' | '4'> value={String(p.summaryStrength ?? 2) as any} onChange={(v) => set({ summaryStrength: Number(v) as 1 | 2 | 3 | 4 })} options={SUMMARY_LEVELS.map((l, i) => ({ value: String(i + 1) as any, label: l.label }))} />
          <T size={12} color={c.dim} style={{ marginBottom: 10 }}>До ~{SUMMARY_LEVELS[(p.summaryStrength ?? 2) - 1].words} слов. Слабее — больше деталей сохраняется, но больше токенов в каждом запросе; сильнее — короче и дешевле, мелочи теряются.</T>
        </Section>
      </FadeIn>


      <FadeIn index={4}>
        <Section title="Параметры генерации" icon="options-outline" initiallyOpen={false}>
          <NumField label="Temperature" value={p.params.temperature} step={0.05} min={0} max={2} onChange={(v) => setP('temperature', v)} />
          <NumField label="Top P" value={p.params.topP} step={0.01} min={0} max={1} onChange={(v) => setP('topP', v)} />
          <NumField label={`Top K${caps.topK ? '' : ' — не поддерживается'}`} value={p.params.topK} min={0} max={500} onChange={(v) => setP('topK', v)} />
          <NumField label={`Frequency Penalty${caps.frequencyPenalty ? '' : ' — не поддерживается'}`} value={p.params.frequencyPenalty} step={0.05} min={-2} max={2} onChange={(v) => setP('frequencyPenalty', v)} />
          <NumField label={`Presence Penalty${caps.presencePenalty ? '' : ' — не поддерживается'}`} value={p.params.presencePenalty} step={0.05} min={-2} max={2} onChange={(v) => setP('presencePenalty', v)} />
          <NumField label={`Repetition Penalty${caps.repetitionPenalty ? '' : ' — не поддерживается'}`} value={p.params.repetitionPenalty} step={0.01} min={0.5} max={2} onChange={(v) => setP('repetitionPenalty', v)} />
          <Field label="Stop sequences (через |)" value={p.params.stop.join('|')} onChangeText={(v) => setP('stop', v.split('|').filter(Boolean))} />
        </Section>
      </FadeIn>

      <FadeIn index={5}>
        <Section title="Дополнительно" icon="construct-outline" initiallyOpen={false}>
          <Field label="Доп. параметры тела запроса (JSON)" multiline value={p.extraBody} onChangeText={(v) => set({ extraBody: v })} autoCapitalize="none" hint={p.extraBody && safeJson(p.extraBody, null) === null ? '⚠ Невалидный JSON — будет проигнорирован' : 'Например {"reasoning": {"effort": "low"}}'} />
          <Field label="Доп. заголовки (JSON)" multiline value={p.extraHeaders} onChangeText={(v) => set({ extraHeaders: v })} autoCapitalize="none" />
          <Btn kind="danger" icon="trash-outline" title="Удалить подключение" style={{ marginBottom: 10 }} onPress={() => confirm('Удалить подключение?', p.name, async () => { await secrets.del(`key:${p.id}`); st.del('providers', p.id); router.back(); })} />
        </Section>
      </FadeIn>
    </Screen>
  );
}
