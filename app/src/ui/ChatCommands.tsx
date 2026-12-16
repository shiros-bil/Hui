import React, { useEffect, useRef, useState } from 'react';
import { AppState, Pressable, ScrollView, View } from 'react-native';
import { commandSuggestions, deferContextAction, type ChatCommand, type ContextCommand } from '../core/chatCommands';
import { Row, T, useTheme } from './kit';

export function ChatCommandMenu({ input, blocked, onSelect }: { input: string; blocked: boolean; onSelect: (name: ChatCommand) => void }) {
  const { c } = useTheme();
  const commands = commandSuggestions(input);
  if (!commands.length) return null;
  return <ScrollView keyboardShouldPersistTaps="always" style={{ maxHeight: 260, backgroundColor: c.card, borderRadius: 16, marginBottom: 8 }}>
    {commands.map(cmd => <Pressable key={cmd.name} accessibilityRole="button" disabled={blocked && cmd.name !== 'help' && cmd.name !== 'stop'} onPress={() => onSelect(cmd.name)} style={{ padding: 12, opacity: blocked && cmd.name !== 'help' && cmd.name !== 'stop' ? 0.4 : 1 }}>
      <T bold>/{cmd.name}</T>
      <T size={12} color={c.dim}>{cmd.description}</T>
    </Pressable>)}
  </ScrollView>;
}

/** Mounting starts a fresh five-second undo window; unmounting cancels it. */
export function ContextCommandNotice({ command, onCancel, onCommit }: { command: ContextCommand; onCancel: () => void; onCommit: () => void }) {
  const { c } = useTheme();
  const [seconds, setSeconds] = useState(5);
  const callbacks = useRef({ onCancel, onCommit });
  callbacks.current = { onCancel, onCommit };
  const cancel = useRef<() => void>(() => {});
  useEffect(() => {
    const deadline = Date.now() + 5000;
    const stop = deferContextAction(() => callbacks.current.onCommit());
    cancel.current = stop;
    const interval = setInterval(() => setSeconds(Math.max(0, Math.ceil((deadline - Date.now()) / 1000))), 100);
    const subscription = AppState.addEventListener('change', state => {
      if (state !== 'active') { stop(); callbacks.current.onCancel(); }
    });
    return () => { stop(); clearInterval(interval); subscription.remove(); };
  }, []);
  return <View accessibilityLiveRegion="polite" style={{ backgroundColor: c.card, borderColor: c.border, borderWidth: 1, borderRadius: 14, padding: 12, marginBottom: 8 }}>
    <Row>
      <View style={{ flex: 1 }}>
        <T size={13}>{command === 'clear' ? 'Очистка' : 'Сжатие'} контекста через {seconds} с</T>
        <T size={11} color={c.dim}>Сообщения останутся в чате.</T>
      </View>
      <Pressable accessibilityRole="button" hitSlop={8} onPress={() => { cancel.current(); callbacks.current.onCancel(); }} style={{ padding: 8 }}>
        <T bold color={c.text}>Отменить</T>
      </Pressable>
    </Row>
  </View>;
}
