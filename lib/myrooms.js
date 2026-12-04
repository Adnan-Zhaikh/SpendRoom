// "My rooms": rooms this device has opened (stored locally only)
const K = 'sr_rooms';

export function getRooms() {
  try { return JSON.parse(localStorage.getItem(K) || '[]'); } catch { return []; }
}
export function saveRoom({ id, name }) {
  try {
    const rest = getRooms().filter((r) => r.id !== id);
    rest.unshift({ id, name: name || '' });
    localStorage.setItem(K, JSON.stringify(rest.slice(0, 20)));
  } catch {}
}
export function forgetRoom(id) {
  try { localStorage.setItem(K, JSON.stringify(getRooms().filter((r) => r.id !== id))); } catch {}
}
