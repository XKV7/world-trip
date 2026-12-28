import * as THREE from 'three';
import type { Throw } from '../engine/types';
import { type DiceTrack, handPose, initPhysics, planThrow, poseAt, STEP } from './dicePhysics';
import { dieGeometry } from './models';
import type { Timeline } from './timeline';

const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);

export class DiceView {
  readonly mesh: THREE.InstancedMesh;
  private m = new THREE.Matrix4();
  private p = new THREE.Vector3();
  private q = new THREE.Quaternion();
  private one = new THREE.Vector3(1, 1, 1);
  private held = 0;
  private t = 0;
  private track: DiceTrack | null = null;
  /** 지금 화면에 보이는 눈 (검사용) */
  shown: number[] = [];

  constructor(material: THREE.Material, private tl: Timeline) {
    this.mesh = new THREE.InstancedMesh(dieGeometry(), material, 4);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.hide();
  }
  hide(): void {
    this.held = 0;
    this.track = null;
    for (let i = 0; i < 4; i++) this.mesh.setMatrixAt(i, HIDE);
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  /** 손에 쥐고 흔들기 */
  hold(n: number): void {
    this.hide();
    this.held = n;
    this.t = 0;
  }
  get holding(): boolean { return this.held > 0; }

  async roll(dice: readonly number[], th: Throw): Promise<void> {
    await initPhysics();
    const track = planThrow(dice, th);
    this.hide();
    this.track = track;
    this.shown = dice.slice();
    await this.tl.tween(track.frames * STEP * 1000 * 0.85, (k) => { if (this.track === track) this.pose(track, k * (track.frames - 1)); });
  }
  /** 고르지 않은 주사위를 치운다 */
  drop(i: number): void {
    this.mesh.setMatrixAt(i, HIDE);
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  private pose(t: DiceTrack, f: number): void {
    for (let i = 0; i < 4; i++) {
      if (i >= t.count) { this.mesh.setMatrixAt(i, HIDE); continue; }
      poseAt(t, f, i, this.p, this.q);
      this.mesh.setMatrixAt(i, this.m.compose(this.p, this.q, this.one));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  /** 주사위가 멈춘 자리의 가운데 */
  center(out: THREE.Vector3): THREE.Vector3 {
    out.set(0, 1, 0);
    if (!this.track) return out;
    let x = 0;
    let z = 0;
    for (let i = 0; i < this.track.count; i++) {
      poseAt(this.track, 1e9, i, this.p, this.q);
      x += this.p.x;
      z += this.p.z;
    }
    return out.set(x / this.track.count, 1, z / this.track.count);
  }
  update(dt: number): void {
    if (!this.held) return;
    this.t += dt;
    for (let i = 0; i < 4; i++) {
      if (i >= this.held) { this.mesh.setMatrixAt(i, HIDE); continue; }
      const [x, y, z] = handPose(i, this.held);
      const a = this.t * 17 + i * 1.9;
      this.p.set(x + Math.sin(a) * 0.22, y + Math.sin(a * 1.31) * 0.3, z + Math.cos(a * 0.83) * 0.18);
      this.q.setFromEuler(new THREE.Euler(this.t * 5 + i, this.t * 6.3 + i * 2, this.t * 4.1));
      this.mesh.setMatrixAt(i, this.m.compose(this.p, this.q, this.one));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
