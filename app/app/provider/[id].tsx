import React, { useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useStore } from '../../src/state/store';
import { secrets } from '../../src/core/db';
import { appFetch } from '../../src/state/engine';
import { humanError, listModels, presetOf, testConnection } from '../../src/core/providers';
import type { ApiFormat, ProviderConfig } from '../../src/core/types';
import { Btn, Card, Chip, Dropdown, FadeIn, Field, H, NumField, Row, Screen, Segmented, T, Toggle, useTheme } from '../../src/ui/kit';
import { OpenCodePanel } from '../../src/ui/OpenCodePanel';
import { confirm } from '../../src/ui/files';
import { safeJson } from '../../src/core/util';

export default function ProviderEdit() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c } = useTheme();
  const st = useStore();
  const p = st.providers.find((x) => x.id === id);
  const [key, setKey] = useState('');
  const [hasKey, setHasKey] = useState(false);
  const [busy, setBusy] = useState<'' | 'test' | 'models'>('');
  const [status, setStatus] = useState('');
  const [manual, setManual] = useState('');
  useEffect(() => { secrets.get(`key:${id}`).then((k) => setHasKey(!!k)); }, [id]);
  if (!p) return null;
  const caps = presetOf(p.kind).caps;
  const set = (x: Partial<ProviderConfig>) => st.upsert('providers', { ...p, ...x });
  const setP = (k: keyof ProviderConfig['params'], v: any) => set({ params: { ...p.params, [k]: v } });
  const saveKey = async () => { if (key) { await secrets.set(`key:${p.id}`, key.trim()); setKey(''); setHasKey(true); } };
  const getK = async () => { await saveKey(); return (await secrets.get(`key:${p.id}`)) ?? ''; };

  return (
    <Screen>
      <Stack.Screen options={{ title: p.name }} />
      <Field label="Название" value={p.name} onChangeText={(v) => set({ name: v })} />
      <Field label="Base URL" value={p.baseUrl} onChangeText={(v) => set({ baseUrl: v.trim() })} autoCapitalize="none" keyboardType="url" hint={p.baseUrl.startsWith('http://') && !/\/\/(localhost|127\.|10\.|192\.168\.)/.test(p.baseUrl) ? '⚠ Не HTTPS: ключ будет передан открытым текстом' : undefined} />
      <Field label={`API Key ${hasKey ? '(сохранён в Secure Storage — введите новый, чтобы заменить)' : ''}`} value={key} onChangeText={setKey} secureTextEntry placeholder={presetOf(p.kind).keyHint} autoCapitalize="none" onEndEditing={saveKey} />
      {hasKey && <Btn small kind="ghost" title="Удалить ключ" onPress={async () => { await secrets.del(`key:${p.id}`); setHasKey(false); }} />}
      {p.kind === 'custom' && <>
        <T size={13} color={c.sub}>Формат API</T>
        <Segmented<ApiFormat> value={p.format} onChange={(v) => set({ format: v })} options={[{ value: 'openai', label: 'OpenAI' }, { value: 'anthropic', label: 'Anthropic' }, { value: 'gemini', label: 'Gemini' }]} />
      </>}
      <Row style={{ marginVertical: 8 }}>
        <Btn icon="pulse-outline" title="Проверить" loading={busy === 'test'} onPress={async () => { setBusy('test'); setStatus(''); try { setStatus(await testConnection(p, await getK(), appFetch)); } catch (e) { setStatus('✕ ' + humanError(e)); } setBusy(''); }} />
        <Btn kind="ghost" icon="list-outline" title="Загрузить модели" loading={busy === 'models'} disabled={!caps.listModels} onPress={async () => { setBusy('models'); try { const m = await listModels(p, await getK(), appFetch); set({ models: m, model: p.model || m[0] || '' }); setStatus(`Загружено моделей: ${m.length}`); } catch (e) { Alert.alert('Ошибка', humanError(e)); } setBusy(''); }} />
      </Row>
      {status ? <FadeIn><Card><T size={13} color={status.startsWith('✕') ? c.danger : c.ok}>{status}</T></Card></FadeIn> : null}

      <H>Модель</H>
      <Dropdown label="Модель по умолчанию" value={p.model} searchable items={Array.from(new Set([...(p.model ? [p.model] : []), ...p.models])).map((m) => ({ value: m, label: m }))} onChange={(m) => set({ model: m })} placeholder={p.models.length ? 'Выберите модель' : 'Нажмите «Загрузить модели» или добавьте вручную'} />
      <Row>
        <Field value={manual} onChangeText={setManual} placeholder="Добавить модель вручную" autoCapitalize="none" />
        <Btn small title="+" onPress={() => { if (manual.trim()) { set({ models: Array.from(new Set([...p.models, manual.trim()])), model: manual.trim() }); setManual(''); } }} style={{ marginBottom: 12 }} />
      </Row>

      {(p.kind === 'opencode-go' || p.kind === 'opencode-zen') && <OpenCodePanel prov={p} />}

      <H>Генерация</H>
      <NumField label="Макс. контекст (токены)" value={p.maxContext} step={1024} min={512} max={2000000} onChange={(v) => set({ maxContext: v })} />
      <NumField label="Макс. токенов ответа" value={p.params.maxTokens} step={50} min={16} max={64000} onChange={(v) => setP('maxTokens', v)} />
      <NumField label="Temperature" value={p.params.temperature} step={0.05} min={0} max={2} onChange={(v) => setP('temperature', v)} />
      <NumField label="Top P" value={p.params.topP} step={0.01} min={0} max={1} onChange={(v) => setP('topP', v)} />
      <NumField label={`Top K${caps.topK ? '' : ' (не поддерживается)'}`} value={p.params.topK} min={0} max={500} onChange={(v) => setP('topK', v)} />
      <NumField label={`Frequency Penalty${caps.frequencyPenalty ? '' : ' (не поддерживается)'}`} value={p.params.frequencyPenalty} step={0.05} min={-2} max={2} onChange={(v) => setP('frequencyPenalty', v)} />
      <NumField label={`Presence Penalty${caps.presencePenalty ? '' : ' (не поддерживается)'}`} value={p.params.presencePenalty} step={0.05} min={-2} max={2} onChange={(v) => setP('presencePenalty', v)} />
      <NumField label={`Repetition Penalty${caps.repetitionPenalty ? '' : ' (не поддерживается)'}`} value={p.params.repetitionPenalty} step={0.01} min={0.5} max={2} onChange={(v) => setP('repetitionPenalty', v)} />
      <Field label="Stop sequences (через |)" value={p.params.stop.join('|')} onChangeText={(v) => setP('stop', v.split('|').filter(Boolean))} />
      <Toggle label="Streaming" value={p.stream} onChange={(v) => set({ stream: v })} />
      <Field label="Доп. параметры тела запроса (JSON)" multiline value={p.extraBody} onChangeText={(v) => set({ extraBody: v })} autoCapitalize="none" hint={p.extraBody && safeJson(p.extraBody, null) === null ? '⚠ Невалидный JSON — будет проигнорирован' : 'Например {"reasoning": {"effort": "low"}}'} />
      <Field label="Доп. заголовки (JSON)" multiline value={p.extraHeaders} onChangeText={(v) => set({ extraHeaders: v })} autoCapitalize="none" />
      <Row style={{ marginTop: 16 }}>
        <Btn title="Сделать активным" onPress={() => st.setSettings({ activeProviderId: p.id })} disabled={st.settings.activeProviderId === p.id} />
        <Btn kind="danger" title="Удалить" onPress={() => confirm('Удалить подключение?', p.name, async () => { await secrets.del(`key:${p.id}`); st.del('providers', p.id); router.back(); })} />
      </Row>
    </Screen>
  );
}
