// Character actions shared by the list, the viewer and the editor.
import { Alert } from 'react-native';
import type { Character } from '../core/types';
import { BLANK_PNG_B64, characterToCardV2, characterToCardV3, characterToPng } from '../core/cards';
import { base64ToBytes } from '../core/bytes';
import { uid } from '../core/util';
import { shareFile } from '../ui/files';
import { getState } from './store';

export function exportCharacter(ch: Character, fmt: 'png' | 'v2' | 'v3') {
  const name = ch.name || 'character';
  if (fmt === 'png') {
    const base = ch.avatar?.startsWith('data:image/png;base64,') ? base64ToBytes(ch.avatar.split(',')[1]) : base64ToBytes(BLANK_PNG_B64);
    return shareFile(`${name}.png`, characterToPng(ch, base), 'image/png');
  }
  return shareFile(`${name}.${fmt}.json`, JSON.stringify(fmt === 'v2' ? characterToCardV2(ch) : characterToCardV3(ch), null, 2), 'application/json');
}

export function duplicateCharacter(ch: Character): Character {
  const now = Date.now();
  const copy: Character = { ...JSON.parse(JSON.stringify(ch)), id: uid(), name: `${ch.name} (копия)`, favorite: false, createdAt: now, updatedAt: now };
  getState().upsert('characters', copy);
  return copy;
}

/**
 * Delete confirmation that can be switched off ("Удалить и не спрашивать"); re-enable it in Внешний вид.
 * Calls `go` right away when confirmations are off.
 */
export function confirmDelete(title: string, name: string, go: () => void) {
  if (!getState().settings.confirmDelete) { go(); return; }
  Alert.alert(title, name, [
    { text: 'Отмена', style: 'cancel' },
    { text: 'Не спрашивать', onPress: () => { getState().setSettings({ confirmDelete: false }); go(); } },
    { text: 'Удалить', style: 'destructive', onPress: go },
  ]);
}
