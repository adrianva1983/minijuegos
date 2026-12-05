// Retratos de los rivales de Parejas (provisional, se sustituye por el diseño de Gemini).
// drawRival(ctx, id, mood, t): retrato centrado en un lienzo de 96 × 96.
// mood: 'idle' | 'think' | 'happy' | 'sad'.

const LOOK = {
  raton: { face: '#b9b4c9', ear: '#f2a7bf' },
  pulpo: { face: '#ff8fa8', ear: '#e0627f' },
  robot: { face: '#9fb7d6', ear: '#5d7598' },
};

export function drawRival(ctx, id, mood, t) {
  const c = LOOK[id] ?? LOOK.raton;
  ctx.save();
  ctx.clearRect(0, 0, 96, 96);
  ctx.translate(48, 52 + Math.sin(t * 2) * 1.5);
  ctx.fillStyle = c.ear;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(s * 24, -24, 12, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = c.face;
  ctx.beginPath();
  ctx.arc(0, 0, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1b1530';
  const eyeY = mood === 'think' ? -10 : -6;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(s * 10 + (mood === 'think' ? 3 : 0), eyeY, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#1b1530';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (mood === 'happy') ctx.arc(0, 8, 9, 0.15 * Math.PI, 0.85 * Math.PI);
  else if (mood === 'sad') ctx.arc(0, 18, 8, 1.2 * Math.PI, 1.8 * Math.PI);
  else {
    ctx.moveTo(-7, 12);
    ctx.lineTo(7, 12);
  }
  ctx.stroke();
  ctx.restore();
}
