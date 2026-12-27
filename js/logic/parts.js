// Every part's [speed, accel, grip] points sum to zero, so no build is strictly better.
export const BODIES = [
  { id: 'chocolate', name: 'פורמולה שוקולד', pts: [2, -1, -1] },
  { id: 'cupcake', name: 'הוט־רוד קאפקייק', pts: [-1, 2, -1] },
  { id: 'wafer', name: 'ראלי וופל', pts: [0, 0, 0] },
  { id: 'gum', name: 'ספורט מסטיק', pts: [-1, -1, 2] },
  { id: 'jelly', name: 'באגי ג׳לי', pts: [-1, 1, 0] },
  { id: 'licorice', name: 'לה־מאן ליקריץ', pts: [1, 0, -1] },
  { id: 'muscle', name: 'מאסל שוקו־צ׳ילי', pts: [1, 0, -1] },
  { id: 'monster', name: 'מפלצת דונאט', pts: [-1, 0, 1] },
  { id: 'icecream', name: 'משאית גלידה', pts: [0, -1, 1] },
  { id: 'rocket', name: 'רקטת סודה', pts: [2, -1, -1] },
  { id: 'tank', name: 'טנק מרשמלו', pts: [-2, 1, 1] },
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

// cooldown: seconds between shots; cost: share of the ammo meter; hit: [stun seconds, speed kept].
export const WEAPONS = [
  { id: 'gumgun', name: 'מקלע מסטיק', cooldown: 0.07, cost: 0.042, speed: 120, hit: [0.3, 0.8], spread: [0] },
  { id: 'jawbreaker', name: 'תותח סוכרייה', cooldown: 0.45, cost: 0.2, speed: 100, hit: [1.1, 0.4], spread: [0] },
  { id: 'popcorn', name: 'רובה פופקורן', cooldown: 0.28, cost: 0.11, speed: 105, hit: [0.35, 0.75], spread: [-14, 0, 14] },
  { id: 'rocket', name: 'טילי לקקן', cooldown: 0.36, cost: 0.17, speed: 85, hit: [0.8, 0.5], spread: [0], homing: true },
];

export const DECOR = [
  { id: 'none', name: 'בלי' },
  { id: 'gummies', name: 'דובוני גומי' },
  { id: 'donuts', name: 'מגדל דונאטס' },
  { id: 'lollies', name: 'סוכריות על מקל' },
  { id: 'scoops', name: 'כדורי גלידה' },
  { id: 'marsh', name: 'מרשמלו' },
  { id: 'spikes', name: 'קוצי סוכר' },
];

export const COLORS = [
  0xff4f9a, 0x8a4fff, 0x2ec5ff, 0x3ddc97, 0xffd23f, 0xff7a2f, 0xe5383b, 0xfff1e6, 0x7b3f20,
];

export const DEFAULT_CAR = Object.freeze({ body: 0, wheels: 0, topper: 0, color: 0, sprinkles: 1, face: 0, weapon: 0, decor: 0 });

const LIMITS = {
  body: BODIES.length,
  wheels: WHEELS.length,
  topper: TOPPERS.length,
  color: COLORS.length,
  sprinkles: 2,
  face: FACES.length,
  weapon: WEAPONS.length,
  decor: DECOR.length,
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
    maxSpeed: 49 + (a[0] + b[0]) * 1.5,
    accel: 30 + (a[1] + b[1]) * 3,
    grip: 6 + (a[2] + b[2]) * 0.9,
  };
}
