/* The map as data: coastline, roads, places and gaps. Vancouver, the North Shore and the Island, squeezed to about
   1:12 and pulled about until every road is worth skating. x is east, z is south, metres. The Rear Lot sits at 0,0. */

import { SHORES } from "./swell.js";

/* ---- coast, clockwise from above ---- */
export const CITY = [[-430, -84], [-332, -84], [-332, -132], [-288, -132], [-288, -84], [226, -84], [226, 300], [-310, 300], [-310, 192], [-430, 192], [-430, 100], [-330, 100], [-330, 72], [-250, 72], [-250, 100], [-240, 100], [-240, 60], [-430, 60]];
export const STANLEY = [[-580, -96], [-552, -140], [-446, -140], [-430, -112], [-430, 60], [-470, 60], [-560, 44], [-584, -10]];
export const NORTH = [[-764, -262], [-764, -206], [-700, -200], [-640, -216], [-588, -240], [-530, -214], [-508, -200], [-84, -200], [-84, -176], [-56, -176], [-56, -200], [226, -200], [226, -470], [-764, -470]];
export const ISLAND = [[-1086, -262], [-1086, -176], [-1108, -120], [-1120, -20], [-1104, 90], [-1112, 210], [-1096, 300], [-1096, 420], [-1150, 446], [-1214, 440], [-1214, 352], [-1262, 352], [-1282, 240], [-1304, 150], [-1346, 128], [-1384, 108], [-1398, 78], [-1396, -82], [-1406, -108], [-1396, -136], [-1398, -200], [-1398, -304], [-1376, -380], [-1376, -520], [-1300, -640], [-1246, -694], [-1160, -690], [-1120, -620], [-1086, -540], [-1072, -470], [-1090, -400], [-1104, -330]];
export const ISLETS = [[[-930, -372], [-896, -384], [-870, -366], [-884, -340], [-922, -338]], [[-972, -112], [-948, -124], [-930, -108], [-944, -84], [-968, -88]], [[-900, -54], [-882, -62], [-862, -40], [-876, -16], [-898, -26]], [[-704, -146], [-668, -152], [-650, -132], [-676, -116], [-702, -124]]];
export const LANDS = [CITY, STANLEY, NORTH, ISLAND, ...ISLETS];

/* Holes where something is dug out. */
export const HOLES = { kits: [-428, 134, -352, 160], hastings: [138, -6, 194, 26], seylynn: [80, -354, 126, -262], lot: [-27.3, -60, 27.3, 34.6] };

