import React from 'react';
import { router, Stack } from 'expo-router';
import { useStore } from '../src/state/store';
import { defaultPreset } from '../src/core/prompt';
import { Card, IconBtn, Row, Screen, T, useTheme } from '../src/ui/kit';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';

export default function Prompts() {
  const { c } = useTheme();
  const st = useStore();
  const active = st.settings.activePresetId ?? st.presets[0]?.id;
  return (
    <Screen>
      <Stack.Screen options={{ title: 'System Prompt', headerRight: () => <IconBtn icon="add" onPress={() => { const p = { ...defaultPreset(), name: 'Новый пресет' }; st.upsert('presets', p); router.push(`/prompt/${p.id}`); }} /> }} />
      {st.presets.map((p) => (
        <Card key={p.id} onPress={() => router.push(`/prompt/${p.id}`)} onLongPress={() => st.setSettings({ activePresetId: p.id })}>
          <Row>
            <Pressable accessibilityRole="radio" accessibilityLabel={`Применить ${p.name}`} accessibilityState={{ checked: p.id === active }} hitSlop={10} onPress={(event) => { event.stopPropagation(); st.setSettings({ activePresetId: p.id }); }} style={{ padding: 6 }}><Ionicons name={p.id === active ? 'radio-button-on' : 'radio-button-off'} size={20} color={c.text} /></Pressable>
            <View style={{ flex: 1 }}><T bold>{p.name}</T><T size={12} color={c.sub} numberOfLines={2}>{p.main}</T></View>
          </Row>
        </Card>
      ))}
    </Screen>
  );
}
