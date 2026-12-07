// "Начать чат": choose who you play as. Skipped when there is only one persona.
import React, { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore, getState } from '../state/store';
import { createChat } from '../state/engine';
import { Avatar, T, useTheme } from './kit';

let show: ((req: { ids: string[]; title?: string; replace?: boolean }) => void) | null = null;

/** Create a chat with these characters after asking for the persona, then open it. */
export function startChat(ids: string[], opts: { title?: string; replace?: boolean } = {}) {
  const go = (personaId?: string) => {
    const ch = createChat(ids, opts.title, personaId);
    if (opts.replace) router.replace(`/chat/${ch.id}`); else router.push(`/chat/${ch.id}`);
  };
  if (getState().personas.length <= 1 || !show) { go(); return; }
  show({ ids, ...opts });
}

export function PersonaPickerHost() {
  const { c } = useTheme();
  const ins = useSafeAreaInsets();
  const personas = useStore((s) => s.personas);
  const active = useStore((s) => s.settings.activePersonaId);
  const [req, setReq] = useState<{ ids: string[]; title?: string; replace?: boolean } | null>(null);
  useEffect(() => { show = setReq; return () => { show = null; }; }, []);
  const pick = (id: string) => {
    const r = req!; setReq(null);
    const ch = createChat(r.ids, r.title, id);
    setTimeout(() => (r.replace ? router.replace(`/chat/${ch.id}`) : router.push(`/chat/${ch.id}`)), 60);
  };
  return (
    <Modal visible={!!req} transparent animationType="fade" onRequestClose={() => setReq(null)}>
      <Pressable style={{ flex: 1, backgroundColor: '#000a', justifyContent: 'flex-end' }} onPress={() => setReq(null)}>
        <Pressable style={{ backgroundColor: c.card, borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingTop: 8, paddingBottom: 12 + ins.bottom, borderColor: c.border, borderWidth: 1, maxHeight: '75%' }}>
          <View style={{ alignSelf: 'center', width: 38, height: 4, borderRadius: 2, backgroundColor: c.border, marginBottom: 8 }} />
          <T bold style={{ paddingHorizontal: 20, paddingVertical: 8 }}>Играть за…</T>
          <ScrollView>
            {personas.map((p) => (
              <Pressable key={p.id} onPress={() => pick(p.id)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingVertical: 10, backgroundColor: pressed ? c.card2 : 'transparent' })}>
                <Avatar uri={p.avatar} name={p.name} size={42} />
                <View style={{ flex: 1 }}>
                  <T bold numberOfLines={1}>{p.name}</T>
                  {p.description ? <T size={12} color={c.sub} numberOfLines={1}>{p.description}</T> : null}
                </View>
                {p.id === (active ?? personas[0]?.id) && <Ionicons name="checkmark-circle" size={20} color={c.sub} />}
              </Pressable>
            ))}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