/* ---- roads: [x, z] or [x, z, y]. w is the half width ---- */
export const ROADS = [
  { n: "Water Street", w: 6, p: [[-424, -44], [-118, -44], [-38, -44]] },
  { n: "Port Road", w: 6, p: [[-118, -70], [122, -70], [190, -70]] },
  { n: "Dunsmuir Street", w: 6, p: [[-418, -14], [-248, -14]] },
  { n: "Dunsmuir Viaduct", w: 4.5, up: 1, p: [[-248, -14, 0], [-206, -14, 7], [-104, -14, 7], [-60, -14, 0]] },
  { n: "Georgia Street", w: 6, p: [[-430, 20], [-248, 20]] },
  { n: "Georgia Viaduct", w: 4.5, up: 1, p: [[-248, 20, 0], [-206, 20, 7], [-104, 20, 7], [-60, 20, 0]] },
  { n: "Denman Street", w: 6, p: [[-412, -44], [-412, 44]] },
  { n: "Burrard Street", w: 6, p: [[-352, -60], [-352, 44]] },
  { n: "Granville Street", w: 6, p: [[-292, -60], [-292, -8]] },
  { n: "Granville Bridge", w: 5, up: 1, p: [[-292, -8, 0], [-292, 34, 8], [-292, 100, 8], [-292, 148, 2.06]] },
  { n: "Granville South", w: 6, p: [[-292, 148], [-292, 224]] },
  { n: "Cambie Street", w: 6, p: [[-244, -44], [-244, -20]] },
  { n: "Quebec Street", w: 6, p: [[-196, -60], [-196, 124]] },
  { n: "Main Street", w: 7, p: [[-118, -76], [-118, 224]] },
  { n: "Clark Drive", w: 6, p: [[-38, -70], [-38, 224]] },
  { n: "Commercial Drive", w: 6, p: [[38, -70], [38, 224]] },
  { n: "Nanaimo Street", w: 6, p: [[122, -70], [122, 224]] },
  { n: "Cassiar Street", w: 6, p: [[206, 36], [206, 224]] },
  { n: "Hastings Street", w: 6, p: [[-196, 42], [206, 42]] },
  { n: "Broadway", w: 6, p: [[-344, 124], [206, 124]] },
  { n: "Cambie South", w: 6, p: [[-206, 124], [-206, 224]] },
  { n: "16th Avenue", w: 6, p: [[-292, 174], [206, 174]] },
  { n: "King Edward", w: 6, p: [[-292, 224], [206, 224]] },
  { n: "Cornwall Avenue", w: 6, p: [[-338, 106], [-338, 184]] },
  { n: "Expo Line", w: 3.4, up: 1, p: [[-188, 96, 0], [-150, 96, 7.6], [140, 96, 7.6], [178, 96, 0]] },
  { n: "Causeway", w: 5.5, up: 1, p: [[-430, 20, 0], [-462, 14, 0], [-490, -14, 0], [-494, -56, 1.2], [-494, -100, 7.4], [-494, -140, 12], [-494, -200, 12], [-494, -248, 0]] },
  { n: "Second Narrows", w: 6, up: 1, p: [[206, 30, 0], [206, -62, 11], [206, -84, 12], [206, -196, 12], [206, -246, 0]] },
  { n: "Marine Drive", w: 6, p: [[-500, -250], [212, -250]] },
  { n: "Lonsdale Avenue", w: 7, p: [[-50, -214], [-50, -424]] },
  { n: "13th Street", w: 6, p: [[-150, -306], [70, -306]] },
  { n: "Queens Road", w: 6, p: [[-150, -358], [118, -358]] },
  { n: "Sea to Sky", w: 5.5, up: 1, p: [[-500, -250, 0], [-540, -254, 0.5], [-576, -272, 4], [-612, -262, 7], [-650, -242, 4], [-690, -234, 0]] },
  { n: "Malahat", w: 5.5, up: 1, p: [[-1166, 318, 0], [-1174, 280, 3], [-1190, 226, 12], [-1186, 168, 20], [-1196, 112, 18], [-1180, 56, 9], [-1172, 2, 2], [-1168, -50, 0]] },
  { n: "Island Highway", w: 5.5, up: 1, p: [[-1168, -50, 0], [-1166, -110, 0], [-1164, -170, 0]] },
  { n: "Nanaimo Bypass", w: 6, p: [[-1164, -170], [-1164, -270]] },
  { n: "Terminal Avenue", w: 6, p: [[-1092, -219], [-1164, -219]] },
  { n: "Oceanside Route", w: 5.5, up: 1, p: [[-1164, -270, 0], [-1166, -300, 0], [-1168, -345, 0], [-1168, -388, 0]] },
  { n: "Highway 4", w: 5.5, up: 1, p: [[-1160, -318, 0], [-1200, -326, 0.6], [-1240, -322, 1.2], [-1284, -330, 6], [-1322, -302, 7], [-1340, -258, 2], [-1348, -226, 0]] },
  { n: "Pacific Rim Highway", w: 5.5, up: 1, p: [[-1348, -226, 0], [-1343, -190, 0], [-1338, -150, 0.4], [-1346, -108, 2.4], [-1340, -70, 0.6], [-1336, -30, 0], [-1338, 34, 0]] },
  { n: "Dunsmuir Avenue", w: 6, p: [[-1160, -415], [-1262, -415]] },
  { n: "Mountain Road", w: 5, up: 1, p: [[-1262, -415, 0], [-1294, -424, 5], [-1326, -450, 14], [-1334, -490, 24], [-1316, -526, 34], [-1302, -546, 34]] },
  { n: "Inland Highway", w: 5.5, up: 1, p: [[-1166, -388, 0], [-1158, -440, 0], [-1140, -480, 0], [-1132, -512, 0]] },
  { n: "Highway 19", w: 5.5, up: 1, p: [[-1132, -540, 0], [-1138, -574, 2], [-1160, -608, 4], [-1190, -634, 1.5], [-1206, -650, 0]] },
  { n: "The Run", w: 9, up: 1, snow: 1, p: [[-1280, -562, 34], [-1252, -574, 26], [-1222, -566, 18], [-1192, -573, 10], [-1162, -574, 3.4], [-1139, -573, 2.02]] },
];

