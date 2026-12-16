import React from 'react';
import { Tabs } from 'expo-router';
import { useTheme } from '../../src/ui/kit';
import { TabBar } from '../../src/ui/TabBar';

const TABS: [string, string][] = [
  ['index', 'Главная'], ['characters', 'Персонажи'], ['chats', 'Чаты'], ['lorebooks', 'Лорбуки'], ['chub', 'Каталог'], ['settings', 'Настройки'],
];

export default function TabsLayout() {
  const { c } = useTheme();
  return (
    <Tabs tabBar={(p) => <TabBar {...p} />} screenOptions={{ headerStyle: { backgroundColor: c.bg }, headerTintColor: c.text, headerShadowVisible: false, sceneStyle: { backgroundColor: c.bg } }}>
      {TABS.map(([name, title]) => <Tabs.Screen key={name} name={name} options={{ title, headerShown: name !== 'index' }} />)}
    </Tabs>
  );
}
