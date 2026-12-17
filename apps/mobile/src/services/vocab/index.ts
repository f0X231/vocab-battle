import { STARTER_VOCAB } from './starterVocab';
import type { VocabSource } from './types';

export type { StarterPos, VocabItem, VocabSource } from './types';
export { STARTER_VOCAB } from './starterVocab';

/** คลังคำ offline ที่ฝังมากับแอป */
export const starterVocabSource: VocabSource = {
  name: 'starter',
  load: async () => STARTER_VOCAB,
};

// TODO(phase-3): apiVocabSource — GET /api/vocab/pack (เทียบ `version`) แล้วเขียนลง OP-SQLite
