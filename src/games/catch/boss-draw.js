// Dibujo de los jefes de Cesta Loca (provisional, se sustituye por el diseño de Gemini).
// boss: { kind, x, y, hp, max, angry }. Coordenadas del mundo (400 × 640).

const COLORS = {
  cuervo: { body: '#3b2f5c', belly: '#5b4b8a', beak: '#ffb347' },
  gaviota: { body: '#f4f1ff', belly: '#cfd8ff', beak: '#ff9f43' },
  buho: { body: '#7a4f2a', belly: '#c49a6c', beak: '#ffcf3f' },
};

export function drawBoss(ctx, boss, t) {
  const c = COLORS[boss.kind] ?? COLORS.cuervo;
  const bob = Math.sin(t * 3) * 4;
  const flap = Math.sin(t * (boss.angry ? 16 : 9));
  ctx.save();
  ctx.translate(boss.x, boss.y + bob);
  // Alas
  ctx.fillStyle = c.body;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * 30, -4, 26, 10 + flap * 6, side * (0.5 + flap * 0.3), 0, Math.PI * 2);
    ctx.fill();
  }
  // Cuerpo
  ctx.beginPath();
  ctx.arc(0, 0, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = c.belly;
  ctx.beginPath();
  ctx.ellipse(0, 8, 15, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  // Ojos (enfadado: cejas)
  ctx.fillStyle = '#ffffff';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(side * 9, -6, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = boss.angry ? '#ff3355' : '#14122b';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(side * 9, -5, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  if (boss.angry) {
    ctx.strokeStyle = '#14122b';
    ctx.lineWidth = 3;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 16, -16);
      ctx.lineTo(side * 4, -11);
      ctx.stroke();
    }
  }
  // Pico
  ctx.fillStyle = c.beak;
  ctx.beginPath();
  ctx.moveTo(-6, 2);
  ctx.lineTo(6, 2);
  ctx.lineTo(0, 12);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Barra de vida del jefe (lo que le queda en el saco). */
export function drawBossBar(ctx, boss, x, y, w) {
  const k = Math.max(0, boss.hp / boss.max);
  ctx.fillStyle = 'rgba(20, 18, 43, 0.55)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, 12, 6);
  ctx.fill();
  ctx.fillStyle = boss.angry ? '#ff5c7a' : '#ffcf3f';
  ctx.beginPath();
  ctx.roundRect(x + 2, y + 2, Math.max(0, (w - 4) * k), 8, 4);
  ctx.fill();
}
