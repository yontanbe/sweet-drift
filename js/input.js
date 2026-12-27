const KEYS = {
  ArrowUp: 'gas', KeyW: 'gas',
  ArrowDown: 'brake', KeyS: 'brake',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  Space: 'drift',
  ShiftLeft: 'boost', ShiftRight: 'boost',
  KeyE: 'item', Enter: 'item',
  KeyF: 'fire', KeyX: 'fire', ControlLeft: 'fire', ControlRight: 'fire',
};

export function createInput({ onPause, isActive }) {
  const held = new Set();
  let itemPressed = false;
  const touch = matchMedia('(pointer: coarse)').matches;
  if (touch) document.body.classList.add('touch');

  const press = (key) => {
    if (key === 'item' && !held.has('item')) itemPressed = true;
    held.add(key);
  };

  addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && !e.repeat) onPause();
    const key = KEYS[e.code];
    if (!key || !isActive()) return;
    e.preventDefault();
    press(key);
  });
  addEventListener('keyup', (e) => held.delete(KEYS[e.code]));
  addEventListener('blur', () => held.clear());

  for (const button of document.querySelectorAll('#touch button')) {
    const key = button.dataset.key;
    button.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      press(key);
    });
    for (const type of ['pointerup', 'pointercancel', 'pointerleave']) button.addEventListener(type, () => held.delete(key));
    button.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  return {
    touch,
    clear() {
      held.clear();
      itemPressed = false;
    },
    read() {
      const useItem = itemPressed;
      itemPressed = false;
      const brake = held.has('brake');
      return {
        throttle: held.has('gas') || (touch && !brake),
        brake,
        steer: (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0),
        drift: held.has('drift'),
        boost: held.has('boost'),
        fire: held.has('fire'),
        useItem,
      };
    },
  };
}
