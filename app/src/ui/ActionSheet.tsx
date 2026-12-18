import React from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { T, useTheme } from './kit';

export interface SheetAction { icon?: keyof typeof Ionicons.glyphMap; label: string; sub?: string; selected?: boolean; onPress: () => void; danger?: boolean; color?: string }

/** Bottom sheet with a list of actions (used for the "⋯" menus). */
export function ActionSheet({ visible, title, actions, onClose }: { visible: boolean; title?: string; actions: SheetAction[]; onClose: () => void }) {
  const { c } = useTheme();
  const ins = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: '#000a', justifyContent: 'flex-end' }} onPress={onClose}>
        <Pressable style={{ backgroundColor: c.card, borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingTop: 8, paddingBottom: 10 + ins.bottom, borderColor: c.border, borderWidth: 1, maxHeight: '80%' }}>
          <View style={{ alignSelf: 'center', width: 38, height: 4, borderRadius: 2, backgroundColor: c.border, marginBottom: 8 }} />
          {title ? <T bold numberOfLines={1} style={{ paddingHorizontal: 20, paddingVertical: 8 }}>{title}</T> : null}
          <ScrollView>
            {actions.map((a, i) => (
              <Pressable key={i} accessibilityRole="button" accessibilityState={a.selected !== undefined ? { selected: a.selected } : undefined} onPress={() => { onClose(); setTimeout(a.onPress, 60); }} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 12, marginHorizontal: 8, backgroundColor: a.selected ? c.accent + '18' : pressed ? c.card2 : 'transparent' })}>
                {a.icon ? <Ionicons name={a.icon} size={20} color={a.color ?? (a.danger ? c.danger : c.text)} /> : null}
                <View style={{ flex: 1 }}>
                  <T bold={!!a.selected} color={a.selected ? c.accent : a.color ?? (a.danger ? c.danger : c.text)}>{a.label}</T>
                  {a.sub ? <T size={11} color={c.dim} style={{ marginTop: 2 }}>{a.sub}</T> : null}
                </View>
                {a.selected ? <T size={17} bold color={c.accent}>✓</T> : null}
              </Pressable>
            ))}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
