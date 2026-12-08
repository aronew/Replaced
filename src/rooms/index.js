import { PaintedRoom } from './paintedRoom.js';
import { testRoom } from './testRoom.js';

export const ROOMS = { test: testRoom };

export function createRoom(game, id) {
  const def = ROOMS[id];
  if (!def) throw new Error(`unknown room "${id}" (have: ${Object.keys(ROOMS).join(', ')})`);
  return new PaintedRoom(game, def);
}
