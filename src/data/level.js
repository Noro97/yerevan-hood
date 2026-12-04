// Written by the studio (Level tab): the street's layout. Edit here or in the studio.
// layers: sky / far / mid scroll with parallax, street / fences / cables with the world, fore in front.
// buildings: `texture` indexes the building textures; y is the ground line of the building's foundation anchor.
// props: y-sorted with the fighters. floor: the walkable strip (fighters' feet).
export default {
  worldWidth: 5040,
  zones: [
    { chapter: 1, minX: 0, maxX: 1640, spawnX: 260 },
    { chapter: 2, minX: 1460, maxX: 3140, spawnX: 1760 },
    { chapter: 3, minX: 2960, maxX: 5040, spawnX: 3320 },
  ],
  floor: { top: 392, bottom: 536 },
  layers: {
    sky: { x: 0, y: 0, scaleX: 1, scaleY: 1, alpha: 1, visible: true },
    far: { x: 0, y: 0, scaleX: 1, scaleY: 1, alpha: 1, visible: true },
    mid: { x: 0, y: 0, scaleX: 1, scaleY: 1, alpha: 1, visible: true },
    street: { x: 0, y: 358, scaleX: 1, scaleY: 1, alpha: 1, visible: true },
    fences: { x: 0, y: 226, scaleX: 1.12, scaleY: 1.12, alpha: 1, visible: true },
    cables: { x: 0, y: 12, scaleX: 1, scaleY: 1, alpha: 1, visible: true },
    fore: { x: 0, y: 456, scaleX: 1, scaleY: 1, alpha: 0.28, visible: true },
  },
  buildings: [
    // Unified street foundation line (y=389) flush on the sidewalk; nighttime building_9 removed pending dedicated night set
    // Zone 1 — ԲԱԿԸ
    { texture: 0, x: 20, y: 389, scaleX: 1.48, scaleY: 1.48, visible: true },
    { texture: 5, x: 403, y: 389, scaleX: 2.08, scaleY: 2.08, visible: true },
    { texture: 3, x: 926, y: 389, scaleX: 1.26, scaleY: 1.26, visible: true },
    { texture: 7, x: 1237, y: 389, scaleX: 1.68, scaleY: 1.68, visible: true },
    // Zone 2 — ՇՈՒԿԱՆ
    { texture: 1, x: 1621, y: 389, scaleX: 1.44, scaleY: 1.44, visible: true },
    { texture: 2, x: 1979, y: 389, scaleX: 2.32, scaleY: 2.32, visible: true },
    { texture: 8, x: 2627, y: 389, scaleX: 1.44, scaleY: 1.44, visible: true },
    // Zone 3 — ՁՈՐԸ (open Kond gorge overlook east of tire shop framing Ararat & TV Tower)
    { texture: 4, x: 3117, y: 389, scaleX: 1.74, scaleY: 1.74, visible: true },
    { texture: 6, x: 3630, y: 389, scaleX: 2.0, scaleY: 2.0, visible: true },
  ],
  props: [
    { id: "tree_1", type: "tree", x: 369, y: 391, scale: 1.54 },
    { id: "tree_2", type: "tree", x: 1585, y: 391, scale: 1.56 },
    { id: "tree_3", type: "tree", x: 3081, y: 391, scale: 1.54 },
    { id: "tree_4", type: "tree", x: 4975, y: 391, scale: 1.5 },
    { id: "lamp_1", type: "lamp", x: 268, y: 396, scale: 1.52 },
    { id: "lamp_2", type: "lamp", x: 852, y: 396, scale: 1.52 },
    { id: "lamp_3", type: "lamp", x: 1168, y: 396, scale: 1.52 },
    { id: "lamp_4", type: "lamp", x: 1503, y: 396, scale: 1.52 },
    { id: "lamp_5", type: "lamp", x: 1907, y: 396, scale: 1.52 },
    { id: "lamp_6", type: "lamp", x: 2553, y: 396, scale: 1.52 },
    { id: "lamp_7", type: "lamp", x: 2945, y: 396, scale: 1.52 },
    { id: "lamp_8", type: "lamp", x: 3548, y: 396, scale: 1.52 },
    { id: "lamp_9", type: "lamp", x: 4030, y: 396, scale: 1.52 },
    { id: "lamp_10", type: "lamp", x: 4460, y: 396, scale: 1.52 },
    { id: "lamp_11", type: "lamp", x: 4840, y: 396, scale: 1.52 },
    { id: "lada_1", type: "lada", x: 2456, y: 408, scale: 2.2 },
    { id: "bin_1", type: "bin", x: 432, y: 390, scale: 0.88 },
    { id: "bin_2", type: "bin", x: 3032, y: 390, scale: 0.88 },
    { id: "bin_3", type: "bin", x: 4115, y: 390, scale: 0.88 },
  ],
  hydrants: [
    { id: "hydrant_1", x: 1345, y: 394 },
    { id: "hydrant_2", x: 2785, y: 394 },
    { id: "hydrant_3", x: 3760, y: 394 },
  ],
};
