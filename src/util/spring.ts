/** Damped spring (semi-implicit Euler, sub-stepped for stability). */
export class Spring {
  value: number;
  velocity = 0;
  target: number;
  constructor(
    initial = 0,
    public stiffness = 170,
    public damping = 18,
  ) {
    this.value = initial;
    this.target = initial;
  }
  impulse(v: number) {
    this.velocity += v;
  }
  step(dt: number) {
    const n = Math.max(1, Math.ceil(dt / (1 / 120)));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      const a = this.stiffness * (this.target - this.value) - this.damping * this.velocity;
      this.velocity += a * h;
      this.value += this.velocity * h;
    }
    return this.value;
  }
}
