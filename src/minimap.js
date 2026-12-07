// Compact circuit minimap (<= 12% viewport width) showing circuit loop, rubber build, and 9 live cars.

export class Minimap {
  constructor() {
    this.canvas = document.getElementById('minimap');
    this.ctx = this.canvas.getContext('2d');
    this.bgCanvas = document.createElement('canvas');
    this.bgCanvas.width = this.canvas.width;
    this.bgCanvas.height = this.canvas.height;
    this.bgCtx = this.bgCanvas.getContext('2d');
    this.bounds = { minX: 0, maxX: 1, minZ: 0, maxZ: 1, scale: 1, ox: 0, oy: 0 };
  }

  setSpline(spline) {
    this.spline = spline;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < spline.sampleCount; i++) {
      const p = spline.pos[i];
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
    const pad = 16;
    const w = this.canvas.width - pad * 2;
    const h = this.canvas.height - pad * 2;
    const spanX = Math.max(1, maxX - minX);
    const spanZ = Math.max(1, maxZ - minZ);
    const scale = Math.min(w / spanX, h / spanZ);
    const ox = pad + (w - spanX * scale) * 0.5;
    const oy = pad + (h - spanZ * scale) * 0.5;
    this.bounds = { minX, maxX, minZ, maxZ, scale, ox, oy };

    // Pre-bake static track loop & start/finish tick once per circuit
    const bctx = this.bgCtx;
    bctx.clearRect(0, 0, this.bgCanvas.width, this.bgCanvas.height);
    bctx.beginPath();
    for (let i = 0; i < spline.sampleCount; i += 4) {
      const p = spline.pos[i];
      const mx = this._mapX(p.x);
      const my = this._mapY(p.z);
      if (i === 0) bctx.moveTo(mx, my);
      else bctx.lineTo(mx, my);
    }
    bctx.closePath();
    bctx.strokeStyle = '#6E7A8D';
    bctx.lineWidth = 7;
    bctx.lineJoin = 'round';
    bctx.stroke();
    bctx.strokeStyle = '#181C24';
    bctx.lineWidth = 3;
    bctx.stroke();
    const sp = spline.pos[0];
    bctx.fillStyle = '#FFF6E0';
    bctx.fillRect(this._mapX(sp.x) - 3, this._mapY(sp.z) - 3, 6, 6);
  }

  _mapX(x) { return this.bounds.ox + (x - this.bounds.minX) * this.bounds.scale; }
  _mapY(z) { return this.bounds.oy + (z - this.bounds.minZ) * this.bounds.scale; }

  update(cars) {
    if (!this.spline) return;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.drawImage(this.bgCanvas, 0, 0);

    // Rival cars first, hero car last on top
    for (let i = cars.length - 1; i >= 0; i--) {
      const car = cars[i];
      const mx = this._mapX(car.x);
      const my = this._mapY(car.z);
      ctx.beginPath();
      ctx.arc(mx, my, car.isPlayer ? 5.2 : 3.4, 0, Math.PI * 2);
      ctx.fillStyle = car.isPlayer ? '#FFD866' : car.spec.color;
      ctx.fill();
      if (car.isPlayer) {
        ctx.strokeStyle = '#0D1016';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    }
  }
}
