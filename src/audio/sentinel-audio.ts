// ─── Sentinel Audio System ─────────────────────────────────────────────────
// Web Audio API–based alert sounds. No external audio files required.
// Singleton class with three distinct audio signatures for different alert levels.

export class SentinelAudio {
  private ctx: AudioContext | null = null
  private enabled = true

  private getCtx(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext()
    }
    return this.ctx
  }

  /** Ensure AudioContext is resumed after a user gesture. */
  async ensureResumed(): Promise<void> {
    const ctx = this.getCtx()
    if (ctx.state === "suspended") {
      await ctx.resume()
    }
  }

  // ─── Critical Alert — 3 descending beeps (880 → 660 → 440 Hz) ─────────

  playCritical(): void {
    if (!this.enabled) return
    const ctx = this.getCtx()
    if (ctx.state === "suspended") {
      void ctx.resume().then(() => this._playCritical(ctx))
      return
    }
    this._playCritical(ctx)
  }

  private _playCritical(ctx: AudioContext): void {
    const frequencies = [880, 660, 440]
    frequencies.forEach((freq, i) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.frequency.value = freq
      osc.type = "sine"
      const t = ctx.currentTime + i * 0.18
      gain.gain.setValueAtTime(0.3, t)
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.15)
      osc.start(t)
      osc.stop(t + 0.15)
    })
  }

  // ─── High Alert — single 660 Hz ping ───────────────────────────────────

  playHigh(): void {
    if (!this.enabled) return
    const ctx = this.getCtx()
    if (ctx.state === "suspended") {
      void ctx.resume().then(() => this._playHigh(ctx))
      return
    }
    this._playHigh(ctx)
  }

  private _playHigh(ctx: AudioContext): void {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.frequency.value = 660
    osc.type = "sine"
    gain.gain.setValueAtTime(0.2, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3)
    osc.start()
    osc.stop(ctx.currentTime + 0.3)
  }

  // ─── Reappearance — 3 ascending triangle notes (440 → 554 → 659 Hz) ───

  playReappearance(): void {
    if (!this.enabled) return
    const ctx = this.getCtx()
    if (ctx.state === "suspended") {
      void ctx.resume().then(() => this._playReappearance(ctx))
      return
    }
    this._playReappearance(ctx)
  }

  private _playReappearance(ctx: AudioContext): void {
    const frequencies = [440, 554, 659]
    frequencies.forEach((freq, i) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.frequency.value = freq
      osc.type = "triangle"
      const t = ctx.currentTime + i * 0.12
      gain.gain.setValueAtTime(0.15, t)
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2)
      osc.start(t)
      osc.stop(t + 0.2)
    })
  }

  // ─── Controls ──────────────────────────────────────────────────────────

  setEnabled(enabled: boolean): void {
    this.enabled = enabled
  }

  toggle(): void {
    this.enabled = !this.enabled
  }

  isEnabled(): boolean {
    return this.enabled
  }
}

/** Global singleton — import and use directly. */
export const sentinelAudio = new SentinelAudio()
