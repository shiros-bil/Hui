// Provider logos: monochrome SVGs from lobehub/lobe-icons (MIT, github.com/lobehub/lobe-icons) rendered to PNG.
import React from 'react';
import { Image, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { ProviderKind } from '../core/types';

const LOGOS: Partial<Record<ProviderKind, any>> = {
  'openai': require('../../assets/providers/openai.png'),
  'openrouter': require('../../assets/providers/openrouter.png'),
  'anthropic': require('../../assets/providers/anthropic.png'),
  'gemini': require('../../assets/providers/gemini.png'),
  'deepseek': require('../../assets/providers/deepseek.png'),
  'mistral': require('../../assets/providers/mistral.png'),
  'groq': require('../../assets/providers/groq.png'),
  'together': require('../../assets/providers/together.png'),
  'siliconflow': require('../../assets/providers/siliconflow.png'),
  'opencode-go': require('../../assets/providers/opencode.png'),
  'opencode-zen': require('../../assets/providers/opencode.png'),
};

export function ProviderLogo({ kind, size = 22, color }: { kind: ProviderKind; size?: number; color: string }) {
  const src = LOGOS[kind];
  if (!src) return <Ionicons name="server-outline" size={size} color={color} />;
  return <View style={{ width: size, height: size }}><Image source={src} style={{ width: size, height: size, tintColor: color }} resizeMode="contain" /></View>;
}
