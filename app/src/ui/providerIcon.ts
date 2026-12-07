import type { Ionicons } from '@expo/vector-icons';
import type { ProviderKind } from '../core/types';

export const PROVIDER_ICON = (k: ProviderKind): keyof typeof Ionicons.glyphMap =>
  k === 'opencode-go' || k === 'opencode-zen' ? 'flash' : k === 'custom' ? 'server-outline' : k === 'anthropic' ? 'sparkles-outline' : k === 'gemini' ? 'diamond-outline' : 'cube-outline';
