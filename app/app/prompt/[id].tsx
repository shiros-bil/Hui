import React, { useState } from 'react';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useStore } from '../../src/state/store';
import { BLOCK_LABELS, buildPrompt, DEFAULT_ORDER } from '../../src/core/prompt';
import { blankCharacter } from '../../src/core/cards';
import type { PromptPreset } from '../../src/core/types';
import { uid, sessionId } from '../../src/core/util';
import { Btn, Card, Field, H, IconBtn, NumField, Row, Screen, T, useTheme } from '../../src/ui/kit';
import { confirm } from '../../src/ui/files';

const VARS = '{{char}} {{user}} {{persona}} {{scenario}} {{description}} {{personality}} {{world_info}} {{lorebook}} {{speaking_style}} {{time}} {{date}}';

export default function PromptEdit() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c } = useTheme();
  const st = useStore();
  const p = st.presets.find((x) => x.id === id);
  const [preview, setPreview] = useState(false);
  if (!p) return null;
  const set = (x: Partial<PromptPreset>) => st.upsert('presets', { ...p, ...x });
  const order = p.order?.length ? p.order : DEFAULT_ORDER;
  const move = (i: number, d: number) => { const o = [...order]; const j = i + d; if (j < 0 || j >= o.length) return; [o[i], o[j]] = [o[j], o[i]]; set({ order: o }); };

  const sample = () => {
    const ch = st.characters[0] ?? blankCharacter({ name: 'Алиса', description: 'Описание персонажа', personality: 'Любопытная', scenario: 'Сценарий', speakingStyle: 'Игриво' });
    const persona = st.personas.find((x) => x.id === st.settings.activePersonaId) ?? st.personas[0];
    const chat = { id: 'preview', title: '', characterIds: [ch.id], lorebookIds: [], disabledLorebookIds: [], sessionId: sessionId(), authorsNote: '', authorsNoteDepth: 4, chatInstructions: '', summary: '', memory: '', contextDepth: 0, createdAt: 0, updatedAt: 0,
      messages: [{ id: uid(), role: 'user' as const, name: persona?.name ?? 'User', swipes: [{ text: 'Привет!', createdAt: 0 }], swipeIndex: 0, pinned: false, excluded: false, createdAt: 0 }] };
    return buildPrompt({ chat, characters: [ch], speaker: ch, persona, userName: st.settings.userName, preset: p, lorebooks: st.lorebooks, regex: st.regex, maxContext: 32000, maxResponse: 500, charsPerToken: st.settings.charsPerToken });
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: p.name }} />
      <Field label="Название пресета" value={p.name} onChangeText={(v) => set({ name: v })} />
      <Card><T size={12} color={c.sub}>Переменные: {VARS}</T></Card>
      <Field label="Main System Prompt" multiline value={p.main} onChangeText={(v) => set({ main: v })} />
      <Field label="Jailbreak / Post-History Instructions" multiline value={p.jailbreak} onChangeText={(v) => set({ jailbreak: v })} />
      <Field label="Character Instructions" multiline value={p.characterInstructions} onChangeText={(v) => set({ characterInstructions: v })} />
      <Field label="Author's Note (по умолчанию)" multiline value={p.authorsNote} onChangeText={(v) => set({ authorsNote: v })} />
      <NumField label="Глубина Author's Note" value={p.authorsNoteDepth} min={0} max={100} onChange={(v) => set({ authorsNoteDepth: v })} />
      <Field label="Chat Instructions" multiline value={p.chatInstructions} onChangeText={(v) => set({ chatInstructions: v })} />
      <Field label="Formatting Instructions" multiline value={p.formatting} onChangeText={(v) => set({ formatting: v })} />

      <H right={<Btn small kind="ghost" title="Сброс" onPress={() => set({ order: [...DEFAULT_ORDER] })} />}>Порядок блоков</H>
      {order.map((b, i) => (
        <Row key={b} style={{ borderBottomWidth: 1, borderBottomColor: c.border, paddingVertical: 2 }}>
          <T style={{ flex: 1 }} size={14}>{i + 1}. {BLOCK_LABELS[b]}</T>
          <IconBtn icon="chevron-up" size={18} onPress={() => move(i, -1)} />
          <IconBtn icon="chevron-down" size={18} onPress={() => move(i, 1)} />
        </Row>
      ))}

      <H>Предпросмотр итогового промпта</H>
      <Btn kind="ghost" icon="eye-outline" title={preview ? 'Скрыть' : 'Показать (на примере первого персонажа)'} onPress={() => setPreview(!preview)} />
      {preview && sample().sections.map((s, i) => (
        <Card key={i}><T size={11} color={c.dim}>{s.block} · {s.role} · {s.tokens} ток.</T><T size={13} selectable>{s.content}</T></Card>
      ))}
      <Row style={{ marginTop: 16 }}>
        <Btn title="Сделать активным" disabled={st.settings.activePresetId === p.id} onPress={() => st.setSettings({ activePresetId: p.id })} />
        <Btn kind="ghost" title="Дублировать" onPress={() => { const d = { ...p, id: uid(), name: p.name + ' (копия)' }; st.upsert('presets', d); router.replace(`/prompt/${d.id}`); }} />
      </Row>
      {st.presets.length > 1 && <Btn kind="danger" title="Удалить пресет" style={{ marginTop: 12 }} onPress={() => confirm('Удалить пресет?', p.name, () => { st.del('presets', p.id); router.back(); })} />}
    </Screen>
  );
}
