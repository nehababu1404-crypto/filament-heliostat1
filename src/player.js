/**
 * Player Boundary Wheel Entity for Filament Heliostat.
 */

export class PlayerWheel {
  constructor(x = 0, y = 0) {
    this.x = x;
    this.y = y;
    this.visualX = x;
    this.visualY = y;
    this.rotation = 0;
    this.invalidFlash = 0;
    this.shakeOffset = 0;
    this.tracing = true;
  }

  reset(x, y, tracing = true) {
    this.x = x;
    this.y = y;
    this.visualX = x;
    this.visualY = y;
    this.invalidFlash = 0;
    this.shakeOffset = 0;
    this.tracing = tracing;
  }

  moveTo(x, y) {
    this.x = x;
    this.y = y;
  }

  triggerInvalidFeedback() {
    this.invalidFlash = 0.45;
  }

  update(dt) {
    const lerpSpeed = Math.min(1, dt * 16);
    this.visualX += (this.x - this.visualX) * lerpSpeed;
    this.visualY += (this.y - this.visualY) * lerpSpeed;
    this.rotation += dt * (this.tracing ? 2.4 : 1.0);

    if (this.invalidFlash > 0) {
      this.invalidFlash = Math.max(0, this.invalidFlash - dt);
      this.shakeOffset = Math.sin(this.invalidFlash * 48) * 5;
    } else {
      this.shakeOffset = 0;
    }
  }

  render(ctx, renderer) {
    const pos = renderer.vertexToScreen(this.visualX, this.visualY);
    const px = pos.x + this.shakeOffset;
    const py = pos.y;
    const r = Math.max(11, Math.min(18, renderer.layout.cellSize * 0.25));
    const isError = this.invalidFlash > 0.02;
    const mainColor = isError ? '#ff4f73' : this.tracing ? '#48e5ff' : '#9ed4ff';

    ctx.save();
    ctx.translate(px, py);

    // Outer ambient glow
    const glow = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 2.1);
    glow.addColorStop(0, isError ? 'rgba(255, 79, 115, 0.5)' : 'rgba(72, 229, 255, 0.45)');
    glow.addColorStop(1, 'rgba(72, 229, 255, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, r * 2.1, 0, Math.PI * 2);
    ctx.fill();

    // Rotating spokes ring
    ctx.save();
    ctx.rotate(this.rotation);
    ctx.strokeStyle = mainColor;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const a = (Math.PI / 2) * i;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (r * 0.45), Math.sin(a) * (r * 0.45));
      ctx.lineTo(Math.cos(a) * (r * 1.18), Math.sin(a) * (r * 1.18));
      ctx.stroke();
    }
    ctx.restore();

    // Core wheel hub
    ctx.fillStyle = '#07172f';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.58, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = isError ? '#ff8aa3' : '#ffffff';
    ctx.shadowColor = mainColor;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}
