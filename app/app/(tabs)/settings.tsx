import React from 'react';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';
import { Avatar, Card, Dropdown, FadeIn, H, Row, Screen, T, useTheme } from '../../src/ui/kit';
import { useStore } from '../../src/state/store';
import { presetOf } from '../../src/core/providers';
import { PROVIDER_ICON } from '../../src/ui/providerIcon';

const ITEMS: [string, string, string, keyof typeof Ionicons.glyphMap][] = [
  ['/providers', 'ИИ-провайдеры', 'OpenAI, OpenRouter, Claude, Gemini, DeepSeek, Mistral, Groq, Together, SiliconFlow, OpenCode Go, свои', 'key-outline'],
  ['/prompts', 'System Prompt', "Пресеты, Jailbreak, Author's Note, порядок блоков", 'document-text-outline'],
  ['/regex', 'Regex Scripts', 'Обработка сообщений регулярками', 'code-slash-outline'],
  ['/appearance', 'Внешний вид и чат', 'Тема, размер текста, пузыри, HTML, токенизация, память', 'color-palette-outline'],
  ['/stats', 'Статистика и история API', 'Запросы, токены, ошибки', 'stats-chart-outline'],
  ['/backup', 'Резервные копии', 'Экспорт / импорт всех данных', 'archive-outline'],
  ['/account', 'Аккаунт и синхронизация', 'Необязательно — всё работает локально', 'cloud-outline'],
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
                <T size={12} color={c.dim} style={{ letterSpacing: 1, textTransform: 'uppercase' }}>Ваша персона</T>
                <T size={22} bold numberOfLines={1}>{persona.name}</T>
                <T size={13} color={c.sub} numberOfLines={2}>{[persona.age && `${persona.age}`, persona.description || persona.personality].filter(Boolean).join(' · ') || 'Нажмите, чтобы описать себя для ролевой игры'}</T>
              </View>
              <View style={{ alignItems: 'center' }}><Ionicons name="swap-horizontal" size={20} color={c.sub} /><T size={10} color={c.dim}>{st.personas.length}</T></View>
            </Row>
          </Card>
        </FadeIn>
      )}

      <FadeIn index={1}>
        <H>ИИ-провайдер</H>
        <Dropdown
          value={activeProv}
          items={st.providers.map((p) => ({ value: p.id, label: p.name, sub: `${presetOf(p.kind).label} · ${p.model || 'модель не выбрана'}`, icon: PROVIDER_ICON(p.kind) }))}
          onChange={(v) => st.setSettings({ activeProviderId: v })}
          placeholder="Не подключено — нажмите «Управление»"
        />
        <Row style={{ marginTop: -4, marginBottom: 4 }}>
          <Pressable onPress={() => router.push('/providers')}><T size={13} color={c.sub}>Управление провайдерами →</T></Pressable>
          {activeProv ? <Pressable onPress={() => router.push(`/provider/${activeProv}`)}><T size={13} color={c.sub}>  ·  Параметры и лимиты →</T></Pressable> : null}
        </Row>
      </FadeIn>

      <H>Настройки</H>
      {ITEMS.map(([href, title, sub, icon], i) => (
        <FadeIn key={href} index={i + 2}>
          <Card onPress={() => router.push(href as any)}>
            <Row>
              <View style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: c.card2, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={icon} size={19} color={c.text} /></View>
              <View style={{ flex: 1 }}>
                <T bold>{title}{href === '/providers' ? ` (${st.providers.length})` : ''}</T>
                <T color={c.sub} size={12} numberOfLines={1}>{sub}</T>
              </View>
              <Ionicons name="chevron-forward" size={18} color={c.dim} />
            </Row>
          </Card>
        </FadeIn>
      ))}
      <T color={c.dim} size={12} style={{ textAlign: 'center', marginTop: 12 }}>AI RP Studio 1.2 · данные хранятся локально, ключи — в Secure Storage</T>
    </Screen>
  );
}
