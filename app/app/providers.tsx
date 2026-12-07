import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, Stack, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useStore } from '../src/state/store';
import { secrets } from '../src/core/db';
import { newProvider, PRESETS, presetOf } from '../src/core/providers';
import type { ProviderKind } from '../src/core/types';
import { Card, FadeIn, H, Pill, Row, Screen, T, useTheme } from '../src/ui/kit';
import { PROVIDER_BLURB, PROVIDER_ICON } from '../src/ui/providerIcon';

export default function Providers() {
  const { c } = useTheme();
  const st = useStore();
  const active = st.settings.activeProviderId ?? st.providers[0]?.id;
  const [keys, setKeys] = useState<Record<string, boolean>>({});
  const loadKeys = React.useCallback(() => {
    Promise.all(st.providers.map(async (p) => [p.id, !!(await secrets.get(`key:${p.id}`))] as const)).then((e) => setKeys(Object.fromEntries(e)));
  }, [st.providers]);
  useEffect(loadKeys, [loadKeys]);
  useFocusEffect(loadKeys);

  const add = (k: ProviderKind) => {
    const cfg = newProvider(k);
    st.upsert('providers', cfg);
    if (!st.settings.activeProviderId) st.setSettings({ activeProviderId: cfg.id });
    router.push(`/provider/${cfg.id}`);
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: 'ИИ-провайдеры' }} />
      {st.providers.length > 0 && <H>Мои подключения</H>}
      {st.providers.map((p, i) => {
        const on = p.id === active;
        const needsKey = p.kind !== 'custom' && !keys[p.id];
        return (
          <FadeIn key={p.id} index={i}>
            <Card onPress={() => router.push(`/provider/${p.id}`)} onLongPress={() => st.setSettings({ activeProviderId: p.id })} style={on ? { borderColor: c.text, borderWidth: 1 } : undefined}>
              <Row style={{ gap: 12 }}>
                <View style={{ width: 46, height: 46, borderRadius: 14, backgroundColor: on ? c.accent : c.card2, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name={PROVIDER_ICON(p.kind)} size={22} color={on ? c.onAccent : c.text} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <T bold numberOfLines={1}>{p.name}</T>
                  <T size={12} color={c.sub} numberOfLines={1}>{p.model || 'модель не выбрана'}</T>
                  <Row style={{ gap: 6, marginTop: 2 }}>
                    {on && <Pill label="по умолчанию" tone="accent" />}
                    {needsKey ? <Pill label="нет ключа" tone="danger" /> : <Pill label="ключ сохранён" tone="ok" />}
                    {p.stream && <Pill label="stream" />}
                  </Row>
                </View>
                <Ionicons name="chevron-forward" size={18} color={c.dim} />
              </Row>
            </Card>
          </FadeIn>
        );
      })}
      {st.providers.length > 0 && <T size={12} color={c.dim}>Долгое нажатие — сделать провайдером по умолчанию.</T>}

      <H>Подключить</H>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {PRESETS.map((p, i) => (
          <FadeIn key={p.kind} index={i} style={{ width: '48%' }}>
            <Pressable onPress={() => add(p.kind)} style={({ pressed }) => ({ backgroundColor: c.card, borderColor: c.border, borderWidth: 1, borderRadius: 18, padding: 14, minHeight: 108, transform: [{ scale: pressed ? 0.96 : 1 }] })}>
              <View style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: c.card2, alignItems: 'center', justifyContent: 'center', marginBottom: 10 }}>
                <Ionicons name={PROVIDER_ICON(p.kind)} size={18} color={c.text} />
              </View>
              <T bold size={14} numberOfLines={1}>{p.label}</T>
              <T size={11} color={c.sub} numberOfLines={2}>{PROVIDER_BLURB[p.kind]}</T>
            </Pressable>
          </FadeIn>
        ))}
      </View>
      <T size={12} color={c.dim} style={{ marginTop: 12 }}>Провайдер и модель для конкретного чата меняются в настройках чата — история сохраняется.</T>
    </Screen>
  );
}
