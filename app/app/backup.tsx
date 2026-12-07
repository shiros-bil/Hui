import React from 'react';
import { Alert } from 'react-native';
import { Stack } from 'expo-router';
import { useStore } from '../src/state/store';
import { Btn, Card, Screen, T, useTheme } from '../src/ui/kit';
import { pickFile, shareFile } from '../src/ui/files';

export function exportAll() {
  const s = useStore.getState();
  return { format: 'airp-backup', version: 1, at: Date.now(), characters: s.characters, personas: s.personas, lorebooks: s.lorebooks, presets: s.presets, providers: s.providers, chats: s.chats, regex: s.regex, settings: s.settings };
}

export function importAll(j: any, merge: boolean) {
  if (j?.format !== 'airp-backup') throw new Error('Это не резервная копия AI RP Studio');
  const s = useStore.getState();
  const colls = ['characters', 'personas', 'lorebooks', 'presets', 'providers', 'chats', 'regex'] as const;
  if (merge) { for (const k of colls) for (const it of j[k] ?? []) s.upsert(k, it); }
  else s.replaceAll(Object.fromEntries(colls.map((k) => [k, j[k] ?? []])));
  if (j.settings) s.setSettings(j.settings);
}

export default function Backup() {
  const { c } = useTheme();
  return (
    <Screen>
      <Stack.Screen options={{ title: 'Резервные копии' }} />
      <Card><T size={13} color={c.sub}>Резервная копия включает персонажей, персон, лорбуки, пресеты, чаты, regex и настройки. API-ключи в копию НЕ входят — они хранятся только в защищённом хранилище устройства.</T></Card>
      <Btn icon="share-outline" title="Экспортировать всё" onPress={() => shareFile(`airp-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(exportAll()), 'application/json')} />
      <Btn kind="ghost" icon="download-outline" title="Импорт (объединить)" style={{ marginTop: 10 }} onPress={async () => { const f = await pickFile(['application/json', '*/*']); if (!f) return; try { importAll(JSON.parse(f.text()), true); Alert.alert('Готово', 'Данные объединены'); } catch (e: any) { Alert.alert('Ошибка', e.message); } }} />
      <Btn kind="danger" icon="refresh-outline" title="Импорт (заменить всё)" style={{ marginTop: 10 }} onPress={async () => { const f = await pickFile(['application/json', '*/*']); if (!f) return; Alert.alert('Заменить все данные?', 'Текущие данные будут удалены.', [{ text: 'Отмена' }, { text: 'Заменить', style: 'destructive', onPress: () => { try { importAll(JSON.parse(f.text()), false); Alert.alert('Готово'); } catch (e: any) { Alert.alert('Ошибка', e.message); } } }]); }} />
    </Screen>
  );
}
