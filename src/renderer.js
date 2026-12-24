/**
 * HTML5 Canvas 2D Rendering Engine for Filament Heliostat.
 * Handles responsive DPI-aware sizing, atmospheric cryogenic backdrop,
 * and layered entity rendering.
 */

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = 640;
    this.height = 480;
    this.dpr = 1;
    this.time = 0;
    this.animationsEnabled = true;

    // Layout metrics updated whenever viewport or grid changes
    this.layout = {
      originX: 0,
      originY: 0,
      cellSize: 48,
      gridWidth: 6,
      gridHeight: 6,
      boardPxW: 288,
      boardPxH: 288,
    };

    // Ambient floating frost sparks in canvas space
    this.ambientSparks = Array.from({ length: 24 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 1 + Math.random() * 2.2,
      speed: 0.01 + Math.random() * 0.025,
      alpha: 0.15 + Math.random() * 0.35,
    }));

    this.particles = [];
    this.screenFlash = { color: null, alpha: 0 };
    this.transitionAlpha = 0;
  }

  triggerLevelTransition() {
    if (!this.animationsEnabled) return;
    this.transitionAlpha = 0.85;
  }

  setAnimationsEnabled(enabled) {
    this.animationsEnabled = Boolean(enabled);
  }

  resize() {
    if (!this.canvas || !this.canvas.parentElement) return;
    const rect = this.canvas.parentElement.getBoundingClientRect();
    const w = Math.max(240, Math.floor(rect.width));
    const h = Math.max(240, Math.floor(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    if (this.width !== w || this.height !== h || this.dpr !== dpr) {
      this.width = w;
      this.height = h;
      this.dpr = dpr;
      this.canvas.width = Math.floor(w * dpr);
      this.canvas.height = Math.floor(h * dpr);
      this.canvas.style.width = `${w}px`;
      this.canvas.style.height = `${h}px`;
    }
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  computeGridLayout(gridWidth, gridHeight) {
    const padX = Math.max(36, this.width * 0.08);
    const padY = Math.max(36, this.height * 0.08);
    const availW = Math.max(120, this.width - padX * 2);
    const availH = Math.max(120, this.height - padY * 2);
    const cellSize = Math.floor(Math.min(availW / gridWidth, availH / gridHeight));
    const boardPxW = cellSize * gridWidth;
    const boardPxH = cellSize * gridHeight;
    const originX = Math.floor((this.width - boardPxW) / 2);
    const originY = Math.floor((this.height - boardPxH) / 2);

    this.layout = { originX, originY, cellSize, gridWidth, gridHeight, boardPxW, boardPxH };
    return this.layout;
  }

  vertexToScreen(vx, vy) {
    return {
      x: this.layout.originX + vx * this.layout.cellSize,
      y: this.layout.originY + vy * this.layout.cellSize,
    };
  }

  cellCenterToScreen(cx, cy) {
    return {
      x: this.layout.originX + (cx + 0.5) * this.layout.cellSize,
      y: this.layout.originY + (cy + 0.5) * this.layout.cellSize,
    };
  }

  screenToNearestVertex(px, py, maxDistanceRatio = 0.45) {
    const { originX, originY, cellSize, gridWidth, gridHeight } = this.layout;
    const vx = Math.round((px - originX) / cellSize);
    const vy = Math.round((py - originY) / cellSize);
    if (vx < 0 || vx > gridWidth || vy < 0 || vy > gridHeight) return null;
    const dist = Math.hypot(px - (originX + vx * cellSize), py - (originY + vy * cellSize));
    if (dist > cellSize * maxDistanceRatio) return null;
    return { x: vx, y: vy };
  }

  spawnBurst(x, y, color = '#48e5ff', count = 14) {
    if (!this.animationsEnabled) return;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const speed = 35 + Math.random() * 95;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.45 + Math.random() * 0.4,
        maxLife: 0.85,
        size: 2 + Math.random() * 3,
        color,
      });
    }
  }

  triggerFlash(color = 'rgba(72, 229, 255, 0.25)', alpha = 0.45) {
    this.screenFlash = { color, alpha };
  }

  updateEffects(dt) {
    this.time += dt;
    for (const s of this.ambientSparks) {
      s.y -= s.speed * dt;
      if (s.y < -0.02) {
        s.y = 1.02;
        s.x = Math.random();
      }
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
    if (this.screenFlash.alpha > 0) {
      this.screenFlash.alpha = Math.max(0, this.screenFlash.alpha - dt * 1.4);
    }
    if (this.transitionAlpha > 0) {
      this.transitionAlpha = Math.max(0, this.transitionAlpha - dt * 2.1);
    }
  }

  renderBackground() {
    const ctx = this.ctx;
    const { width, height } = this;

    const grad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.45,
      Math.min(width, height) * 0.08,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.72
    );
    grad.addColorStop(0, '#0d264d');
    grad.addColorStop(0.55, '#07152b');
    grad.addColorStop(1, '#030812');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Subtle energy conduit lines
    ctx.save();
    ctx.strokeStyle = 'rgba(72, 229, 255, 0.055)';
    ctx.lineWidth = 1;
    const step = 48;
    for (let x = 0; x < width; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 0; y < height; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    ctx.restore();

    if (this.animationsEnabled) {
      ctx.save();
      for (const s of this.ambientSparks) {
        ctx.fillStyle = `rgba(195, 244, 255, ${s.alpha})`;
        ctx.beginPath();
        ctx.arc(s.x * width, s.y * height, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  renderBoardFrame() {
    const ctx = this.ctx;
    const { originX, originY, boardPxW, boardPxH } = this.layout;
    const pad = 14;

    ctx.save();
    ctx.fillStyle = 'rgba(6, 19, 40, 0.82)';
    ctx.strokeStyle = 'rgba(72, 229, 255, 0.36)';
    ctx.lineWidth = 2;
    this.roundRect(ctx, originX - pad, originY - pad, boardPxW + pad * 2, boardPxH + pad * 2, 14);
    ctx.fill();
    ctx.stroke();

    // Corner cryo-brackets
    ctx.strokeStyle = '#48e5ff';
    ctx.lineWidth = 3;
    const b = 18;
    const corners = [
      [originX - pad, originY - pad, 1, 1],
      [originX + boardPxW + pad, originY - pad, -1, 1],
      [originX - pad, originY + boardPxH + pad, 1, -1],
      [originX + boardPxW + pad, originY + boardPxH + pad, -1, -1],
    ];
    for (const [cx, cy, dx, dy] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx, cy + dy * b);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + dx * b, cy);
      ctx.stroke();
    }
    ctx.restore();
  }

  renderParticles() {
    const ctx = this.ctx;
    ctx.save();
    for (const p of this.particles) {
      const a = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * a + 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  renderFlash() {
    if (this.screenFlash.alpha <= 0.005 || !this.screenFlash.color) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = this.screenFlash.alpha;
    ctx.fillStyle = this.screenFlash.color;
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.restore();
  }

  render(drawCallback, gridWidth = 6, gridHeight = 6) {
    this.resize();
    this.computeGridLayout(gridWidth, gridHeight);
    this.renderBackground();
    this.renderBoardFrame();
    if (typeof drawCallback === 'function') {
      drawCallback(this.ctx, this);
    }
    this.renderParticles();
    this.renderFlash();
    if (this.transitionAlpha > 0.01) {
      this.ctx.save();
      this.ctx.globalAlpha = this.transitionAlpha;
      this.ctx.fillStyle = '#040914';
      this.ctx.fillRect(0, 0, this.width, this.height);
      this.ctx.restore();
    }
  }

  roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }
}
