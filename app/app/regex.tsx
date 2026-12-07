import React, { useState } from 'react';
import { View } from 'react-native';
import { Stack } from 'expo-router';
import { useStore } from '../src/state/store';
import { applyRegex } from '../src/core/prompt';
import type { RegexScript } from '../src/core/types';
import { uid } from '../src/core/util';
import { Btn, Card, Field, IconBtn, Row, Screen, T, Toggle, animateLayout, useTheme } from '../src/ui/kit';
import { confirm } from '../src/ui/files';

export default function Regex() {
  const { c } = useTheme();
  const st = useStore();
  const [open, setOpen] = useState<string | null>(null);
  const [test, setTest] = useState('');
  const set = (r: RegexScript, p: Partial<RegexScript>) => st.upsert('regex', { ...r, ...p });
  return (
    <Screen>
      <Stack.Screen options={{ title: 'Regex Scripts', headerRight: () => <IconBtn icon="add" onPress={() => { const r: RegexScript = { id: uid(), name: 'Новый скрипт', pattern: '', flags: 'g', replace: '', enabled: true, applyTo: { user: false, ai: true, display: true, prompt: false } }; st.upsert('regex', r); setOpen(r.id); }} /> }} />
      <T size={12} color={c.sub}>Скрипты применяются по порядку. «Отображение» меняет только вид сообщения, «Промпт» — текст, отправляемый модели, без флагов отображения/промпта — меняет сохраняемый текст. В замене доступны $1, $2…</T>
      <Field label="Тестовая строка" value={test} onChangeText={setTest} multiline />
      {test ? <Card><T size={12} color={c.dim}>Результат (AI, отображение):</T><T selectable>{applyRegex(test, st.regex, 'display', false)}</T></Card> : null}
      {st.regex.map((r) => (
        <Card key={r.id} onPress={() => { animateLayout(); setOpen(open === r.id ? null : r.id); }} style={!r.enabled ? { opacity: 0.5 } : undefined}>
          <T bold>{r.name}</T><T size={12} color={c.sub}>/{r.pattern}/{r.flags} → {r.replace}</T>
          {open === r.id && <View style={{ marginTop: 10 }} onStartShouldSetResponder={() => true}>
            <Field label="Название" value={r.name} onChangeText={(v) => set(r, { name: v })} />
            <Field label="Паттерн" value={r.pattern} onChangeText={(v) => set(r, { pattern: v })} autoCapitalize="none" hint={(() => { try { new RegExp(r.pattern, r.flags); return undefined; } catch (e: any) { return '⚠ ' + e.message; } })()} />
            <Field label="Флаги" value={r.flags} onChangeText={(v) => set(r, { flags: v.replace(/[^gimsuy]/g, '') })} autoCapitalize="none" />
            <Field label="Замена" multiline value={r.replace} onChangeText={(v) => set(r, { replace: v })} />
            <Toggle label="Включён" value={r.enabled} onChange={(v) => set(r, { enabled: v })} />
            <Toggle label="Сообщения пользователя" value={r.applyTo.user} onChange={(v) => set(r, { applyTo: { ...r.applyTo, user: v } })} />
            <Toggle label="Сообщения ИИ" value={r.applyTo.ai} onChange={(v) => set(r, { applyTo: { ...r.applyTo, ai: v } })} />
            <Toggle label="Только отображение" value={r.applyTo.display} onChange={(v) => set(r, { applyTo: { ...r.applyTo, display: v } })} />
            <Toggle label="Только промпт" value={r.applyTo.prompt} onChange={(v) => set(r, { applyTo: { ...r.applyTo, prompt: v } })} />
            <Btn small kind="danger" title="Удалить" onPress={() => confirm('Удалить скрипт?', r.name, () => st.del('regex', r.id))} />
          </View>}
        </Card>
      ))}
    </Screen>
  );
}
