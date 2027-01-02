// Inline Blob Web Worker that computes deterministic street-art graffiti placements
// for all 13 /deathcore logos across every brick wall bay (inside & outside faces)
// plus the corner bastion & gateway piers of BaseplateWall.tsx.

export interface GraffitiInstance {
  logoIndex: number
  x: number
  y: number
  z: number
  rotY: number
  rotZ: number
  width: number
  shade: number
}

export interface GraffitiLayoutResult {
  byLogo: GraffitiInstance[][]
  totalCount: number
}

const WORKER_SOURCE = /* js */ `
self.onmessage = function (e) {
  var logoCount = e.data.logoCount || 13;
  var seed = e.data.seed || 6661337;

  function makeRng(s) {
    var a = s >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  var rand = makeRng(seed);

  var MIN_X = -130;
  var MAX_X = 130;
  var MIN_Z = -44;
  var MAX_Z = 176;
  var GATE_HALF_W = 10;
  var WALL_HALF_T = 0.9;
  var Y_MIN = 0.95;
  var Y_MAX = 6.52;

  var wePillars = [MIN_Z];
  for (var z = MIN_Z + 27.5; z < MAX_Z - 14; z += 27.5) wePillars.push(z);
  wePillars.push(MAX_Z);

  var sPillars = [MIN_X];
  for (var x = MIN_X + 26; x < MAX_X - 14; x += 26) sPillars.push(x);
  sPillars.push(MAX_X);

  var nwPillars = [MIN_X];
  for (var xnw = MIN_X + 30; xnw < -GATE_HALF_W - 14; xnw += 30) nwPillars.push(xnw);
  nwPillars.push(-GATE_HALF_W - 0.95);

  var nePillars = [GATE_HALF_W + 0.95];
  for (var xne = GATE_HALF_W + 30; xne < MAX_X - 14; xne += 30) nePillars.push(xne);
  nePillars.push(MAX_X);

  var byLogo = [];
  for (var li = 0; li < logoCount; li++) byLogo.push([]);

  var bag = [];
  var bagCursor = 0;
  function nextLogo() {
    if (bagCursor >= bag.length) {
      bag = [];
      for (var i = 0; i < logoCount; i++) bag.push(i);
      for (var j = bag.length - 1; j > 0; j--) {
        var k = Math.floor(rand() * (j + 1));
        var tmp = bag[j];
        bag[j] = bag[k];
        bag[k] = tmp;
      }
      bagCursor = 0;
    }
    return bag[bagCursor++];
  }

  var totalCount = 0;

  function populateBay(axis, fixedCoord, faceSign, spanStart, spanEnd, padStart, padEnd, targetPerBay) {
    var s0 = spanStart + padStart;
    var s1 = spanEnd - padEnd;
    var bayLen = s1 - s0;
    if (bayLen < 5.5) return;

    var count = targetPerBay;
    var slotWidth = bayLen / count;

    for (var i = 0; i < count; i++) {
      var logoIdx = nextLogo();
      var roll = rand();
      var width;
      var yCenter;
      var rotZ;

      if (roll < 0.24) {
        width = 6.4 + rand() * 3.1;
        yCenter = 3.55 + (rand() - 0.5) * 1.15;
        rotZ = (rand() - 0.5) * 0.12;
      } else if (roll < 0.68) {
        width = 4.2 + rand() * 2.1;
        yCenter = 2.6 + rand() * 2.35;
        rotZ = (rand() - 0.5) * 0.22;
      } else {
        width = 2.7 + rand() * 1.45;
        yCenter = rand() < 0.5 ? (1.9 + rand() * 1.0) : (4.35 + rand() * 1.15);
        rotZ = (rand() - 0.5) * 0.28;
      }

      yCenter = Math.max(Y_MIN + 0.9, Math.min(Y_MAX - 0.9, yCenter));

      var halfFit = Math.min(width * 0.36, bayLen * 0.32);
      var slotCenter = s0 + (i + 0.5) * slotWidth;
      var jitter = (rand() - 0.5) * slotWidth * 0.72;
      var u = Math.max(s0 + halfFit, Math.min(s1 - halfFit, slotCenter + jitter));

      var layerOffset = 0.038 + ((i * 7 + logoIdx) % 6) * 0.0045;
      var x, z, rotY;
      if (axis === 'x') {
        x = u;
        z = fixedCoord + faceSign * (WALL_HALF_T + layerOffset);
        rotY = faceSign > 0 ? 0 : Math.PI;
      } else {
        z = u;
        x = fixedCoord + faceSign * (WALL_HALF_T + layerOffset);
        rotY = faceSign > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      }

      byLogo[logoIdx].push({
        logoIndex: logoIdx,
        x: x,
        y: yCenter,
        z: z,
        rotY: rotY,
        rotZ: rotZ,
        width: width,
        shade: 0.87 + rand() * 0.13
      });
      totalCount++;
    }
  }

  function populateWallLine(axis, fixedCoord, pillars, baysCountPerFace) {
    for (var i = 0; i < pillars.length - 1; i++) {
      var padA = i === 0 ? 1.85 : 1.55;
      var padB = i === pillars.length - 2 ? 1.85 : 1.55;
      populateBay(axis, fixedCoord, 1, pillars[i], pillars[i + 1], padA, padB, baysCountPerFace);
      populateBay(axis, fixedCoord, -1, pillars[i], pillars[i + 1], padA, padB, baysCountPerFace);
    }
  }

  populateWallLine('z', MIN_X, wePillars, 6);
  populateWallLine('z', MAX_X, wePillars, 6);
  populateWallLine('x', MAX_Z, sPillars, 5);
  populateWallLine('x', MIN_Z, nwPillars, 6);
  populateWallLine('x', MIN_Z, nePillars, 6);

  var bigPiers = [
    { x: -GATE_HALF_W - 0.95, z: MIN_Z, half: 1.45, h: 8.8 },
    { x: GATE_HALF_W + 0.95, z: MIN_Z, half: 1.45, h: 8.8 },
    { x: MIN_X, z: MIN_Z, half: 1.55, h: 8.2 },
    { x: MAX_X, z: MIN_Z, half: 1.55, h: 8.2 },
    { x: MIN_X, z: MAX_Z, half: 1.55, h: 8.2 },
    { x: MAX_X, z: MAX_Z, half: 1.55, h: 8.2 }
  ];
  for (var p = 0; p < bigPiers.length; p++) {
    var pier = bigPiers[p];
    var faces = [
      { dx: 0, dz: 1, rotY: 0 },
      { dx: 0, dz: -1, rotY: Math.PI },
      { dx: 1, dz: 0, rotY: Math.PI * 0.5 },
      { dx: -1, dz: 0, rotY: -Math.PI * 0.5 }
    ];
    for (var f = 0; f < faces.length; f++) {
      var face = faces[f];
      var lIdx = nextLogo();
      byLogo[lIdx].push({
        logoIndex: lIdx,
        x: pier.x + face.dx * (pier.half + 0.045),
        y: 3.1 + (rand() - 0.5) * 1.4,
        z: pier.z + face.dz * (pier.half + 0.045),
        rotY: face.rotY,
        rotZ: (rand() - 0.5) * 0.14,
        width: 2.35 + rand() * 0.45,
        shade: 0.9 + rand() * 0.1
      });
      totalCount++;
    }
  }

  self.postMessage({ byLogo: byLogo, totalCount: totalCount });
};
`

