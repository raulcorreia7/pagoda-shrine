/* Entity registry: every interactive object in the world is registered here with
   a kind, a tooltip label, an optional per-frame update, and an onInteract hook.
   interact.js dispatches clicks through this registry; systems (wind field,
   water waves, radiance cascades) read and write the same entity state, so
   interactions and physics stay coupled through one place. */
export const entities = [];
const byObject = new Map();

export function register(e) {
  entities.push(e);
  if (e.object) byObject.set(e.object, e);
  return e;
}

export function entityFor(obj) {
  let o = obj;
  while (o) {
    const e = byObject.get(o);
    if (e) return e;
    o = o.parent;
  }
  return null;
}

export function updateEntities(t, dt) {
  for (const e of entities) if (e.update) e.update(t, dt);
}