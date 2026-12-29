// Aircraft numbers. Speeds are metres per second, angles are degrees.
// They are friendly numbers rather than exact ones: each plane keeps its own
// character (slow, heavy, fast) but all of them can be flown by a 6 year old.
(function (root) {
  const FS = root.FS = root.FS || {};
  FS.PLANES = {
    cessna: {
      id: 'cessna', name: 'Cessna', sayName: 'Cessna', tag: 'Small and gentle', engine: 'prop',
      vStall: 22, vRotate: 28, vApproach: 33, vCruise: 50, vMax: 60,
      accel: 3.0, brake: 4, maxBank: 32, turn: 1.1, rollResp: 2.4, maxGamma: 9, pitchResp: 1.8,
      gearHeight: 1.35, eye: [-0.28, 0.62, -0.55], chase: [15, 4.2], gateScale: 1, retract: false, climb: 5
    },
    jumbo: {
      id: 'jumbo', name: '737', sayName: 'seven thirty seven', tag: 'Big and heavy', engine: 'fan',
      vStall: 54, vRotate: 66, vApproach: 70, vCruise: 108, vMax: 130,
      accel: 4.2, brake: 5.5, maxBank: 30, turn: 1.25, rollResp: 1.25, maxGamma: 9, pitchResp: 1.1,
      gearHeight: 3.6, eye: [-0.55, 1.35, -16.6], chase: [58, 15], gateScale: 1.7, retract: true, climb: 6
    },
    fighter: {
      id: 'fighter', name: 'Fighter jet', sayName: 'fighter jet', tag: 'Super fast', engine: 'jet',
      vStall: 52, vRotate: 68, vApproach: 72, vCruise: 145, vMax: 215,
      accel: 9, brake: 7, maxBank: 58, turn: 1.6, rollResp: 3.4, maxGamma: 20, pitchResp: 2.6,
      gearHeight: 2.1, eye: [0, 1.25, -4.3], chase: [27, 7], gateScale: 1.5, retract: true, climb: 9
    }
  };
  FS.PLANE_ORDER = ['cessna', 'jumbo', 'fighter'];

  // assist: how much the invisible co-pilot steers. ff: how much of the landing
  // slope is flown for you. guard: pull up near hills. gust: bumpy air.
  FS.LEVELS = {
    cadet: { id: 'cadet', name: 'Cadet', assist: 0.6, ff: 1, guard: true, flare: [1.1, 0.24], gust: 0, gate: 62, copilot: true, wiggle: 0 },
    pilot: { id: 'pilot', name: 'Pilot', assist: 0.25, ff: 1, guard: true, flare: [1.8, 0.3], gust: 0.25, gate: 46, copilot: false, wiggle: 25 },
    ace: { id: 'ace', name: 'Ace', assist: 0, ff: 0.5, guard: false, flare: null, gust: 0.7, gate: 34, copilot: false, wiggle: 45 }
  };
  FS.LEVEL_ORDER = ['cadet', 'pilot', 'ace'];
})(typeof window !== 'undefined' ? window : globalThis);
