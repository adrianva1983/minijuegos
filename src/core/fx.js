/** Simple particle system drawn on a 2D canvas (in whatever coordinate space ctx is in). */
export function createParticles(rng = Math.random, max = 600) {
  const list = [];
  return {
    get count() { return list.length; },
    /** Spawns `count` particles flying outwards from (x, y). */
    burst(x, y, { count = 12, color = '#fff', speed = 160, life = 0.6, size = 3, gravity = 0, spread = Math.PI * 2, angle = 0, drag = 2 } = {}) {
      for (let i = 0; i < count; i++) {
        if (list.length >= max) list.shift();
        const a = angle + (rng() - 0.5) * spread;
        const v = speed * (0.35 + rng() * 0.65);
        list.push({
          x, y,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v,
          life: life * (0.6 + rng() * 0.4),
          max: life,
          size: size * (0.6 + rng() * 0.6),
          color, gravity, drag,
        });
      }
    },
    update(dt) {
      let w = 0;
      for (const p of list) {
        p.life -= dt;
        if (p.life <= 0) continue;
        const k = Math.max(0, 1 - p.drag * dt);
        p.vx *= k;
        p.vy = p.vy * k + p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        list[w++] = p;
      }
      list.length = w;
    },
    draw(ctx) {
      for (const p of list) {
        const t = Math.max(0, p.life / p.max);
        ctx.globalAlpha = Math.min(1, t * 1.5);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.4 + t * 0.6), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    },
    clear() { list.length = 0; },
  };
}

/** Screen shake: add(amount in px), update(dt), offset() → {x, y}. */
export function createShake(rng = Math.random) {
  let power = 0;
  return {
    add(amount) { power = Math.min(24, power + amount); },
    update(dt) {
      power = Math.max(0, power - power * 8 * dt - 4 * dt);
      if (power < 0.05) power = 0;
    },
    offset() {
      if (!power) return { x: 0, y: 0 };
      return { x: (rng() - 0.5) * 2 * power, y: (rng() - 0.5) * 2 * power };
    },
  };
}

/** Floating messages ("¡Has eliminado a Churro!"). */
export function createToasts() {
  const list = [];
  return {
    show(text, color = '#f4f1ff', time = 2.4) { list.push({ text, color, t: 0, time }); if (list.length > 3) list.shift(); },
    update(dt) {
      for (const m of list) m.t += dt;
      while (list.length && list[0].t > list[0].time) list.shift();
    },
    /** Draws in screen space, centered at x, starting at y. */
    draw(ctx, x, y, size = 18) {
      ctx.textAlign = 'center';
      ctx.font = `800 ${size}px system-ui, sans-serif`;
      list.forEach((m, i) => {
        const fadeIn = Math.min(1, m.t * 6);
        const fadeOut = Math.min(1, (m.time - m.t) * 3);
        ctx.globalAlpha = Math.max(0, Math.min(fadeIn, fadeOut));
        const yy = y + i * (size + 10) - (1 - fadeIn) * 10;
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(10,8,28,0.8)';
        ctx.strokeText(m.text, x, yy);
        ctx.fillStyle = m.color;
        ctx.fillText(m.text, x, yy);
      });
      ctx.globalAlpha = 1;
    },
  };
}
