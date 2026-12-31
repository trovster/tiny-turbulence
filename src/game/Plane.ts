import { angle, clamp } from './Space'
import type { Point, Pose } from './Space'

/** What the pilot is doing. steer goes from −1 (left) to 1 (right); throttle and brake from 0 to 1. */
export interface Drive { steer: number; throttle: number; brake: number; descend: boolean; horn: boolean }
export const IDLE: Drive = { steer: 0, throttle: 0, brake: 0, descend: false, horn: false }

/** Speeds through the air (m/s): with the brake on or coming down, left alone, and flat out. */
export const SLOW = 15, CRUISE = 21, FAST = 30
/** How high it flies when it's left alone, and how low it can go over anything but a strip (m). */
export const HIGH = 20, SKIM = 2.6
/** Speed through the air that it needs to leave the ground (m/s). */
export const LIFT = 12.5
/** Half of its wings, and half of its length (m). */
export const SPAN = 5.3, NOSE = 4
const TURN = 1.05, GRIP = 23 // radians a second, and m/s²: together they set how hard it banks at each speed

/** The little red plane. Its speed through the air is its own, and the wind carries it along on top of that. */
export class Plane implements Pose {
  x = 0; z = 0; y = 0; yaw = 0
  /** Through the air, or along the ground once it's down (m/s). */
  v = 0
  vy = 0
  /** Banked to the right is above 0. */
  roll = 0; rollRate = 0
  pitch = 0
  grounded = true
  /** How many parcels it carries. */
  load = 0
  /** Over the ground, wind included (m/s). */
  gx = 0; gz = 0
  /** How hard it came down, in the step that it touched the ground (m/s). */
  thump = 0
  private was = { x: 0, y: 0, z: 0, yaw: 0, roll: 0, pitch: 0 }

  put({ x, z, yaw }: Pose, y = 0) {
    Object.assign(this, { x, z, yaw, y, v: y ? CRUISE : 0, vy: 0, roll: 0, rollRate: 0, pitch: 0, grounded: !y, gx: 0, gz: 0 })
    this.keep()
  }
  /** Speed over the ground (m/s), and the way it's really going. */
  get pace() { return Math.hypot(this.gx, this.gz) }
  get track() { return this.pace > 1 ? Math.atan2(this.gx, this.gz) : this.yaw }
  private keep() { const { x, y, z, yaw, roll, pitch } = this; this.was = { x, y, z, yaw, roll, pitch } }
  /** `t` of the way through the last step, for drawing. */
  between(t: number) {
    const { was } = this, mix = (a: number, b: number) => a + (b - a) * t
    return { x: mix(was.x, this.x), y: mix(was.y, this.y), z: mix(was.z, this.z), yaw: was.yaw + angle(this.yaw - was.yaw) * t, roll: mix(was.roll, this.roll), pitch: mix(was.pitch, this.pitch) }
  }

  /** strip: whether there's short grass underneath, which is the only place to land. */
  step(dt: number, input: Drive, wind: Point, strip: boolean) {
    this.keep(); this.thump = 0
    if (this.grounded) this.taxi(dt, input, wind, strip); else this.fly(dt, input, wind, strip)
    this.x += this.gx * dt; this.z += this.gz * dt; this.yaw = angle(this.yaw)
  }
  private fly(dt: number, { steer, throttle, brake, descend }: Drive, wind: Point, strip: boolean) {
    const { load } = this, aim = throttle ? FAST : brake || descend ? SLOW : CRUISE
    this.v += clamp(aim - this.v, -7 * dt, 5.5 * dt / (1 + load * 0.06))
    // It turns because it banks: faster means a steeper bank for the same turn, and parcels make it slower to answer.
    const bank = Math.atan(this.v * steer * TURN * (1 - load * 0.045) / GRIP)
    this.rollRate += ((bank - this.roll) * (20 - load * 1.4) - this.rollRate * (8.6 - load * 0.55)) * dt
    this.roll = clamp(this.roll + this.rollRate * dt, -1.35, 1.35)
    this.yaw -= Math.tan(clamp(this.roll, -1.1, 1.1)) * GRIP / Math.max(SLOW * 0.8, this.v) * dt
    const floor = strip ? 0 : SKIM, want = descend ? floor : HIGH, d = want - this.y
    const vy = d < 0 ? -Math.min(7, 1.3 - d * 0.9) : descend ? Math.min(5, d * 3) : Math.min(6.6 - load * 0.45, d * 1.4)
    this.vy += (vy - this.vy) * Math.min(1, dt * 5)
    this.y += this.vy * dt
    if (descend && this.y < floor && !strip && this.vy < 0) this.vy *= 1 - Math.min(1, dt * 12)
    this.pitch += (clamp(this.vy * 0.055, -0.35, 0.35) - this.pitch) * Math.min(1, dt * 6)
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw)
    this.gx = s * this.v + wind.x; this.gz = c * this.v + wind.z
    if (this.y > 0) return
    this.y = 0
    if (!strip) { this.vy = 2; return }
    this.thump = -this.vy; this.vy = 0; this.grounded = true
    this.v = Math.max(0, this.gx * s + this.gz * c)
  }
  private taxi(dt: number, { steer, throttle, brake }: Drive, wind: Point, strip: boolean) {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), along = wind.x * s + wind.z * c
    const push = throttle ? 6.4 * throttle / (1 + this.load * 0.07) * (strip ? 1 : 0.6) : brake ? -5.6 : -3.2, drag = strip ? 0 : this.v * 0.1
    this.v = clamp(this.v + (push - drag) * dt, 0, FAST)
    this.yaw -= steer * 1.75 * (1 - this.v / 45) * dt
    const sway = -steer * this.v * 0.012 + (strip ? 0 : Math.sin(this.x * 2.1 + this.z * 1.7) * Math.min(1, this.v / 8) * 0.09)
    this.rollRate = 0; this.roll += (sway - this.roll) * Math.min(1, dt * 9); this.pitch += (0 - this.pitch) * Math.min(1, dt * 8)
    this.gx = s * this.v; this.gz = c * this.v
    if (throttle && this.v - along > LIFT) { this.grounded = false; this.v -= along; this.vy = 2.5; this.y = 0.02 }
  }
}
