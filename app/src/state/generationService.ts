import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

export const generationService = Platform.OS === 'android'
  ? requireOptionalNativeModule<{ start(): void; stop(): void }>('GenerationService')
  : null;
