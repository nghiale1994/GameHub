import { randomToken, sha256, toHex } from '../packages/engine/sha256.js';
import { createReferenceRandomIndex, createReferenceSeed } from '../packages/engine/reference-rng.js';
import { createRoomServiceWith } from '../src/hub/room-service.js';
export { RoomError } from '../src/hub/room-service.js';
export const createRoomService = createRoomServiceWith({ randomToken, sha256, toHex, createSeed: createReferenceSeed, createRandomIndex: createReferenceRandomIndex });
