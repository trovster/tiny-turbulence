export interface Best { time: number; stars: boolean[] }
export type Steering = 'buttons' | 'stick'

/** What a game remembers on this device. */
export class Store {
  private name: string
  constructor(name: string) { this.name = name }
  read<T>(key: string, fallback: T, valid: (v: T) => boolean): T {
    try {
      const v = localStorage.getItem(`${this.name}:${key}`), value = v === null ? fallback : JSON.parse(v) as T
      return valid(value) ? value : fallback
    } catch { return fallback }
  }
  write(key: string, value: unknown) { try { localStorage.setItem(`${this.name}:${key}`, JSON.stringify(value)) } catch { /* private mode or full: nothing to save to */ } }
  best(id: string) { return this.read<Best | null>(`best:${id}`, null, v => v === null || Number.isFinite(v?.time) && Array.isArray(v.stars) && v.stars.length === 3) }
  /** Records a finish: the fastest time, and every star ever earned. Returns the new best, and whether the time was a record. */
  save(id: string, time: number, stars: boolean[]) {
    const old = this.best(id), best = { time: Math.min(old?.time ?? Infinity, time), stars: stars.map((s, i) => s || !!old?.stars[i]) }
    this.write(`best:${id}`, best)
    return { best, record: !!old && time < old.time }
  }
  get muted() { return this.read('muted', false, v => typeof v === 'boolean') }
  set muted(on: boolean) { this.write('muted', on) }
  get steering() { return this.read<Steering>('steering', 'buttons', v => v === 'buttons' || v === 'stick') }
  set steering(s: Steering) { this.write('steering', s) }
}
