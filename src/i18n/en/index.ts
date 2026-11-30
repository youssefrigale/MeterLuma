import { common } from './common';
import { panel } from './panel';
import { provider } from './provider';
import { connections } from './connections';
import { settings } from './settings';

// English is the source catalog. Every other language implements this exact shape, so a missing or extra
// message is a type error.
export const en = { common, panel, provider, connections, settings };
export type Messages = typeof en;
