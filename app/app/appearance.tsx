import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Stack } from 'expo-router';
import { useStore } from '../src/state/store';
import { deviceLang } from '../src/core/translate';
import { DARK, Group, H, LIGHT, NumField, Screen, T, Toggle, useTheme } from '../src/ui/kit';

/** Live mini-chat that follows every setting on this screen. */
function Preview() {
  const { c, s } = useTheme();
  const fs = 15 * s.fontScale;
  const txt = { color: c.text, fontSize: fs, lineHeight: fs * 1.5 };
  const av = (l: string) => <View style={{ width: 24, height: 24, borderRadius: 8, backgroundColor: c.card2, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: c.sub, fontSize: 11, fontWeight: '600' }}>{l}</Text></View>;
  return (
    <View style={{ backgroundColor: c.bg, borderRadius: 22, borderWidth: 1, borderColor: c.border, padding: 14, marginBottom: 6 }}>
      <View style={{ marginBottom: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 }}>
          {s.showAvatars && av('A')}
          <Text style={{ color: c.sub, fontSize: fs * 0.8, fontWeight: '600' }}>Алиса</Text>
        </View>
        <View style={s.bubbleStyle === 'bubbles' ? { backgroundColor: c.card, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 12 } : undefined}>
          {s.showThinking && (
            <View style={{ borderWidth: 1, borderColor: c.border, backgroundColor: c.card2, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 5, marginBottom: 8 }}>
              <Text style={{ color: c.dim, fontSize: fs * 0.85, fontWeight: '600' }}>◆ Мысли модели</Text>
            </View>
          )}
          <Text style={txt}>
            <Text style={{ color: c.sub, fontStyle: 'italic' }}>Она улыбается и откладывает книгу.</Text>
            {' «Ты сегодня рано. '}
            <Text style={{ color: '#5AA9FF' }}>Что-то случилось?</Text>
            {'»'}
          </Text>
        </View>
        {(s.showMsgTime || s.showMsgTokens) && <Text style={{ color: c.dim, fontSize: fs * 0.72, marginTop: 6 }}>{[s.showMsgTime ? '23:40' : '', s.showMsgTokens ? '412 ток.' : ''].filter(Boolean).join(' · ')}</Text>}
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <View style={{ maxWidth: '86%', backgroundColor: c.card2, borderRadius: 20, borderBottomRightRadius: 6, paddingHorizontal: 14, paddingVertical: 9 }}>
          <Text style={txt}>Просто соскучился 🙂</Text>
        </View>
        {(s.showMsgTime || s.showMsgTokens) && <Text style={{ color: c.dim, fontSize: fs * 0.72, marginTop: 4 }}>{[s.showMsgTime ? '23:41' : '', s.showMsgTokens ? '6 ток.' : ''].filter(Boolean).join(' · ')}</Text>}
      </View>
    </View>
  );
}

