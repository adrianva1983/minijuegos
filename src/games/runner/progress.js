// Progreso del modo Etapas, solo en el dispositivo. No pasa por saveBest: no va al ranking.
import { createProgress, isUnlocked, totalStars } from '../../core/progress.js';

export const PROGRESS_KEY = 'mj:runner:stages';
const progress = createProgress(PROGRESS_KEY);

export const loadProgress = progress.load;
export const recordStage = progress.record;
export { isUnlocked, totalStars };
