import React from 'react';
import { View } from 'react-native';
import { router, Stack } from 'expo-router';
import { useStore } from '../src/state/store';
import { uid } from '../src/core/util';
import { Avatar, Card, IconBtn, Row, Screen, T, useTheme } from '../src/ui/kit';

export default function Personas() {
  const { c } = useTheme();
  const st = useStore();
  const active = st.settings.activePersonaId ?? st.personas[0]?.id;
  return (
    <Screen>
      <Stack.Screen options={{ title: 'Персоны', headerRight: () => <IconBtn icon="add" onPress={() => { const p = { id: uid(), name: 'Новая персона', description: '', appearance: '', personality: '', biography: '', age: '', speakingStyle: '', extra: '' }; st.upsert('personas', p); router.push(`/persona/${p.id}`); }} /> }} />
      {st.personas.map((p) => (
        <Card key={p.id} onPress={() => router.push(`/persona/${p.id}`)} onLongPress={() => st.setSettings({ activePersonaId: p.id, userName: p.name })} style={p.id === active ? { borderColor: c.text } : undefined}>
          <Row><Avatar uri={p.avatar} name={p.name} size={44} /><View style={{ flex: 1 }}><T bold>{p.name}{p.id === active ? ' · по умолчанию' : ''}</T><T size={12} color={c.sub} numberOfLines={2}>{p.description || p.personality}</T></View></Row>
        </Card>
      ))}
      <T size={12} color={c.dim}>Долгое нажатие — персона по умолчанию для новых чатов. В каждом чате можно выбрать свою.</T>
    </Screen>
  );
}
