import React from 'react';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../src/ui/kit';

const TABS: [string, string, keyof typeof Ionicons.glyphMap][] = [
  ['index', 'Главная', 'home-outline'], ['characters', 'Персонажи', 'people-outline'], ['chats', 'Чаты', 'chatbubbles-outline'],
  ['lorebooks', 'Лорбуки', 'book-outline'], ['chub', 'Chub', 'compass-outline'], ['settings', 'Настройки', 'settings-outline'],
];

export default function TabsLayout() {
  const { c } = useTheme();
  return (
    <Tabs screenOptions={{ headerStyle: { backgroundColor: c.bg }, headerTintColor: c.text, headerShadowVisible: false, tabBarStyle: { backgroundColor: c.bg, borderTopColor: c.border }, tabBarActiveTintColor: c.text, tabBarInactiveTintColor: c.dim, tabBarLabelStyle: { fontSize: 10 }, sceneStyle: { backgroundColor: c.bg }, animation: 'shift' }}>
      {TABS.map(([name, title, icon]) => (
        <Tabs.Screen key={name} name={name} options={{ title, tabBarIcon: ({ color, size }) => <Ionicons name={icon} color={color as string} size={size - 2} /> }} />
      ))}
    </Tabs>
  );
}