function buildFallbackLayout(logoCount: number): GraffitiLayoutResult {
  const byLogo: GraffitiInstance[][] = Array.from({ length: logoCount }, () => [])
  return { byLogo, totalCount: 0 }
}

export function computeGraffitiLayout(logoCount: number, seed = 6661337): Promise<GraffitiLayoutResult> {
  if (typeof window === 'undefined' || typeof Worker === 'undefined') {
    return Promise.resolve(buildFallbackLayout(logoCount))
  }

  return new Promise((resolve) => {
    let url = ''
    let worker: Worker | null = null
    const cleanup = () => {
      try {
        worker?.terminate()
      } catch {
        // Ignore terminate quirks
      }
      if (url) {
        try {
          URL.revokeObjectURL(url)
        } catch {
          // Ignore revoke quirks
        }
      }
    }

    try {
      const blob = new Blob([WORKER_SOURCE], { type: 'application/javascript' })
      url = URL.createObjectURL(blob)
      worker = new Worker(url)
      worker.onmessage = (ev: MessageEvent<GraffitiLayoutResult>) => {
        cleanup()
        resolve(ev.data)
      }
      worker.onerror = () => {
        cleanup()
        resolve(buildFallbackLayout(logoCount))
      }
      worker.postMessage({ logoCount, seed })
    } catch {
      cleanup()
      resolve(buildFallbackLayout(logoCount))
    }
  })
}
