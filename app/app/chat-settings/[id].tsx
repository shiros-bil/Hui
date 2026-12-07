import React, { useState } from 'react';
import { Alert } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useStore } from '../../src/state/store';
import { chatParticipants, chatProvider, chatToText, effectiveParams, summarize } from '../../src/state/engine';
import { DEFAULT_PARAMS } from '../../src/core/providers';
import type { Chat, SamplingParams } from '../../src/core/types';
import { Btn, Card, Chip, Dropdown, Field, H, NumField, Row, Screen, T, Toggle, useTheme } from '../../src/ui/kit';
import { presetOf } from '../../src/core/providers';
import { PROVIDER_ICON } from '../../src/ui/providerIcon';
import { confirm, shareFile } from '../../src/ui/files';
import { sessionId } from '../../src/core/util';

export default function ChatSettings() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c } = useTheme();
  const st = useStore();
  const chat = st.chats.find((x) => x.id === id);
  const [sum, setSum] = useState(false);
  if (!chat) return null;
  const set = (p: Partial<Chat>) => st.upsert('chats', { ...chat, ...p });
  const prov = chatProvider(chat);
  const params = prov ? effectiveParams(chat, prov) : DEFAULT_PARAMS;
  const setP = (k: keyof SamplingParams, v: any) => set({ params: { ...(chat.params ?? {}), [k]: v } });
  const charBooks = chatParticipants(chat).map((x) => x.lorebook).filter(Boolean);

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Настройки чата' }} />
      <Field label="Название" value={chat.title} onChangeText={(v) => set({ title: v })} />

      <H>Персона</H>
      <Dropdown value={chat.personaId} items={st.personas.map((p) => ({ value: p.id, label: p.name, sub: p.description, avatar: p.avatar ?? '' }))} onChange={(v) => set({ personaId: v })} />

      <H>Модель и API</H>
      <Dropdown label="Провайдер" value={prov?.id} items={st.providers.map((p) => ({ value: p.id, label: p.name, sub: presetOf(p.kind).label, icon: PROVIDER_ICON(p.kind) }))} onChange={(v) => set({ providerId: v, model: undefined })} placeholder="Нет провайдеров" />
      {prov && <>
        <Dropdown label="Модель" searchable value={chat.model || prov.model} items={Array.from(new Set([prov.model, ...prov.models].filter(Boolean))).map((m) => ({ value: m, label: m, sub: m === prov.model ? 'по умолчанию у провайдера' : undefined }))} onChange={(m) => set({ model: m === prov.model ? undefined : m })} placeholder="Сначала загрузите модели в настройках провайдера" />
        <T size={12} color={c.dim}>Смена провайдера или модели не затрагивает историю чата.</T>
      </>}

      <H>Пресет System Prompt</H>
      <Dropdown value={chat.presetId ?? st.settings.activePresetId ?? st.presets[0]?.id} items={st.presets.map((p) => ({ value: p.id, label: p.name, icon: 'document-text-outline' as const }))} onChange={(v) => set({ presetId: v })} />
      <Field label="Chat Instructions (только для этого чата)" multiline value={chat.chatInstructions} onChangeText={(v) => set({ chatInstructions: v })} />
      <Field label="Author's Note" multiline value={chat.authorsNote} onChangeText={(v) => set({ authorsNote: v })} />
      <NumField label="Глубина Author's Note (сообщений от конца)" value={chat.authorsNoteDepth} min={0} max={100} onChange={(v) => set({ authorsNoteDepth: v })} />

      <H>Лорбуки</H>
      {[...st.lorebooks, ...(charBooks as any[])].map((b) => {
        const isChar = charBooks.includes(b);
        const on = !chat.disabledLorebookIds.includes(b.id) && (b.global || isChar || chat.lorebookIds.includes(b.id));
        return <Toggle key={b.id} label={`${b.name}${b.global ? ' (глобальный)' : isChar ? ' (персонажа)' : ''}`} hint={`${b.entries.length} записей`} value={on} onChange={(v) => {
          let lorebookIds = chat.lorebookIds.filter((x) => x !== b.id), disabled = chat.disabledLorebookIds.filter((x) => x !== b.id);
          if (v && !b.global && !isChar) lorebookIds = [...lorebookIds, b.id];
          if (!v && (b.global || isChar)) disabled = [...disabled, b.id];
          set({ lorebookIds, disabledLorebookIds: disabled });
        }} />;
      })}

      <H>Память и контекст</H>
      <NumField label="Глубина контекста (сообщений, 0 = по токенам)" value={chat.contextDepth} min={0} max={1000} onChange={(v) => set({ contextDepth: v })} />
      <Field label="Долгосрочная память (ручные заметки)" multiline value={chat.memory} onChangeText={(v) => set({ memory: v })} />
      <Field label="Суммаризация истории" multiline value={chat.summary} onChangeText={(v) => set({ summary: v })} />
      <Btn kind="ghost" icon="sparkles-outline" title="Суммаризировать сейчас" loading={sum} onPress={async () => { setSum(true); const e = await summarize(chat.id); setSum(false); if (e) Alert.alert('Ошибка', e); }} />

      <H right={<Btn small kind="ghost" title="Сбросить" onPress={() => set({ params: undefined })} />}>Advanced Generation Settings</H>
      <T size={12} color={c.dim}>Переопределяют параметры провайдера только в этом чате. Неподдерживаемые провайдером параметры не отправляются.</T>
      <NumField label="Temperature" value={params.temperature} step={0.05} min={0} max={2} onChange={(v) => setP('temperature', v)} />
      <NumField label="Top P" value={params.topP} step={0.01} min={0} max={1} onChange={(v) => setP('topP', v)} />
      <NumField label="Top K (0 = выкл)" value={params.topK} step={1} min={0} max={500} onChange={(v) => setP('topK', v)} />
      <NumField label="Max Tokens" value={params.maxTokens} step={50} min={16} max={32000} onChange={(v) => setP('maxTokens', v)} />
      <NumField label="Repetition Penalty" value={params.repetitionPenalty} step={0.01} min={0.5} max={2} onChange={(v) => setP('repetitionPenalty', v)} />
      <NumField label="Frequency Penalty" value={params.frequencyPenalty} step={0.05} min={-2} max={2} onChange={(v) => setP('frequencyPenalty', v)} />
      <NumField label="Presence Penalty" value={params.presencePenalty} step={0.05} min={-2} max={2} onChange={(v) => setP('presencePenalty', v)} />
      <Field label="Stop sequences (через |)" value={params.stop.join('|')} onChangeText={(v) => setP('stop', v.split('|').filter(Boolean))} />

      <H>Экспорт</H>
      <Row style={{ flexWrap: 'wrap' }}>
        {(['txt', 'md', 'json'] as const).map((f) => <Btn key={f} small kind="ghost" title={f.toUpperCase()} onPress={() => shareFile(`${chat.title}.${f}`, chatToText(chat, f), f === 'json' ? 'application/json' : 'text/plain')} />)}
      </Row>
      <Card style={{ marginTop: 16 }}><T size={12} color={c.dim}>ID сессии диалога: {chat.sessionId}</T></Card>
      <Btn small kind="ghost" title="Новый ID сессии" onPress={() => set({ sessionId: sessionId() })} />
      <Btn kind="danger" icon="trash-outline" title="Удалить чат" style={{ marginTop: 24 }} onPress={() => confirm('Удалить чат?', chat.title, () => { st.del('chats', chat.id); router.dismissTo('/chats'); })} />
    </Screen>
  );
}