function Choice<V extends string>({ value, options, onChange }: { value: V; options: { value: V; label: string; icon?: keyof typeof Ionicons.glyphMap; swatch?: typeof DARK }[]; onChange: (v: V) => void }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 10, marginBottom: 10 }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} style={({ pressed }) => ({ flex: 1, borderRadius: 18, borderWidth: on ? 2 : 1, borderColor: on ? c.accent : c.border, backgroundColor: c.card, padding: 12, gap: 10, opacity: pressed ? 0.8 : 1 })}>
            {o.swatch ? (
              <View style={{ height: 54, borderRadius: 12, backgroundColor: o.swatch.bg, borderWidth: 1, borderColor: o.swatch.border, padding: 8, gap: 5, justifyContent: 'center' }}>
                <View style={{ width: '70%', height: 10, borderRadius: 5, backgroundColor: o.swatch.card2 }} />
                <View style={{ width: '45%', height: 10, borderRadius: 5, backgroundColor: o.swatch.text, alignSelf: 'flex-end', opacity: 0.85 }} />
              </View>
            ) : o.icon ? <Ionicons name={o.icon} size={22} color={on ? c.text : c.sub} /> : null}
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <T bold size={14} color={on ? c.text : c.sub}>{o.label}</T>
              <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={18} color={on ? c.text : c.dim} />
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function Appearance() {
  const st = useStore();
  const s = st.settings;
  const set = st.setSettings;
  return (
    <Screen>
      <Stack.Screen options={{ title: 'Внешний вид' }} />
      <H>Предпросмотр</H>
      <Preview />

      <H>Тема</H>
      <Choice value={s.theme} onChange={(v) => set({ theme: v })} options={[{ value: 'dark', label: 'Тёмная', swatch: DARK }, { value: 'light', label: 'Светлая', swatch: LIGHT }]} />

      <H>Сообщения</H>
      <Choice value={s.bubbleStyle} onChange={(v) => set({ bubbleStyle: v })} options={[{ value: 'bubbles', label: 'Пузыри', icon: 'chatbubbles-outline' }, { value: 'flat', label: 'Плоский', icon: 'reorder-three-outline' }]} />
      <Group>
        <NumField label="Размер текста" value={Math.round(s.fontScale * 100) / 100} step={0.05} min={0.8} max={1.6} onChange={(v) => set({ fontScale: v })} />
        <Toggle label="Аватары" value={s.showAvatars} onChange={(v) => set({ showAvatars: v })} />
        <Toggle label="Без тире" hint="Убирать из ответов ИИ тире (— и –): заменяются запятыми. Дефисы в словах (кто-то) остаются" value={s.noDashes} onChange={(v) => set({ noDashes: v })} />
        <Toggle label="Время сообщений" hint="Время отправки под каждым сообщением" value={s.showMsgTime} onChange={(v) => set({ showMsgTime: v })} />
        <Toggle label="Токены сообщений" hint="Сколько токенов в каждом сообщении" value={s.showMsgTokens} onChange={(v) => set({ showMsgTokens: v })} />
        <Toggle label="Мысли модели" hint="Размышления reasoning-моделей свёрнутым блоком над ответом" value={s.showThinking} onChange={(v) => set({ showThinking: v })} />
        <Toggle label="HTML/CSS в сообщениях" hint="Оформление от авторов карточек: цвета, блоки, таблицы, картинки" value={s.allowHtml} onChange={(v) => set({ allowHtml: v })} />
        {s.allowHtml && <Toggle label="Интерактивные элементы (JS)" hint="Меню, вкладки, кнопки, панели статуса из карточек. Работают в изолированной песочнице: без доступа к приложению, ключам и интернету" value={s.allowScripts} onChange={(v) => set({ allowScripts: v })} />}
        {s.allowHtml && s.allowScripts && <Toggle label="Спрашивать перед запросом к ИИ" hint="Кнопки в карточках могут отправлять модели скрытые инструкции (они тратят контекст). Предупреждать об этом" value={s.askHtmlAi} onChange={(v) => set({ askHtmlAi: v })} />}
      </Group>

      <H>Картинки</H>
      <Group>
        <Toggle label="Улучшать качество" hint="Мелкие аватары и обложки увеличиваются и повышается резкость — на лету, результат кэшируется" value={s.upscaleImages} onChange={(v) => set({ upscaleImages: v })} />
        <Toggle label="Размывать 18+ в поиске" hint="В каталоге Chub при включённом NSFW обложки 18+ размыты, пока не нажмёте" value={s.blurNsfw} onChange={(v) => set({ blurNsfw: v })} />
      </Group>

      <H>Поведение</H>
      <Group>
        <Toggle label="Автоперевод через Google" hint={`Карточки и каталог Chub переводятся на язык телефона (${deviceLang().toUpperCase()})`} value={s.autoTranslate} onChange={(v) => set({ autoTranslate: v })} />
        <Toggle label="Спрашивать перед удалением" value={s.confirmDelete} onChange={(v) => set({ confirmDelete: v })} />
      </Group>

      <H>Память</H>
      <Group>
        <Toggle label="Сокращать старые сообщения" hint="Старые сообщения отбрасываются, чтобы уложиться в контекст (закреплённые остаются)" value={s.autoTrim} onChange={(v) => set({ autoTrim: v })} />
        <NumField label="Автосуммаризация каждые N сообщений (0 = выкл)" value={s.summarizeEvery} min={0} max={500} step={10} onChange={(v) => set({ summarizeEvery: v })} />
      </Group>
    </Screen>
  );
}
