import React, { useState } from 'react';
import { router, Stack } from 'expo-router';
import { useStore } from '../../src/state/store';
import { createChat } from '../../src/state/engine';
import { Avatar, Btn, Card, Field, Row, Screen, T, useTheme } from '../../src/ui/kit';
import { Ionicons } from '@expo/vector-icons';

export default function NewGroup() {
  const { c } = useTheme();
  const chars = useStore((s) => s.characters);
  const [sel, setSel] = useState<string[]>([]);
  const [title, setTitle] = useState('');
  return (
    <Screen>
      <Stack.Screen options={{ title: 'Групповой чат' }} />
      <T color={c.sub} size={13}>Выберите 2+ персонажей. Следующего говорящего определяет упоминание имени в вашем сообщении, иначе — по очереди; можно выбрать вручную кнопкой 👥 в чате.</T>
      <Field label="Название" value={title} onChangeText={setTitle} placeholder="Например: Таверна" />
      {chars.map((ch) => {
        const on = sel.includes(ch.id);
        return (
          <Card key={ch.id} onPress={() => setSel(on ? sel.filter((x) => x !== ch.id) : [...sel, ch.id])} style={on ? { borderColor: c.text } : undefined}>
            <Row><Avatar uri={ch.avatar} name={ch.name} size={40} /><T style={{ flex: 1 }}>{ch.name}</T><Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={c.text} /></Row>
          </Card>
        );
      })}
      <Btn title={`Создать (${sel.length})`} disabled={sel.length < 2} onPress={() => { const ch = createChat(sel, title || undefined); router.replace(`/chat/${ch.id}`); }} />
    </Screen>
  );
}
