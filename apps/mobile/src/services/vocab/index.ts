import { STARTER_VOCAB } from './starterVocab';
import type { VocabSource } from './types';

export type { StarterPos, VocabItem, VocabSource } from './types';
export { STARTER_VOCAB } from './starterVocab';
export * from './difficulty';
export * from './pack';

/** คลังคำ offline ที่ฝังมากับแอป (fallback สุดท้ายของ syncVocabPack) */
export const starterVocabSource: VocabSource = {
  name: 'starter',
  load: async () => STARTER_VOCAB,
};
