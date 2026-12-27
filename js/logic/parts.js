// Every part's [speed, accel, grip] points sum to zero, so no build is strictly better.
export const BODIES = [
  { id: 'chocolate', name: 'פורמולה שוקולד', pts: [2, -1, -1] },
  { id: 'cupcake', name: 'הוט־רוד קאפקייק', pts: [-1, 2, -1] },
  { id: 'wafer', name: 'ראלי וופל', pts: [0, 0, 0] },
  { id: 'gum', name: 'ספורט מסטיק', pts: [-1, -1, 2] },
  { id: 'jelly', name: 'באגי ג׳לי', pts: [-1, 1, 0] },
  { id: 'licorice', name: 'לה־מאן ליקריץ', pts: [1, 0, -1] },
];

export const WHEELS = [
  { id: 'donut', name: 'דונאט', pts: [1, -1, 0] },
  { id: 'lollipop', name: 'סוכריה על מקל', pts: [0, 1, -1] },
  { id: 'mint', name: 'מנטה', pts: [0, -1, 1] },
  { id: 'cookie', name: 'עוגייה', pts: [-1, 0, 1] },
];

export const TOPPERS = [
  { id: 'cherry', name: 'דובדבן' },
  { id: 'cream', name: 'קצפת' },
  { id: 'cane', name: 'מקל סוכריה' },
  { id: 'none', name: 'בלי' },
];

export const FACES = ['נחוש', 'שמח', 'ערמומי', 'רגוע', 'נדהם'];

export const COLORS = [
  0xff4f9a, 0x8a4fff, 0x2ec5ff, 0x3ddc97, 0xffd23f, 0xff7a2f, 0xe5383b, 0xfff1e6, 0x7b3f20,
];

export const DEFAULT_CAR = Object.freeze({ body: 0, wheels: 0, topper: 0, color: 0, sprinkles: 1, face: 0 });

const LIMITS = {
  body: BODIES.length,
  wheels: WHEELS.length,
  topper: TOPPERS.length,
  color: COLORS.length,
  sprinkles: 2,
  face: FACES.length,
};

export function sanitizeCar(obj) {
  const car = {};
  for (const [key, limit] of Object.entries(LIMITS)) {
    const v = obj?.[key];
    car[key] = Number.isInteger(v) && v >= 0 && v < limit ? v : DEFAULT_CAR[key];
  }
  return car;
}

export function statsFor(car) {
  const a = BODIES[car.body].pts;
  const b = WHEELS[car.wheels].pts;
  return {
    maxSpeed: 40 + (a[0] + b[0]) * 1.4,
    accel: 22 + (a[1] + b[1]) * 2.5,
    grip: 6 + (a[2] + b[2]) * 0.9,
  };
}
