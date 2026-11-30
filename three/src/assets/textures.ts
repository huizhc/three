import * as THREE from 'three';

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas context unavailable');
  return [canvas, ctx];
}

export function createCellTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256);
  ctx.fillStyle = '#e9edff';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 700; i++) {
    const shade = Math.random();
    ctx.fillStyle = `rgba(40, 55, 110, ${0.03 + shade * 0.05})`;
    const size = 1 + Math.random() * 3;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, size, size);
  }

  ctx.strokeStyle = 'rgba(150, 180, 255, 0.55)';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 250, 250);

  ctx.strokeStyle = 'rgba(120, 150, 230, 0.35)';
  ctx.lineWidth = 3;
  ctx.setLineDash([20, 22]);
  ctx.beginPath();
  ctx.moveTo(128, 8);
  ctx.lineTo(128, 248);
  ctx.stroke();

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

export function createSparkTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(64);
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
  gradient.addColorStop(0.35, 'rgba(200, 220, 255, 0.8)');
  gradient.addColorStop(1, 'rgba(120, 150, 255, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createSkyTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512);
  const gradient = ctx.createLinearGradient(0, 0, 0, 512);
  gradient.addColorStop(0, '#070a1c');
  gradient.addColorStop(0.45, '#0b1134');
  gradient.addColorStop(0.75, '#171033');
  gradient.addColorStop(1, '#25122e');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 5; i++) {
    const x = Math.random() * 512;
    const y = 250 + Math.random() * 240;
    const radius = 60 + Math.random() * 120;
    const nebula = ctx.createRadialGradient(x, y, 0, x, y, radius);
    nebula.addColorStop(0, 'rgba(120, 80, 220, 0.16)');
    nebula.addColorStop(1, 'rgba(120, 80, 220, 0)');
    ctx.fillStyle = nebula;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