/* ---- places. box: where you are "in" it. go: where you start from there, [x, y, z, facing x, facing z] ---- */
export const SPOTS = [
  { id: "plaza", n: "THE SKATE PLAZA", s: "under the viaducts", box: [-190, -24, -125, 36], go: [-130, 1.35, -1, -1, 0] },
  { id: "gastown", n: "GASTOWN", s: "the steam clock is on time, roughly", box: [-286, -64, -125, -25], go: [-150, 0, -44, -1, 0] },
  { id: "chinatown", n: "CHINATOWN", s: "Pender Street", box: [-111, -64, -44, -22], go: [-106, 0, -44, 1, 0] },
  { id: "canada", n: "CANADA PLACE", s: "five sails", box: [-344, -134, -278, -64], go: [-310, 1.6, -124, 0, 1] },
  { id: "robson", n: "ROBSON SQUARE", s: "mind the stairs", box: [-346, -22, -250, 14], go: [-263.5, 3, -3, 0, 1] },
  { id: "science", n: "SCIENCE WORLD", s: "the golf ball", box: [-242, 58, -190, 118], go: [-198, 0, 73, -1, 0] },
  { id: "englishbay", n: "ENGLISH BAY", s: "driftwood season", box: [-470, 26, -400, 62], go: [-404, 0, 48, -1, 0] },
  { id: "lions", n: "LIONS GATE BRIDGE", s: "three lanes, no shoulder", box: [-506, -204, -482, -96], go: [-494, 8.6, -108, 0, -1] },
  { id: "stanley", n: "STANLEY PARK", s: "the seawall", box: [-586, -142, -432, 24], go: [-470, 0, -120, -1, 0] },
  { id: "granville", n: "GRANVILLE ISLAND", s: "under the bridge", box: [-332, 70, -250, 102], go: [-292, 0, 98, 0, -1] },
  { id: "kits", n: "KITS POOL", s: "drained for the season", box: [-430, 98, -344, 190], go: [-389, 0, 164, 0, -1] },
  { id: "main", n: "MAIN STREET", s: "it is all downhill from here", box: [-128, 134, -108, 232], go: [-118, 12, 226, 0, -1] },
  { id: "qe", n: "QUEEN ELIZABETH PARK", s: "top of the town", box: [-200, 230, -125, 268], go: [-150, 12, 238, -1, 0] },
  { id: "drive", n: "COMMERCIAL DRIVE", s: "the Expo Line runs over it", box: [24, 48, 52, 232], go: [38, 12, 226, 0, -1] },
  { id: "lot", n: "THE REAR LOT", s: "Club Copy pressing plant", box: [-27, -46, 27, 34], go: [0, 4.6, -43.4, 0, 1] },
  { id: "hastings", n: "HASTINGS PARK", s: "bowls and a wooden coaster", box: [128, -62, 198, 36], go: [152, 0, 31, 0, -1] },
  { id: "leeside", n: "LEESIDE", s: "the tunnel", box: [199, -64, 226, -14], go: [206, 0, -58, 0, 1] },
  { id: "second", n: "SECOND NARROWS", s: "watch the crosswind", box: [198, -202, 214, -72], go: [206, 12, -88, 0, -1] },
  { id: "quay", n: "LONSDALE QUAY", s: "North Vancouver", box: [-96, -244, -10, -174], go: [-70, 0, -206, 1, 0] },
  { id: "lonsdale", n: "LONSDALE", s: "do not touch the brakes", box: [-62, -444, -38, -262], go: [-50, 31, -412, 0, 1] },
  { id: "seylynn", n: "SEYLYNN", s: "snake run, since 1978", box: [78, -366, 128, -256], go: [103, 20, -357, 0, 1] },
  { id: "horseshoe", n: "HORSESHOE BAY", s: "all aboard for the Island", box: [-766, -266, -690, -200], go: [-694, 0, -234, -1, 0] },
  { id: "nanaimo", n: "NANAIMO", s: "bathtubs, bars and a bastion", box: [-1184, -272, -1084, -160], go: [-1094, 0, -219, -1, 0], isle: 1 },
  { id: "malahat", n: "THE MALAHAT", s: "road over the mountain", box: [-1206, 90, -1174, 236], go: [-1186, 20, 172, 0, 1], isle: 1 },
  { id: "victoria", n: "VICTORIA", s: "the Inner Harbour", box: [-1240, 316, -1096, 440], go: [-1168, 0, 330, 0, 1], isle: 1 },
  { id: "grove", n: "CATHEDRAL GROVE", s: "older than the city", box: [-1272, -350, -1196, -296], go: [-1204, 0.7, -326, -1, 0], isle: 1 },
  { id: "tofino", n: "TOFINO", s: "Long Beach. next stop, Japan", box: [-1720, -306, -1330, -134], go: [-1372, 0, -222, -1, 0], isle: 1 },
  { id: "ukee", n: "UCLUELET", s: "Florencia Bay, down the stairs", box: [-1720, -84, -1318, 112], go: [-1360, 1.3, 1.5, -1, 0], isle: 1 },
  { id: "cumberland", n: "CUMBERLAND", s: "coal town, once", box: [-1264, -440, -1150, -390], go: [-1170, 0, -415, -1, 0], isle: 1 },
  { id: "washington", n: "MOUNT WASHINGTON", s: "first chair", box: [-1320, -590, -1230, -536], go: [-1294, 34, -558, 0.934, -0.356], isle: 1 },
  { id: "river", n: "CAMPBELL RIVER", s: "off the pier", box: [-1170, -542, -1064, -506], go: [-1140, 0, -525, 1, 0], isle: 1 },
  { id: "scott", n: "CAPE SCOTT", s: "end of the road", box: [-1262, -696, -1190, -644], go: [-1211, 0, -650, 0.6, -0.8], isle: 1 },
];
export const spotAt = (p) => [...SPOTS, ...(p.z > 480 ? HIDDEN : [])].find((s) => p.x >= s.box[0] && p.x <= s.box[2] && p.z >= s.box[1] && p.z <= s.box[3] && (s.id !== "leeside" || p.y < 5) && (s.id !== "plaza" || p.y < 6) && (s.id !== "lions" || p.y > 4)) || null;

/* The boat. Both berths face the same way, so the deck is the same deck and only the water moves. */
export const FERRY = { a: [-802, -234], b: [-1048, -219], half: 32, wide: 10 };

/* Which piece of the map a road or a point belongs to. */
export const region = (x, z) => (x < -1060 ? "island" : z < -186 ? "north" : "city");

export const START = SPOTS[0];
/* Places that are not on the map: the far beaches (swell.js) and two that nobody will tell you about. Each is on ground of its own. */
export const YARDS = [
  { id: "runout", n: "THE RUNOUT GROOVE", s: "somebody poured this at night", box: [-1330, 3772, -1262, 3828], go: [-1322, 0, 3800, 1, 0], isle: 1, secret: true },
  { id: "locked", n: "THE LOCKED GROOVE", s: "it goes round and round and", box: [-1330, 3862, -1262, 3918], go: [-1322, 0, 3890, 1, 0], isle: 1, secret: true },
];
export const HIDDEN = [...SHORES, ...YARDS];
export const MAP = [-1740, -710, 240, 460]; // what the map shows
export const WORLD = [-1740, -710, 240, 3940]; // the west side is mostly water: it is where the waves come from

export const DRY = -1345; // west of this you can still be in a wetsuit
