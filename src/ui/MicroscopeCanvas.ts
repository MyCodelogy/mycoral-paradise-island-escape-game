import { MorphologyId } from '../types';

export function drawMorphologyFrame(
  ctx: CanvasRenderingContext2D,
  id: MorphologyId,
  w: number,
  h: number,
  t: number
): void {
  ctx.clearRect(0, 0, w, h);

  // Dark optical lens backdrop with subtle reticle rings
  const grad = ctx.createRadialGradient(w * 0.45, h * 0.42, w * 0.05, w * 0.5, h * 0.5, w * 0.55);
  grad.addColorStop(0, '#0d3d4a');
  grad.addColorStop(0.75, '#07222b');
  grad.addColorStop(1, '#031218');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle microscope grid rings
  ctx.strokeStyle = 'rgba(94, 234, 212, 0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, w * 0.36, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(w * 0.12, h / 2);
  ctx.lineTo(w * 0.88, h / 2);
  ctx.moveTo(w / 2, h * 0.12);
  ctx.lineTo(w / 2, h * 0.88);
  ctx.stroke();

  ctx.save();
  ctx.translate(w / 2, h / 2);
  const scale = Math.min(w, h) / 210;
  ctx.scale(scale, scale);

  const pulse = Math.sin(t * 3.0) * 0.5 + 0.5;

  switch (id) {
    case 'true_hyphae': {
      // Smooth parallel walls emerging from yeast cell
      ctx.strokeStyle = '#ff7da0';
      ctx.lineWidth = 14;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-60, 42);
      ctx.quadraticCurveTo(-10, 6, 62, -48);
      ctx.stroke();
      ctx.strokeStyle = '#ffd1dc';
      ctx.lineWidth = 8;
      ctx.stroke();

      // Parallel side branch
      ctx.strokeStyle = '#ff7da0';
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.moveTo(-8, 4);
      ctx.quadraticCurveTo(18, -14, 50, -6);
      ctx.stroke();
      ctx.strokeStyle = '#ffd1dc';
      ctx.lineWidth = 6;
      ctx.stroke();

      // Origin yeast cell
      ctx.fillStyle = '#ff6b78';
      ctx.beginPath();
      ctx.ellipse(-62, 44, 15, 12, -0.6, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'pseudohyphae': {
      // Sausage-like pinched chains
      const pts = [
        [-62, 46, -0.6, 17, 10],
        [-34, 24, -0.6, 17, 10],
        [-6, 2, -0.6, 17, 10],
        [22, -20, -0.6, 16, 9],
        [48, -42, -0.6, 15, 9],
        [-4, 24, 0.5, 14, 8],
        [20, 40, 0.5, 13, 8],
      ];
      for (let i = 0; i < pts.length; i++) {
        const [x, y, ang, rx, ry] = pts[i];
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(ang);
        ctx.fillStyle = i % 2 === 0 ? '#ffa154' : '#ffbe76';
        ctx.strokeStyle = '#fff0d6';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx + Math.sin(t * 4 + i) * 0.6, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      break;
    }

    case 'septated_hyphae': {
      // Crisp 45-degree branching + bright septa cross-walls
      ctx.lineCap = 'round';
      const drawTube = (x1: number, y1: number, x2: number, y2: number, lw: number) => {
        ctx.strokeStyle = '#24c4b8';
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.strokeStyle = '#a7fff7';
        ctx.lineWidth = lw * 0.55;
        ctx.stroke();
      };
      drawTube(-64, 52, 54, -46, 15);
      drawTube(-8, 5, 42, 44, 13);
      drawTube(8, -8, -28, -56, 12);

      // Glowing septa bars
      ctx.strokeStyle = '#ffe066';
      ctx.lineWidth = 3.2;
      const septa = [
        [-42, 34, -0.7],
        [-22, 17, -0.7],
        [14, -13, -0.7],
        [34, -30, -0.7],
        [16, 24, 0.7],
        [-10, -32, -0.9],
      ];
      for (const [sx, sy, a] of septa) {
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(a + Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(-7, 0);
        ctx.lineTo(7, 0);
        ctx.stroke();
        ctx.restore();
      }
      break;
    }

    case 'aseptate_hyphae': {
      // Wide coenocytic ribbon tubes at 90-degree branches, floating nuclei
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#9b6bff';
      ctx.lineWidth = 24;
      ctx.beginPath();
      ctx.moveTo(-66, 38);
      ctx.lineTo(62, 16);
      ctx.moveTo(-10, 28);
      ctx.lineTo(-18, -58);
      ctx.moveTo(26, 22);
      ctx.lineTo(36, -42);
      ctx.stroke();

      ctx.strokeStyle = '#d9c4ff';
      ctx.lineWidth = 14;
      ctx.stroke();

      // Streaming nuclei inside continuous cytoplasm
      ctx.fillStyle = '#58ffcf';
      for (let i = 0; i < 9; i++) {
        const nx = -52 + ((i * 15 + t * 18) % 108);
        const ny = 35 - (nx + 52) * 0.16;
        ctx.beginPath();
        ctx.arc(nx, ny, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'arthroconidia': {
      // Alternating barrel-shaped fragmented cells
      for (let i = -3; i <= 3; i++) {
        const bx = i * 21;
        const by = -i * 10 + Math.sin(t * 2 + i) * 1.5;
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(-0.42);
        if (Math.abs(i) % 2 === 0) {
          ctx.fillStyle = '#ffbe3b';
          ctx.strokeStyle = '#fff5cc';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.roundRect(-8, -8, 16, 16, 4);
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.strokeStyle = 'rgba(255, 220, 150, 0.45)';
          ctx.lineWidth = 2;
          ctx.setLineDash([3, 3]);
          ctx.strokeRect(-7, -7, 14, 14);
          ctx.setLineDash([]);
        }
        ctx.restore();
      }
      break;
    }

    case 'phialoconidia': {
      // Aspergillus / Penicillium conidiophore head + radiating phialide spore chains
      ctx.strokeStyle = '#73e2a7';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(0, 74);
      ctx.lineTo(0, 6);
      ctx.stroke();

      ctx.fillStyle = '#48c78e';
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.fill();

      for (let a = 0; a < 9; a++) {
        const ang = -Math.PI + 0.35 + (a / 8) * (Math.PI - 0.7);
        const dx = Math.cos(ang);
        const dy = Math.sin(ang);
        // Phialide flask
        ctx.fillStyle = '#a3f7bf';
        ctx.beginPath();
        ctx.arc(dx * 25, dy * 25, 4.5, 0, Math.PI * 2);
        ctx.fill();
        // Chain of conidia
        for (let k = 1; k <= 4; k++) {
          const dist = 32 + k * 9 + Math.sin(t * 3 + k + a) * 1.2;
          ctx.fillStyle = k % 2 === 0 ? '#50fa7b' : '#b8ff9e';
          ctx.beginPath();
          ctx.arc(dx * dist, dy * dist, 4.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }

    case 'ascospores': {
      // Translucent ascus sac containing 8 spores
      ctx.fillStyle = 'rgba(130, 255, 175, 0.18)';
      ctx.strokeStyle = '#7ef252';
      ctx.lineWidth = 3.5;
      ctx.save();
      ctx.rotate(-0.35);
      ctx.beginPath();
      ctx.ellipse(0, 0, 72, 24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      for (let i = 0; i < 8; i++) {
        const sx = -49 + i * 14;
        const sy = Math.sin(t * 2.5 + i) * 3;
        ctx.fillStyle = '#ffd166';
        ctx.strokeStyle = '#fff9db';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(sx, sy, 6, 8, 0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
      break;
    }

    case 'basidiospores': {
      // Gill surface + club-shaped basidium + 4 external basidiospores
      ctx.fillStyle = '#4a1d78';
      ctx.fillRect(-75, 34, 150, 20);
      ctx.fillStyle = '#9d6bff';
      ctx.beginPath();
      ctx.moveTo(-12, 34);
      ctx.quadraticCurveTo(-20, -14, 0, -22);
      ctx.quadraticCurveTo(20, -14, 12, 34);
      ctx.closePath();
      ctx.fill();

      const tips = [-24, -8, 8, 24];
      ctx.strokeStyle = '#e5ccff';
      ctx.lineWidth = 2.4;
      for (let i = 0; i < 4; i++) {
        const tx = tips[i];
        const ty = -42 - (i === 1 || i === 2 ? 6 : 0) + Math.sin(t * 3 + i) * 2;
        ctx.beginPath();
        ctx.moveTo(tx * 0.45, -18);
        ctx.lineTo(tx, ty);
        ctx.stroke();

        ctx.fillStyle = '#8cff2e';
        ctx.beginPath();
        ctx.ellipse(tx, ty - 7, 7, 9, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'sporangiospores': {
      // Aerial stalk + bulbous sporangium sac packed with asexual spores
      ctx.strokeStyle = '#7de8e0';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(0, 74);
      ctx.lineTo(0, 4);
      ctx.stroke();

      ctx.fillStyle = 'rgba(78, 205, 196, 0.24)';
      ctx.strokeStyle = '#4ecdc4';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, -16, 40, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Columella dome
      ctx.fillStyle = '#2fa8a0';
      ctx.beginPath();
      ctx.arc(0, 6, 16, Math.PI, 0);
      ctx.fill();

      // Packed sporangiospores
      ctx.fillStyle = '#ffbe3b';
      for (let i = 0; i < 16; i++) {
        const a = i * 2.39996;
        const r = 10 + (i / 16) * 24;
        const sx = Math.cos(a + t * 0.4) * r;
        const sy = -16 + Math.sin(a + t * 0.4) * r;
        if (sy < 12) {
          ctx.beginPath();
          ctx.arc(sx, sy, 4.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }

    case 'blastoconidia': {
      // Mother yeast cells pinching out budding daughter blastoconidia
      const drawBud = (x: number, y: number, r: number, ang: number) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(ang);
        ctx.fillStyle = '#ff7096';
        ctx.strokeStyle = '#ffe5ec';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(0, 0, r, r * 1.25, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Daughter bud
        const budScale = 0.48 + pulse * 0.08;
        ctx.fillStyle = '#ffb3c6';
        ctx.beginPath();
        ctx.ellipse(r * 0.72, -r * 0.95, r * budScale, r * budScale * 1.2, 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      };
      drawBud(-24, 12, 22, -0.3);
      drawBud(28, -14, 18, 0.4);
      break;
    }

    case 'chlamydoconidia': {
      // Hyphal strand + thick-walled spherical resting chlamydospore
      ctx.strokeStyle = '#f5b041';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(-66, 48);
      ctx.lineTo(4, -6);
      ctx.stroke();

      // Thick double-walled sphere
      ctx.fillStyle = '#ffd166';
      ctx.strokeStyle = '#fff5d6';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(20, -18, 30 + pulse * 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#c47910';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(20, -18, 22, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }

    case 'zygospore': {
      // Two opposing suspensor hyphae fusing into central warty zygospore
      ctx.strokeStyle = '#e08e45';
      ctx.lineWidth = 16;
      ctx.beginPath();
      ctx.moveTo(-74, 6);
      ctx.lineTo(-26, 0);
      ctx.moveTo(74, -6);
      ctx.lineTo(26, 0);
      ctx.stroke();

      ctx.fillStyle = '#7a3319';
      ctx.strokeStyle = '#ff9f45';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 32, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Warty spikes around zygospore
      ctx.fillStyle = '#ffbe3b';
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + t * 0.25;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 31, Math.sin(a) * 31, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'tuberculate_macroconidia': {
      // Cogwheel-like Histoplasma macroconidium studded with finger-like tubercles
      ctx.fillStyle = '#94f27f';
      ctx.strokeStyle = '#e2ffdb';
      ctx.lineWidth = 3;
      const spikes = 14;
      for (let i = 0; i < spikes; i++) {
        const a = (i / spikes) * Math.PI * 2 + t * 0.3;
        ctx.save();
        ctx.rotate(a);
        ctx.beginPath();
        ctx.roundRect(24, -4.5, 18, 9, 4);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(0, 0, 29, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'spherule': {
      // Giant thick-walled Coccidioides spherule brimming with endospores
      ctx.fillStyle = 'rgba(94, 234, 212, 0.2)';
      ctx.strokeStyle = '#5eead4';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(0, 0, 48 + pulse * 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffbe3b';
      for (let i = 0; i < 22; i++) {
        const a = i * 2.39996;
        const r = Math.sqrt((i + 0.5) / 22) * 37;
        ctx.beginPath();
        ctx.arc(Math.cos(a + t * 0.3) * r, Math.sin(a + t * 0.3) * r, 5.2, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
  }

  ctx.restore();
}
