import React from 'react';
import { Pressable, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useStore } from '../../src/state/store';
import type { Persona } from '../../src/core/types';
import { Avatar, Btn, Field, Row, Screen, T, useTheme } from '../../src/ui/kit';
import { confirm, pickImageDataUri } from '../../src/ui/files';

export default function PersonaEdit() {
  const { id, creating } = useLocalSearchParams<{ id: string; creating?: string }>();
  const st = useStore();
  const { c } = useTheme();
  const p = st.personas.find((x) => x.id === id);
  if (!p) return null;
  const set = (x: Partial<Persona>) => st.upsert('personas', { ...p, ...x });
  const F = (k: keyof Persona, label: string, multiline = true) => <Field label={label} multiline={multiline} value={String(p[k] ?? '')} onChangeText={(v) => set({ [k]: v } as any)} />;
  return (
    <Screen>
      <Stack.Screen options={{ title: p.name }} />
      <Row style={{ marginBottom: 12 }}>
        <Pressable onPress={async () => { const u = await pickImageDataUri(); if (u) set({ avatar: u }); }}><Avatar uri={p.avatar} name={p.name} size={72} /></Pressable>
        <View style={{ flex: 1 }}><T size={12} color={c.dim}>Нажмите на аватар, чтобы выбрать фото или GIF</T><Field placeholder="или URL картинки / GIF" value={p.avatar?.startsWith('data:') ? '' : p.avatar ?? ''} onChangeText={(v) => set({ avatar: v || undefined })} autoCapitalize="none" /></View>
      </Row>
      {F('name', 'Имя ({{user}})', false)}
      {F('age', 'Возраст', false)}
      {F('description', 'Описание ({{persona}})')}
      {F('appearance', 'Внешность')}
      {F('personality', 'Характер')}
      {creating !== '1' && F('biography', 'Биография')}
      {F('speakingStyle', 'Манера общения')}
      {creating !== '1' && F('extra', 'Дополнительная информация')}
      <Btn title="Сделать персоной по умолчанию" onPress={() => st.setSettings({ activePersonaId: p.id, userName: p.name })} />
      {st.personas.length > 1 && <Btn kind="danger" title="Удалить" style={{ marginTop: 12 }} onPress={() => confirm('Удалить персону?', p.name, () => { st.del('personas', p.id); router.back(); })} />}
    </Screen>
  );
}
