// Tienda del Garaje: las monedas son un saldo que se gasta (sin DOM ni almacenamiento, para poder probarla).
// Karts con precio y estelas (el rastro que deja tu kart al correr; solo lo ves tú).

/** Estelas: id, nombre, precio y cómo se pinta cada chispa. hue: true = el color recorre el arcoíris. */
export const TRAILS = {
  none: { name: 'Sin estela', emoji: '·', price: 0 },
  fire: { name: 'Fuego', emoji: '🔥', price: 80, colors: ['#ff9f43', '#ff5c3c', '#ffd166'], gravity: -45, life: 0.5, size: 1.3 },
  ice: { name: 'Hielo', emoji: '❄️', price: 150, colors: ['#9be7ff', '#ffffff', '#5cb8ff'], gravity: 25, life: 0.55, size: 1.2 },
  stars: { name: 'Estrellas', emoji: '⭐', price: 250, colors: ['#ffe066', '#fff3b0', '#ffffff'], gravity: -10, life: 0.7, size: 1.8 },
  rainbow: { name: 'Arcoíris', emoji: '🌈', price: 400, hue: true, gravity: -20, life: 0.6, size: 1.5 },
};

/** Lo que ya tiene cada jugador: { types: [...], trails: [...] }. Siempre incluye lo gratuito. */
export function normalizeOwned(raw, types) {
  const list = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);
  const free = (cat) => Object.keys(cat).filter((id) => cat[id].price === 0);
  return {
    types: [...new Set([...free(types), ...list(raw?.types).filter((id) => types[id])])],
    trails: [...new Set([...free(TRAILS), ...list(raw?.trails).filter((id) => TRAILS[id])])],
  };
}

/** Quien ya había juntado monedas para un kart lo conserva sin pagar (así era antes: un umbral, no un gasto). */
export const migrateOwned = (bank, types) => ({
  types: Object.keys(types).filter((id) => types[id].price <= bank),
  trails: [],
});

/** Resultado de comprar un artículo: { ok, bank, owned } con el saldo y lo que tienes después. */
export function buy(kind, id, bank, owned, types) {
  const cat = kind === 'type' ? types : TRAILS;
  const item = cat[id];
  const key = kind === 'type' ? 'types' : 'trails';
  if (!item || owned[key].includes(id) || bank < item.price) return { ok: false, bank, owned };
  return { ok: true, bank: bank - item.price, owned: { ...owned, [key]: [...owned[key], id] } };
}

/** Color de una chispa de la estela. t: tiempo en segundos (para el arcoíris); r: número al azar 0..1. */
export function trailColor(trail, t, r = Math.random()) {
  const tr = TRAILS[trail];
  if (!tr || trail === 'none') return null;
  if (tr.hue) return `hsl(${Math.floor((t * 240) % 360)}, 95%, 60%)`;
  return tr.colors[Math.min(tr.colors.length - 1, Math.floor(r * tr.colors.length))];
}
