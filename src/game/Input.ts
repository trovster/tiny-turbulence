import type { Drive } from './Plane'
import { angle, clamp } from './Space'

export type Control = 'left' | 'right' | 'throttle' | 'brake' | 'descend' | 'horn' | 'reset' | 'pause' | 'mute' | 'lights'
const KEYS: Record<string, Control> = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'throttle', KeyW: 'throttle', ArrowDown: 'brake', KeyS: 'brake',
  Space: 'descend', KeyH: 'horn', KeyR: 'reset', KeyP: 'pause', Escape: 'pause', KeyM: 'mute', KeyL: 'lights',
}

/** Thumbstick: push the way you want to go, and the plane turns itself round to it. x and z are the push on the map, up to 1 long. */
export function stickSteer(x: number, z: number, yaw: number) {
  const push = Math.min(1, Math.hypot(x, z))
  return push < 0.18 ? 0 : clamp(-angle(Math.atan2(x, z) - yaw) * 1.8, -1, 1) * push
}

/** Keys and pointers are separate sources, so releasing one finger never releases another. */
export class Input implements Drive {
  private held = new Map<Control, Set<string>>()
  private actions = new Set<Control>()
  private controller = new AbortController()
  /** Thumbstick position, or undefined while nobody is touching it. */
  stick?: { x: number; z: number }
  steer = 0; throttle = 0; brake = 0; descend = false; horn = false

  constructor(listen = true) {
    if (!listen) return
    const options = { signal: this.controller.signal }
    addEventListener('keydown', e => {
      const c = KEYS[e.code]
      if (!c || e.metaKey || e.ctrlKey || e.altKey || e.target instanceof HTMLInputElement || e.code === 'Space' && e.target instanceof HTMLButtonElement && e.target.matches(':focus-visible')) return
      e.preventDefault()
      if (!e.repeat) this.press(c, 'key:' + e.code)
    }, options)
    addEventListener('keyup', e => { const c = KEYS[e.code]; if (c) this.release(c, 'key:' + e.code) }, options)
    addEventListener('blur', () => this.clear(), options)
    document.addEventListener('visibilitychange', () => document.hidden && this.clear(), options)
  }
  /** A group of pads: a finger that slides from one to the next presses that instead. */
  bind(group: HTMLElement) {
    const pads = [...group.querySelectorAll<HTMLElement>('[data-control]')], { signal } = this.controller
    const hold = (e: PointerEvent, on: boolean) => {
      const far = (el: HTMLElement) => { const r = el.getBoundingClientRect(); return Math.hypot(Math.max(r.left - e.clientX, 0, e.clientX - r.right), Math.max(r.top - e.clientY, 0, e.clientY - r.bottom)) }
      const nearest = on ? pads.reduce((a, b) => far(b) < far(a) ? b : a) : undefined
      for (const el of pads) {
        const c = el.dataset.control as Control, held = this.held.get(c)?.has('ptr:' + e.pointerId) ?? false
        if (el === nearest && !held) this.press(c, 'ptr:' + e.pointerId)
        else if (el !== nearest && held) this.release(c, 'ptr:' + e.pointerId)
        el.classList.toggle('pressed', this.isHeld(c))
      }
    }
    for (const el of pads) el.addEventListener('pointerdown', e => { e.preventDefault(); hold(e, true) }, { signal })
    group.addEventListener('pointermove', e => { if ([...this.held.values()].some(s => s.has('ptr:' + e.pointerId))) hold(e, true) }, { signal })
    for (const type of ['pointerup', 'pointercancel', 'pointerleave'] as const) group.addEventListener(type, e => hold(e, false), { signal })
  }
  /** Turns an element into a thumbstick. `.knob` is what moves. */
  bindStick(el: HTMLElement) {
    const knob = el.querySelector<HTMLElement>('.knob')!
    let id = -1
    const move = (e: PointerEvent) => {
      if (e.pointerId !== id) return
      const r = el.getBoundingClientRect(), reach = r.width * 0.36
      let x = (e.clientX - r.left - r.width / 2) / reach, z = (e.clientY - r.top - r.height / 2) / reach
      const l = Math.hypot(x, z); if (l > 1) { x /= l; z /= l }
      this.stick = { x, z }; knob.style.translate = `${x * reach}px ${z * reach}px`
    }
    const up = (e: PointerEvent) => { if (e.pointerId === id) { id = -1; this.stick = undefined; knob.style.translate = '' } }
    el.addEventListener('pointerdown', e => { e.preventDefault(); if (id >= 0) return; id = e.pointerId; el.setPointerCapture(id); move(e) })
    el.addEventListener('pointermove', move)
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) el.addEventListener(type, up)
  }
  press(c: Control, source: string) {
    if (!this.isHeld(c)) this.actions.add(c)
    let set = this.held.get(c)
    if (!set) this.held.set(c, set = new Set())
    set.add(source)
  }
  release(c: Control, source: string) { this.held.get(c)?.delete(source) }
  isHeld(c: Control) { return (this.held.get(c)?.size ?? 0) > 0 }
  consume(c: Control) { const pressed = this.actions.has(c); this.actions.delete(c); return pressed }
  clear() {
    this.held.clear(); this.actions.clear(); this.stick = undefined; this.steer = this.throttle = this.brake = 0; this.descend = this.horn = false
    if (typeof document !== 'undefined') document.querySelectorAll('.pressed').forEach(el => el.classList.remove('pressed'))
  }
  /** Call once per step. Steering eases towards the held key, and faster back to the middle. */
  update(dt: number, yaw: number) {
    this.throttle = this.isHeld('throttle') ? 1 : 0; this.brake = this.isHeld('brake') ? 1 : 0; this.descend = this.isHeld('descend'); this.horn = this.isHeld('horn')
    const { stick } = this, eager = stick ? 1.6 : 1, target = stick ? stickSteer(stick.x, stick.z, yaw) : (this.isHeld('right') ? 1 : 0) - (this.isHeld('left') ? 1 : 0)
    const rate = (target === 0 || Math.sign(target) !== Math.sign(this.steer) ? 7 : 4) * eager
    this.steer += Math.sign(target - this.steer) * Math.min(Math.abs(target - this.steer), rate * dt)
  }
  dispose() { this.controller.abort(); this.clear() }
}
