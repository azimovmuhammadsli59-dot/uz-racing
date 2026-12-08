const thumbCache = new Map();

export function getGameThumbnail(game) {
  if (thumbCache.has(game.id)) {
    return thumbCache.get(game.id);
  }

  const canvas = document.createElement('canvas');
  canvas.width = 480;
  canvas.height = 300;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const { primary, secondary, sky, road, ground } = game.palette;

  // Sky gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, 170);
  skyGrad.addColorStop(0, sky);
  skyGrad.addColorStop(1, game.weather === 'night' ? '#1e1b4b' : '#1e293b');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, 480, 175);

  // Stars / Sun / Moon
  if (game.weather === 'night') {
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    for (let i = 0; i < 24; i++) {
      const sx = ((i * 73 + game.id.length * 19) % 460) + 10;
      const sy = ((i * 37) % 100) + 12;
      ctx.fillRect(sx, sy, 2, 2);
    }
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(390, 52, 20, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const sunGrad = ctx.createRadialGradient(380, 58, 4, 380, 58, 42);
    sunGrad.addColorStop(0, '#fef08a');
    sunGrad.addColorStop(1, 'rgba(253, 224, 71, 0)');
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(380, 58, 42, 0, Math.PI * 2);
    ctx.fill();
  }

  // Horizon silhouette (city, mountains, trees)
  if (game.biome === 'city_day' || game.biome === 'city_night' || game.biome === 'highway') {
    ctx.fillStyle = game.weather === 'night' ? '#0f172a' : '#334155';
    for (let i = 0; i < 14; i++) {
      const bw = 26 + ((i * 13) % 24);
      const bh = 38 + ((i * 29) % 72);
      const bx = i * 36;
      ctx.fillRect(bx, 165 - bh, bw, bh);
      if (game.weather === 'night') {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(56, 189, 248, 0.55)' : 'rgba(168, 85, 247, 0.5)';
        ctx.fillRect(bx + 5, 165 - bh + 8, bw - 10, 4);
        ctx.fillStyle = '#0f172a';
      }
    }
  } else if (game.biome === 'mountain' || game.biome === 'desert') {
    ctx.fillStyle = game.biome === 'desert' ? '#92400e' : '#334155';
    ctx.beginPath();
    ctx.moveTo(0, 165);
    ctx.lineTo(80, 95);
    ctx.lineTo(175, 165);
    ctx.lineTo(270, 82);
    ctx.lineTo(360, 165);
    ctx.lineTo(440, 105);
    ctx.lineTo(480, 165);
    ctx.closePath();
    ctx.fill();
  } else {
    // Rolling hills & trees
    ctx.fillStyle = ground;
    ctx.beginPath();
    ctx.ellipse(120, 168, 160, 32, 0, 0, Math.PI * 2);
    ctx.ellipse(360, 168, 180, 36, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ground plane
  ctx.fillStyle = ground;
  ctx.fillRect(0, 165, 480, 135);

  // Perspective 3D Road
  ctx.fillStyle = road;
  ctx.beginPath();
  ctx.moveTo(195, 165);
  ctx.lineTo(285, 165);
  ctx.lineTo(455, 300);
  ctx.lineTo(25, 300);
  ctx.closePath();
  ctx.fill();

  // Rainbow stripes for rainbow biome
  if (game.biome === 'rainbow') {
    const rColors = ['#ef4444', '#f59e0b', '#22c55e', '#38bdf8', '#a855f7'];
    rColors.forEach((rc, idx) => {
      const t0 = idx / rColors.length;
      const t1 = (idx + 1) / rColors.length;
      ctx.fillStyle = rc;
      ctx.beginPath();
      ctx.moveTo(195 + t0 * 90, 165);
      ctx.lineTo(195 + t1 * 90, 165);
      ctx.lineTo(25 + t1 * 430, 300);
      ctx.lineTo(25 + t0 * 430, 300);
      ctx.closePath();
      ctx.fill();
    });
  }

  // Road edge kerbs
  ctx.strokeStyle = secondary;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(195, 165);
  ctx.lineTo(25, 300);
  ctx.moveTo(285, 165);
  ctx.lineTo(455, 300);
  ctx.stroke();

  // Center dashed line
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 3;
  ctx.setLineDash([14, 12]);
  ctx.beginPath();
  ctx.moveTo(240, 168);
  ctx.lineTo(240, 300);
  ctx.stroke();
  ctx.setLineDash([]);

  // Stylised 3D Car Rear/3-Quarter Silhouette
  ctx.save();
  ctx.translate(240, 238);

  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.48)';
  ctx.beginPath();
  ctx.ellipse(0, 28, 76, 16, 0, 0, Math.PI * 2);
  ctx.fill();

  // Wheels
  ctx.fillStyle = '#09090b';
  const wheelW = game.carStyle === 'monster' ? 28 : 20;
  const wheelH = game.carStyle === 'monster' ? 32 : 24;
  ctx.fillRect(-66, 2, wheelW, wheelH);
  ctx.fillRect(66 - wheelW, 2, wheelW, wheelH);

  // Main Chassis
  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.roundRect(-58, -14, 116, 32, 10);
  ctx.fill();

  // Cabin
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.roundRect(-38, -32, 76, 22, 8);
  ctx.fill();

  // Racing stripe
  ctx.fillStyle = secondary;
  ctx.fillRect(-8, -14, 16, 32);

  // Spoiler for sport/drift/formula
  if (game.carStyle === 'hypercar' || game.carStyle === 'drift' || game.carStyle === 'formula') {
    ctx.fillStyle = secondary;
    ctx.fillRect(-52, -24, 104, 5);
  }

  // Taillights glow
  ctx.fillStyle = '#f43f5e';
  ctx.fillRect(-50, -4, 18, 7);
  ctx.fillRect(32, -4, 18, 7);

  // Nitro flames for fast modes
  if (game.ageGroup === '10-15' || game.ageGroup === '16-20') {
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(-26, 14);
    ctx.lineTo(-18, 34);
    ctx.lineTo(-10, 14);
    ctx.moveTo(10, 14);
    ctx.lineTo(18, 34);
    ctx.lineTo(26, 14);
    ctx.fill();
  }

  ctx.restore();

  // Weather overlay particles (rain / snow)
  if (game.weather === 'rain') {
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 32; i++) {
      const rx = (i * 41) % 480;
      const ry = (i * 29) % 280;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 6, ry + 14);
      ctx.stroke();
    }
  } else if (game.weather === 'snow') {
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = 0; i < 28; i++) {
      const sx = (i * 53) % 480;
      const sy = (i * 37) % 280;
      ctx.beginPath();
      ctx.arc(sx, sy, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
  thumbCache.set(game.id, dataUrl);
  return dataUrl;
}
