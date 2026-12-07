import React from 'react';
import { Stack } from 'expo-router';
import { useStore } from '../src/state/store';
import { deviceLang } from '../src/core/translate';
import { Field, H, NumField, Screen, Segmented, T, Toggle, useTheme } from '../src/ui/kit';

export default function Appearance() {
  const { c } = useTheme();
  const st = useStore();
  const s = st.settings;
  const set = st.setSettings;
  return (
    <Screen>
      <Stack.Screen options={{ title: 'Внешний вид и чат' }} />
      <H>Тема</H>
      <Segmented value={s.theme} onChange={(v) => set({ theme: v })} options={[{ value: 'dark', label: 'AMOLED тёмная' }, { value: 'light', label: 'Светлая' }]} />
      <NumField label="Размер текста" value={s.fontScale} step={0.05} min={0.8} max={1.6} onChange={(v) => set({ fontScale: v })} />
      <T size={15 * s.fontScale}>Пример текста сообщения</T>
      <H>Чат</H>
      <Segmented value={s.bubbleStyle} onChange={(v) => set({ bubbleStyle: v })} options={[{ value: 'bubbles', label: 'Пузыри' }, { value: 'flat', label: 'Плоский' }]} />
      <Toggle label="Показывать аватары" value={s.showAvatars} onChange={(v) => set({ showAvatars: v })} />
      <Toggle label="Разрешить HTML/CSS в сообщениях" hint="Всегда санитизируется: скрипты, обработчики событий, iframe и внешние запросы запрещены" value={s.allowHtml} onChange={(v) => set({ allowHtml: v })} />
      <Toggle label="Показывать мысли модели" hint="Размышления моделей с reasoning (DeepSeek R1, Claude, Gemini и др.) — свёрнутым блоком над ответом. Модели они обратно не отправляются." value={s.showThinking} onChange={(v) => set({ showThinking: v })} />
      <Toggle label="Спрашивать перед удалением" hint="Подтверждение при удалении персонажей и чатов" value={s.confirmDelete} onChange={(v) => set({ confirmDelete: v })} />
      <H>Перевод</H>
      <Toggle label="Автоперевод через Google" hint={`Описание и приветствия импортированных персонажей и каталог Chub переводятся на язык телефона (${deviceLang().toUpperCase()}).`} value={s.autoTranslate} onChange={(v) => set({ autoTranslate: v })} />
      <Field label="Имя пользователя по умолчанию" value={s.userName} onChangeText={(v) => set({ userName: v })} />
      <H>Токенизация и память</H>
      <NumField label="Символов на токен (оценка)" value={s.charsPerToken} step={0.1} min={1} max={8} onChange={(v) => set({ charsPerToken: v })} hint="≈4 для английского, ≈2.5–3.5 для русского. Точные значения берутся из ответа API, если он их сообщает." />
      <Toggle label="Кэширование промпта" hint="Начало запроса остаётся байт-в-байт одинаковым от хода к ходу: сработавший лор и память идут после истории, история обрезается шагами по 10 сообщений, для Claude ставятся метки cache_control. Кэш провайдера срабатывает → дешевле и быстрее." value={s.promptCache} onChange={(v) => set({ promptCache: v })} />
      <NumField label="Автосуммаризация каждые N сообщений (0 = выкл)" value={s.summarizeEvery} min={0} max={500} step={10} onChange={(v) => set({ summarizeEvery: v })} />
      <Toggle label="Автоматически сокращать старые сообщения" hint="Старые сообщения отбрасываются, чтобы уложиться в контекст (закреплённые остаются)" value={s.autoTrim} onChange={(v) => set({ autoTrim: v })} />
    </Screen>
  );
}
