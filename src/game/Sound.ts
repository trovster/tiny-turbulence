const MASTER = 0.75
type Wave = OscillatorType
/** The engine's note at rest (Hz), and how far it rises. */
const IDLE = 44, RANGE = 46
export type Jingle = 'load' | 'pickup' | 'full' | 'drop' | 'done' | 'touch' | 'bump' | 'clang' | 'knock' | 'star' | 'tap' | 'chute' | 'birds' | 'pinched' | 'whoosh' | 'around' | 'wind'

/** Everything is synthesised: the engine, the wind, a creaking load, the horn, larks and one-shot effects. Never changes the game. */
export class Sound {
  private ctx: AudioContext
  private master: GainNode
  private drive: GainNode
  private noise: AudioBuffer
  private voices: { osc: OscillatorNode; scale: number }[]
  private rattle: OscillatorNode
  private engineGain: GainNode
  private engineFilter: BiquadFilterNode
  private slip: GainNode; private gale: GainNode; private galeFilter: BiquadFilterNode
  private creak: GainNode; private creakOsc: OscillatorNode
  private horn: GainNode
  private roar: GainNode
  private sources: AudioScheduledSourceNode[] = []
  private cry = 0
  private wait: Record<string, number> = {}

  /** Construct inside a tap or key press, which iOS needs before it will play sound. */
  constructor(muted: boolean, horn = [311, 392]) {
    const ctx = this.ctx = new AudioContext()
    this.master = ctx.createGain(); this.master.gain.value = muted ? 0 : MASTER; this.master.connect(ctx.destination)
    this.drive = this.gain(0, this.master)
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const data = this.noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    // A low, harmonic-rich note, clipped, with a fast clatter on its volume.
    this.engineGain = this.gain(0.1, this.drive); this.engineFilter = this.filter('lowpass', 300, 0.8, this.engineGain)
    const clip = ctx.createWaveShaper(), curve = new Float32Array(512)
    for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh((i / 255.5 - 1) * 2.6)
    clip.curve = curve
    const clatter = this.gain(0.75, clip); clip.connect(this.engineFilter)
    const voice = (scale: number, level: number, type: Wave) => ({ osc: this.oscillator(type, IDLE * scale, this.gain(level, clatter)), scale })
    this.voices = [voice(1, 0.5, 'sawtooth'), voice(2.01, 0.42, 'sawtooth'), voice(0.5, 0.5, 'triangle')]
    this.rattle = this.oscillator('sawtooth', 22, this.gain(0.3, clatter.gain))
    // Air: past the wings, the wind on the ground, and jets or tornados.
    this.slip = this.hiss('bandpass', 1500, 0.5).gain; ({ gain: this.gale, filter: this.galeFilter } = this.hiss('bandpass', 420, 1.6)); this.roar = this.hiss('lowpass', 260, 0.8).gain
    this.creak = this.gain(0, this.drive); this.creakOsc = this.oscillator('sawtooth', 60, this.filter('bandpass', 720, 6, this.creak))
    this.horn = this.gain(0, this.drive)
    const brass = this.filter('lowpass', 1800, 0.7, this.horn)
    for (const f of horn) this.oscillator('sawtooth', f, brass)
    void ctx.resume()
  }
  private gain(value: number, to: AudioNode | AudioParam) { const g = this.ctx.createGain(); g.gain.value = value; g.connect(to as AudioNode); return g }
  private filter(type: BiquadFilterType, frequency: number, q: number, to: AudioNode) { const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = frequency; f.Q.value = q; f.connect(to); return f }
  private oscillator(type: Wave, frequency: number, to: AudioNode) { const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = frequency; o.connect(to); o.start(); this.sources.push(o); return o }
  private hiss(type: BiquadFilterType, frequency: number, q: number) {
    const g = this.gain(0, this.drive), s = this.ctx.createBufferSource()
    s.buffer = this.noise; s.loop = true; const filter = this.filter(type, frequency, q, g); s.connect(filter); s.start(); this.sources.push(s)
    return { gain: g, filter }
  }
  setMuted(muted: boolean) { this.master.gain.setTargetAtTime(muted ? 0 : MASTER, this.ctx.currentTime, 0.03) }
  setActive(active: boolean) { this.drive.gain.setTargetAtTime(active ? 1 : 0, this.ctx.currentTime, 0.12); if (active) void this.ctx.resume() }
  /** All from 0 to 1. sway is how the load is leaning, wind how hard it's blowing, and roar how near a jet or a tornado is. */
  update({ speed, throttle, horn = false, sway = 0, wind = 0, roar = 0 }: { speed: number; throttle: number; horn?: boolean; sway?: number; wind?: number; roar?: number }) {
    const t = this.ctx.currentTime, set = (p: AudioParam, value: number, ease = 0.08) => p.setTargetAtTime(value, t, ease), note = IDLE + RANGE * (speed * 0.55 + throttle * 0.45)
    for (const o of this.voices) set(o.osc.frequency, note * o.scale, 0.14)
    set(this.rattle.frequency, note / 2); set(this.engineFilter.frequency, 260 + note * 5 + throttle * 420, 0.1); set(this.engineGain.gain, 0.06 + throttle * 0.05 + speed * 0.025, 0.1)
    set(this.slip.gain, speed ** 2 * 0.045); set(this.gale.gain, wind * (0.05 + Math.sin(t * 0.8) * 0.02), 0.4); set(this.galeFilter.frequency, 380 + wind * 260 + Math.sin(t * 1.3) * 120, 0.3); set(this.roar.gain, roar * 0.5, 0.15)
    set(this.creak.gain, Math.min(0.15, Math.max(0, sway - 0.35) * 0.24), 0.05); set(this.creakOsc.frequency, 42 + sway * 70)
    set(this.horn.gain, horn ? 0.11 : 0, 0.02)
    if (t > this.cry) { if (this.cry && wind < 0.6) this.lark(0.007 + Math.random() * 0.008); this.cry = t + 6 + Math.random() * 10 }
  }
  private lark(level: number) { for (let i = 0; i < 6; i++) { const f = 2400 + Math.random() * 1400; this.tone('sine', f, f * (0.8 + Math.random() * 0.5), 0.07, level, i * 0.09) } }
  private tone(type: Wave, from: number, to: number, length: number, level: number, delay = 0) {
    if (level <= 0) return // out of earshot: a ramp to nothing throws, which would drop the frame
    const t = this.ctx.currentTime + delay, o = this.ctx.createOscillator(), g = this.ctx.createGain()
    o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + length)
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(level, t + 0.008); g.gain.setValueAtTime(level, t + Math.max(0.01, length * 0.35)); g.gain.exponentialRampToValueAtTime(0.0005, t + length)
    o.connect(g).connect(this.master); o.start(t); o.stop(t + length + 0.02)
  }
  private crunch(frequency: number, length: number, level: number, delay = 0, type: BiquadFilterType = 'lowpass') {
    if (level <= 0) return
    const t = this.ctx.currentTime + delay, s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain()
    s.buffer = this.noise; f.type = type; f.frequency.value = frequency
    g.gain.setValueAtTime(level, t); g.gain.exponentialRampToValueAtTime(0.0005, t + length)
    s.connect(f).connect(g).connect(this.master); s.start(t, Math.random()); s.stop(t + length)
  }
  /** near: 0 (far away) to 1. */
  play(name: Jingle, power = 1, near = 1) {
    const t = this.ctx.currentTime
    if (t < (this.wait[name] ?? 0)) return
    this.wait[name] = t + (name === 'bump' ? 0.18 : 0.04)
    switch (name) {
      case 'load': case 'pickup': this.crunch(500, 0.14, 0.4); this.tone('sine', 120, 60, 0.18, 0.4); this.tone('triangle', 440 * 2 ** (power / 6), 660 * 2 ** (power / 6), 0.16, 0.16, 0.05); break
      case 'full': [523, 659, 784, 1047].forEach((f, i) => this.tone('triangle', f, f, 0.2, 0.17, 0.12 + i * 0.09)); break
      case 'drop': this.crunch(420, 0.12, 0.35); this.tone('sine', 150, 70, 0.14, 0.35); this.tone('triangle', 700 - power * 60, 700 - power * 60, 0.09, 0.1, 0.03); break
      case 'done': [523, 659, 784, 1047, 784, 1047].forEach((f, i) => { this.tone('triangle', f, f, i === 5 ? 0.6 : 0.17, 0.17, i * 0.12); this.tone('square', f / 2, f / 2, 0.14, 0.035, i * 0.12) }); break
      case 'touch': this.crunch(2600, 0.16, 0.12, 0, 'bandpass'); this.tone('sine', 110, 48, 0.2, 0.2 + power * 0.05); this.crunch(500, 0.5, 0.18, 0.08); break // tyres, then grass
      case 'bump': this.crunch(300, 0.2, Math.min(0.5, power * 0.08)); this.tone('sine', 105, 42, 0.24, Math.min(0.5, power * 0.08)); break
      case 'knock': this.crunch(900, 0.25, 0.3); this.tone('triangle', 520, 130, 0.4, 0.15, 0.03); break
      case 'clang': for (const [f, l] of [[330, 0.1], [831, 0.07], [1319, 0.05], [2100, 0.03]]) this.tone('sine', f, f * 0.985, 1.1, l); this.crunch(1400, 0.12, 0.35); this.crunch(500, 0.5, 0.3, 0.3); break // a pole, then the ground
      case 'chute': this.crunch(700, 0.35, 0.25, 0.1, 'bandpass'); break
      case 'birds': for (let i = 0; i < 9; i++) { const f = 900 + Math.random() * 700; this.tone('sawtooth', f, f * 0.7, 0.09, 0.03 * near, i * 0.06) } this.crunch(1800, 0.5, 0.16 * near, 0, 'bandpass'); break
      case 'pinched': [660, 622, 587, 440].forEach((f, i) => this.tone('square', f, f, i === 3 ? 0.3 : 0.1, 0.05, i * 0.12)); break
      case 'whoosh': this.crunch(900, 0.8, 0.4 * power, 0, 'bandpass'); this.tone('sawtooth', 120, 520, 0.5, 0.05 * power); break
      case 'around': [440, 392].forEach((f, i) => this.tone('triangle', f, f * 0.98, 0.2, 0.12, i * 0.18)); break
      case 'wind': this.crunch(620, 1.2, 0.2, 0, 'bandpass'); [587, 784].forEach((f, i) => this.tone('triangle', f, f, 0.18, 0.1, i * 0.14)); break
      case 'star': this.tone('triangle', 784 * 2 ** (power / 5), 1175 * 2 ** (power / 5), 0.3, 0.18); break
      case 'tap': this.tone('triangle', 520, 640, 0.07, 0.09); break
    }
  }
  dispose() { for (const s of this.sources) s.stop(); void this.ctx.close() }
}
