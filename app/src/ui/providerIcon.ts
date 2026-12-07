import type { Ionicons } from '@expo/vector-icons';
import type { ProviderKind } from '../core/types';

export const PROVIDER_ICON = (k: ProviderKind): keyof typeof Ionicons.glyphMap =>
  k === 'opencode-go' || k === 'opencode-zen' ? 'flash' : k === 'custom' ? 'server-outline' : k === 'anthropic' ? 'sparkles-outline' : k === 'gemini' ? 'diamond-outline' : 'cube-outline';

export const PROVIDER_BLURB: Record<ProviderKind, string> = {
  'openai': 'GPT-модели', 'openrouter': 'Сотни моделей по одному ключу', 'anthropic': 'Claude', 'gemini': 'Google Gemini',
  'deepseek': 'DeepSeek V/R', 'mistral': 'Mistral, Mixtral', 'groq': 'Очень быстрый инференс', 'together': 'Открытые модели',
  'siliconflow': 'Китайские модели', 'opencode-go': 'Подписка: лимиты и модели', 'opencode-zen': 'Оплата по токенам', 'custom': 'KoboldCpp, Ollama, vLLM…',
};
