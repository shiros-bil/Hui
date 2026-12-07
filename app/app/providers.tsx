import React from 'react';
import { View } from 'react-native';
import { router, Stack } from 'expo-router';
import { useStore } from '../src/state/store';
import { newProvider, PRESETS } from '../src/core/providers';
import { Card, Chip, H, Row, Screen, T, useTheme } from '../src/ui/kit';
import { Ionicons } from '@expo/vector-icons';

export default function Providers() {
  const { c } = useTheme();
  const st = useStore();
  const active = st.settings.activeProviderId ?? st.providers[0]?.id;
  return (
    <Screen>
      <Stack.Screen options={{ title: 'API-провайдеры' }} />
      <H>Ваши подключения</H>
      {st.providers.length === 0 && <T color={c.sub}>Нет подключений. Выберите провайдера ниже.</T>}
      {st.providers.map((p) => (
        <Card key={p.id} onPress={() => router.push(`/provider/${p.id}`)} onLongPress={() => st.setSettings({ activeProviderId: p.id })}>
          <Row>
            <Ionicons name={active === p.id ? 'radio-button-on' : 'radio-button-off'} size={20} color={c.text} />
            <View style={{ flex: 1 }}>
              <T bold>{p.name}</T>
              <T size={12} color={c.sub} numberOfLines={1}>{p.model || 'модель не выбрана'} · {p.baseUrl}</T>
            </View>
          </Row>
        </Card>
      ))}
      <T size={12} color={c.dim}>Долгое нажатие — сделать активным по умолчанию. Для отдельных чатов провайдер и модель выбираются в настройках чата.</T>
      <H>Добавить</H>
      <Row style={{ flexWrap: 'wrap', gap: 0 }}>
        {PRESETS.map((p) => <Chip key={p.kind} label={p.label} onPress={() => { const cfg = newProvider(p.kind); st.upsert('providers', cfg); if (!st.settings.activeProviderId) st.setSettings({ activeProviderId: cfg.id }); router.push(`/provider/${cfg.id}`); }} />)}
      </Row>
    </Screen>
  );
}
