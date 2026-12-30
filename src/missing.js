import { localise, words } from './words.js';
import { mountFrame } from './frame.mjs';
localise();
mountFrame(words);
globalThis.loadoutShow?.();
