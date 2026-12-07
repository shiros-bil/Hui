import React from 'react';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, ScrollView, View } from 'react-native';
import { Avatar, Card, Dropdown, FadeIn, H, Row, Screen, T, useTheme } from '../../src/ui/kit';
import { useStore } from '../../src/state/store';
import { presetOf } from '../../src/core/providers';
import { uid } from '../../src/core/util';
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
  const newPersona = () => {
    const p = { id: uid(), name: 'Новая персона', description: '', appearance: '', personality: '', biography: '', age: '', speakingStyle: '', extra: '' };
    st.upsert('personas', p);
    router.push(`/persona/${p.id}`);
  };
  return (
    <Screen>
      {persona && (
        <FadeIn>
          <Card onPress={() => router.push(`/persona/${persona.id}`)} style={{ padding: 18, borderRadius: 22 }}>
            <Row style={{ gap: 16 }}>
              <Avatar uri={persona.avatar} name={persona.name} size={76} />
              <View style={{ flex: 1 }}>
                <T size={12} color={c.dim} style={{ letterSpacing: 1, textTransform: 'uppercase' }}>Ваша персона</T>
                <T size={22} bold numberOfLines={1}>{persona.name}</T>
                <T size={13} color={c.sub} numberOfLines={2}>{[persona.age && `${persona.age}`, persona.description || persona.personality].filter(Boolean).join(' · ') || 'Нажмите, чтобы описать себя для ролевой игры'}</T>
              </View>
              <Ionicons name="create-outline" size={20} color={c.sub} />
            </Row>
          </Card>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingVertical: 4, paddingHorizontal: 2 }}>
            {st.personas.map((p) => {
              const on = p.id === persona.id;
              return (
                <Pressable key={p.id} onPress={() => st.setSettings({ activePersonaId: p.id, userName: p.name })} onLongPress={() => router.push(`/persona/${p.id}`)} style={{ alignItems: 'center', width: 62 }}>
                  <View style={{ borderWidth: 2, borderColor: on ? c.text : 'transparent', borderRadius: 22, padding: 2 }}><Avatar uri={p.avatar} name={p.name} size={50} /></View>
                  <T size={11} numberOfLines={1} color={on ? c.text : c.sub}>{p.name}</T>
                </Pressable>
              );
            })}
            <Pressable onPress={newPersona} style={{ alignItems: 'center', width: 62 }}>
              <View style={{ width: 54, height: 54, borderRadius: 22, borderWidth: 1, borderStyle: 'dashed', borderColor: c.dim, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="add" size={24} color={c.sub} /></View>
              <T size={11} color={c.sub}>Новая</T>
            </Pressable>
          </ScrollView>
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
      <T color={c.dim} size={12} style={{ textAlign: 'center', marginTop: 12 }}>AI RP Studio 1.1 · данные хранятся локально, ключи — в Secure Storage</T>
    </Screen>
  );
}
