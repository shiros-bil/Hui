import React from 'react';
import { View } from 'react-native';
import { router, Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useStore } from '../src/state/store';
import { newProvider, PRESETS, presetOf } from '../src/core/providers';
import type { ProviderKind } from '../src/core/types';
import { PROVIDER_ICON } from '../src/ui/providerIcon';
import { Card, Dropdown, FadeIn, H, Row, Screen, T, useTheme, type DropItem } from '../src/ui/kit';

export default function Providers() {
  const { c } = useTheme();
  const st = useStore();
  const active = st.settings.activeProviderId ?? st.providers[0]?.id;
  const items: DropItem<string>[] = st.providers.map((p) => ({ value: p.id, label: p.name, sub: `${presetOf(p.kind).label} · ${p.model || 'модель не выбрана'}`, icon: PROVIDER_ICON(p.kind) }));
  const add = (k: ProviderKind) => {
    const cfg = newProvider(k);
    st.upsert('providers', cfg);
    if (!st.settings.activeProviderId) st.setSettings({ activeProviderId: cfg.id });
    router.push(`/provider/${cfg.id}`);
  };
  return (
    <Screen>
      <Stack.Screen options={{ title: 'ИИ-провайдеры' }} />
      <FadeIn>
        <Dropdown label="Активный провайдер (по умолчанию для новых чатов)" value={active} items={items} onChange={(v) => st.setSettings({ activeProviderId: v })} placeholder="Нет подключений — добавьте ниже" />
        <Dropdown<ProviderKind> label="Добавить провайдера" items={PRESETS.map((p) => ({ value: p.kind, label: p.label, sub: p.baseUrl, icon: PROVIDER_ICON(p.kind) }))} onChange={add} placeholder="Выберите: OpenAI, Claude, Gemini, OpenCode Go…" searchable />
      </FadeIn>
      <H>Подключения ({st.providers.length})</H>
      {st.providers.map((p, i) => (
        <FadeIn key={p.id} index={i}>
          <Card onPress={() => router.push(`/provider/${p.id}`)}>
            <Row>
              <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: c.card2, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: p.id === active ? c.text : c.border }}>
                <Ionicons name={PROVIDER_ICON(p.kind)} size={20} color={c.text} />
              </View>
              <View style={{ flex: 1 }}>
                <T bold>{p.name}{p.id === active ? '  ·  активный' : ''}</T>
                <T size={12} color={c.sub} numberOfLines={1}>{p.model || 'модель не выбрана'}</T>
              </View>
              <Ionicons name="chevron-forward" size={18} color={c.dim} />
            </Row>
          </Card>
        </FadeIn>
      ))}
      <T size={12} color={c.dim}>Провайдер и модель для конкретного чата выбираются в настройках чата — история при смене сохраняется.</T>
    </Screen>
  );
}
