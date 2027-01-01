/* Touch joystick, camera drag, round buttons, with keyboard support for desktop. */
export const input = { x: 0, y: 0, jump: false, yaw: 0, pitch: 0.55 };
const $ = id => document.getElementById(id);
const keys = new Set();
let resetStick = () => {};

export function releaseAll() { resetStick(); keys.clear(); input.jump = false; }

export function initControls(canvas, onAction, onInteract) {
  const stick = $('stick'), knob = $('knob');
  let stickId = null, dragId = null, lastX = 0, lastY = 0;

  const moveStick = e => {
    const r = stick.getBoundingClientRect(), max = r.width / 2 - 14;
    let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > max) { dx *= max / len; dy *= max / len; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    input.x = dx / max; input.y = dy / max;
  };
  resetStick = () => { stickId = null; input.x = input.y = 0; knob.style.transform = ''; };
  const capture = (el, id) => { try { el.setPointerCapture(id); } catch { /* pointer already gone */ } };

  stick.addEventListener('pointerdown', e => { stickId = e.pointerId; capture(stick, stickId); moveStick(e); });
  stick.addEventListener('pointermove', e => { if (e.pointerId === stickId) moveStick(e); });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'])
    stick.addEventListener(t, e => { if (e.pointerId === stickId) resetStick(); });

  canvas.addEventListener('pointerdown', e => {
    if (dragId !== null) return;
    dragId = e.pointerId; lastX = e.clientX; lastY = e.clientY; capture(canvas, dragId);
  });
  canvas.addEventListener('pointermove', e => {
    if (e.pointerId !== dragId) return;
    input.yaw -= (e.clientX - lastX) * 0.007;
    input.pitch = Math.min(1.25, Math.max(0.2, input.pitch + (e.clientY - lastY) * 0.005));
    lastX = e.clientX; lastY = e.clientY;
  });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'])
    canvas.addEventListener(t, e => { if (e.pointerId === dragId) dragId = null; });

  const press = (el, fn) => el.addEventListener('pointerdown', e => { e.preventDefault(); fn(); });
  press($('jumpBtn'), () => { input.jump = true; });
  press($('actionBtn'), onAction);
  press($('interactBtn'), onInteract);
  // keyboard activation of the same buttons (pointer clicks have detail > 0)
  for (const [id, fn] of [['jumpBtn', () => { input.jump = true; }], ['actionBtn', onAction], ['interactBtn', onInteract]])
    $(id).addEventListener('click', e => { if (e.detail === 0) fn(); });

  addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT') return;
    keys.add(e.code);
    if (e.repeat) return;
    if (e.code === 'Space') { e.preventDefault(); input.jump = true; }
    if (e.code === 'KeyF') onAction();
    if (e.code === 'KeyE') onInteract();
  });
  addEventListener('keyup', e => keys.delete(e.code));
  addEventListener('blur', releaseAll);
  document.addEventListener('touchmove', e => { if (!e.target.closest('#panelBody, #pieces, #seeds')) e.preventDefault(); }, { passive: false });
  addEventListener('contextmenu', e => e.preventDefault());
}

export function moveVector() {
  const k = (a, b) => (keys.has(a) || keys.has(b) ? 1 : 0);
  const x = input.x + k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft');
  const y = input.y + k('KeyS', 'ArrowDown') - k('KeyW', 'ArrowUp');
  const len = Math.hypot(x, y);
  return len > 1 ? { x: x / len, y: y / len } : { x, y };
}
