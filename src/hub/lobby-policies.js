/** Game-specific room option metadata, independent of hub and game runtime.
 * No difficulty default: the host explicitly chooses 0 to 7.
 * This is a lobby setting only; gameplay setup is not implemented here.
 */
// Editions: the first available one is the default. An edition stays unavailable
// until its rules, cards and art are really in the engine; no room may pretend to play it.
const dotw = { editions: [
  { id: 'standard', label: 'Tiêu chuẩn', note: 'Bản cơ bản, 8 Thủ lĩnh.', available: true },
  { id: 'critter-moon', label: 'Tiêu chuẩn + Critter Moon', note: 'Thêm 8 Thủ lĩnh, 48 lá Thủ vệ và 4 Linh trùng.', available: true }
], settings: [
  { id: 'hardMachineCards', label: 'Số lá bài Máy khó', min: 0, max: 7 }
] };
export const lobbyPolicies = [
  { gameId: 'dotw', modeId: 'multiplayer', ...dotw },
  { gameId: 'dotw', modeId: 'solo', ...dotw },
  { gameId: 'waterline', modeId: 'multiplayer', settings: [{ id: 'stormStrength', label: 'Cường độ bão (1-3)', min: 1, max: 3 }] }
];
