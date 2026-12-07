import React from 'react';
import { View } from 'react-native';
import { router, Stack } from 'expo-router';
import { useStore } from '../src/state/store';
import { uid } from '../src/core/util';
import { Avatar, Btn, Card, FadeIn, IconBtn, Pill, Row, Screen, T, animateLayout, useTheme } from '../src/ui/kit';

export default function Personas() {
  const { c } = useTheme();
  const st = useStore();
  const active = st.settings.activePersonaId ?? st.personas[0]?.id;
  const create = () => {
    const p = { id: uid(), name: 'Новая персона', description: '', appearance: '', personality: '', biography: '', age: '', speakingStyle: '', extra: '' };
    animateLayout();
    st.upsert('personas', p);
    router.push(`/persona/${p.id}`);
  };
  return (
    <Screen>
      <Stack.Screen options={{ title: 'Персоны', headerRight: () => <IconBtn icon="add" onPress={create} /> }} />
      <T size={13} color={c.sub} style={{ marginBottom: 12 }}>Нажмите на персону, чтобы играть ей по умолчанию. Карандаш — редактировать. В каждом чате персону можно сменить отдельно.</T>
      {st.personas.map((p, i) => {
        const on = p.id === active;
        return (
          <FadeIn key={p.id} index={i}>
            <Card onPress={() => { animateLayout(); st.setSettings({ activePersonaId: p.id, userName: p.name }); }} style={{ padding: 16, borderRadius: 20, ...(on ? { borderColor: c.text, borderWidth: 1 } : {}) }}>
              <Row style={{ gap: 14 }}>
                <Avatar uri={p.avatar} name={p.name} size={on ? 64 : 52} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Row style={{ gap: 8 }}><T bold size={on ? 18 : 16} numberOfLines={1}>{p.name}</T>{on ? <Pill label="активна" tone="accent" /> : null}</Row>
                  <T size={13} color={c.sub} numberOfLines={2}>{[p.age, p.description || p.personality].filter(Boolean).join(' · ') || 'Без описания'}</T>
                </View>
                <IconBtn icon="create-outline" onPress={() => router.push(`/persona/${p.id}`)} />
              </Row>
            </Card>
          </FadeIn>
        );
      })}
      <Btn kind="ghost" icon="person-add-outline" title="Создать персону" onPress={create} style={{ marginTop: 6 }} />
    </Screen>
  );
}
