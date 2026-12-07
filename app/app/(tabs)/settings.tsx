import React from 'react';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';
import { Card, H, Row, Screen, T, useTheme } from '../../src/ui/kit';
import { useStore } from '../../src/state/store';

const ITEMS: [string, string, string, keyof typeof Ionicons.glyphMap][] = [
  ['/providers', 'API-провайдеры', 'OpenAI, OpenRouter, Claude, Gemini, DeepSeek, Mistral, Groq, Together, SiliconFlow, OpenCode, свои', 'key-outline'],
  ['/opencode', 'OpenCode Go', 'Подписка, модели, лимиты 5ч / неделя', 'flash-outline'],
  ['/prompts', 'System Prompt', 'Пресеты, Jailbreak, Author\'s Note, порядок блоков', 'document-text-outline'],
  ['/personas', 'Персоны пользователя', 'Кем вы являетесь в ролевой игре', 'person-circle-outline'],
  ['/regex', 'Regex Scripts', 'Обработка сообщений регулярками', 'code-slash-outline'],
  ['/appearance', 'Внешний вид и чат', 'Тема, размер текста, пузыри, HTML, токенизация, память', 'color-palette-outline'],
  ['/stats', 'Статистика и история API', 'Запросы, токены, ошибки', 'stats-chart-outline'],
  ['/backup', 'Резервные копии', 'Экспорт / импорт всех данных', 'archive-outline'],
  ['/account', 'Аккаунт и синхронизация', 'Регистрация, вход, перенос данных', 'cloud-outline'],
];

export default function Settings() {
  const { c } = useTheme();
  const providers = useStore((s) => s.providers.length);
  return (
    <Screen>
      <H>Настройки</H>
      {ITEMS.map(([href, title, sub, icon]) => (
        <Card key={href} onPress={() => router.push(href as any)}>
          <Row>
            <Ionicons name={icon} size={22} color={c.text} />
            <View style={{ flex: 1 }}>
              <T bold>{title}{href === '/providers' ? ` (${providers})` : ''}</T>
              <T color={c.sub} size={12}>{sub}</T>
            </View>
            <Ionicons name="chevron-forward" size={18} color={c.dim} />
          </Row>
        </Card>
      ))}
      <T color={c.dim} size={12} style={{ textAlign: 'center', marginTop: 12 }}>AI RP Studio 1.0 · данные хранятся локально (SQLite), ключи — в Secure Storage</T>
    </Screen>
  );
}
