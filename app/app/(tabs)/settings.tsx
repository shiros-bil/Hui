import React from 'react';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';
import { Avatar, Card, Dropdown, FadeIn, H, Row, Screen, T, useTheme } from '../../src/ui/kit';
import { useStore } from '../../src/state/store';
import { presetOf } from '../../src/core/providers';
import { ProviderLogo } from '../../src/ui/ProviderLogo';

const ITEMS: [string, string, string, keyof typeof Ionicons.glyphMap][] = [
  ['/providers', 'Провайдеры', 'OpenAI, OpenRouter, Claude, Gemini, DeepSeek, Mistral, Groq, Together, SiliconFlow, OpenCode Go, свои', 'key-outline'],
  ['/prompts', 'System Prompt', "Пресеты, Jailbreak, Author's Note, порядок блоков", 'document-text-outline'],
  ['/regex', 'Regex Scripts', 'Обработка сообщений регулярками', 'code-slash-outline'],
  ['/appearance', 'Внешний вид', 'Тема, размер текста, пузыри, HTML, токенизация, память', 'color-palette-outline'],
  ['/stats', 'Статистика', 'Запросы, токены, ошибки', 'stats-chart-outline'],
  ['/backup', 'Бэкап', 'Экспорт / импорт всех данных', 'archive-outline'],
  ['/account', 'Аккаунт', 'Необязательно — всё работает локально', 'cloud-outline'],
];

export default function Settings() {
  const { c } = useTheme();
  const st = useStore();
  const persona = st.personas.find((p) => p.id === st.settings.activePersonaId) ?? st.personas[0];
  const activeProv = st.settings.activeProviderId ?? st.providers[0]?.id;
  return (
    <Screen>
      {persona && (
        <FadeIn>
          <Card onPress={() => router.push('/personas')} style={{ padding: 18, borderRadius: 22 }}>
            <Row style={{ gap: 16 }}>
              <Avatar uri={persona.avatar} name={persona.name} size={76} />
              <View style={{ flex: 1 }}>
                                <T size={22} bold numberOfLines={1}>{persona.name}</T>
                <T size={13} color={c.sub} numberOfLines={2}>{[persona.age && `${persona.age}`, persona.description || persona.personality].filter(Boolean).join(' · ') || 'Персона'}</T>
              </View>
              <View style={{ alignItems: 'center' }}><Ionicons name="swap-horizontal" size={20} color={c.sub} /><T size={10} color={c.dim}>{st.personas.length}</T></View>
            </Row>
          </Card>
        </FadeIn>
      )}

      <FadeIn index={1}>
        <H>Модель</H>
        {st.providers.length ? (
          <Dropdown
          value={activeProv}
          items={st.providers.map((p) => ({ value: p.id, label: p.name, sub: `${presetOf(p.kind).label} · ${p.model || 'модель не выбрана'}`, left: <ProviderLogo kind={p.kind} size={20} color={c.text} /> }))}
          onChange={(v) => st.setSettings({ activeProviderId: v })}
          placeholder="Не подключено"
        />
        ) : (
          <Card onPress={() => router.push('/providers')}>
            <Row><Ionicons name="add-circle-outline" size={22} color={c.text} /><T bold style={{ flex: 1 }}>Подключить модель</T><Ionicons name="chevron-forward" size={18} color={c.dim} /></Row>
          </Card>
        )}
      </FadeIn>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14 }}>
        {ITEMS.map(([href, title, , icon], i) => (
          <FadeIn key={href} index={i + 2} style={{ width: '48%' } as any}>
            <Card onPress={() => router.push(href as any)} style={{ padding: 16, borderRadius: 20, minHeight: 96, justifyContent: 'space-between' }}>
              <Ionicons name={icon} size={24} color={c.text} />
              <T bold size={14} numberOfLines={2} style={{ marginTop: 10 }}>{title}{href === '/providers' ? ` · ${st.providers.length}` : ''}</T>
            </Card>
          </FadeIn>
        ))}
      </View>
      <T color={c.dim} size={11} style={{ textAlign: 'center', marginTop: 12 }}>AI RP Studio 1.11.0</T>
    </Screen>
  );
}
