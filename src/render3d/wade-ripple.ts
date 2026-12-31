/**
 * R0001 (MOVE-13): soft concentric rings on the water round the Keeper's knees while it
 * wades the stream, one swell every `KEEPER_WADE.rippleMs` as the pixel view lays its
 * rings. It reads the sim and never changes it.
 */
import * as THREE from 'three';
import { KEEPER_WADE } from '../config/tuning-sim';
import { WATER_LEVEL } from './terrain';

const RIPPLE_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
  }
`;

const RIPPLE_FRAG = /* glsl */ `
  uniform float uProgress;
  uniform float uOpacity;
  uniform float uCalm;
  uniform vec3 uColor;
  varying vec2 vUv;

  void main() {
    vec2 p = ( vUv - 0.5 ) * 2.0;
    float r = length( p );
    float outerR = uCalm > 0.5 ? 0.62 : mix( 0.36, 0.90, uProgress );
    float outer = 1.0 - smoothstep( 0.03, 0.09, abs( r - outerR ) );
    float innerR = outerR * 0.64;
    float inner = ( 1.0 - smoothstep( 0.02, 0.07, abs( r - innerR ) ) ) * ( uCalm > 0.5 ? 0.35 : 0.55 );
    float alpha = clamp( outer + inner, 0.0, 1.0 ) * uOpacity;
    if ( alpha < 0.004 ) discard;
    gl_FragColor = vec4( uColor, alpha );
  }
`;

export class WadeRipple {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.ShaderMaterial;
  private startMs = -Infinity;

  constructor(parent: THREE.Object3D) {
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uProgress: { value: 0 },
        uOpacity: { value: 0 },
        uCalm: { value: 0 },
        uColor: { value: new THREE.Color('#f4fbff') },
      },
      vertexShader: RIPPLE_VERT,
      fragmentShader: RIPPLE_FRAG,
      transparent: true,
      depthWrite: false,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), this.material);
    this.mesh.rotation.x = -Math.PI / 2;
    this.mesh.visible = false;
    this.mesh.name = 'wade-ripple';
    parent.add(this.mesh);
  }

  /** `wading`: the Keeper is moving with its feet under the water this frame. */
  update(wading: boolean, x: number, z: number, nowMs: number, calm: boolean): void {
    if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(nowMs)) {
      this.mesh.visible = false;
      return;
    }
    const span = KEEPER_WADE.rippleMs * 2;
    if (wading && nowMs - this.startMs > KEEPER_WADE.rippleMs) {
      this.startMs = nowMs;
      this.mesh.position.set(x, WATER_LEVEL + 0.02, z);
    }
    const k = (nowMs - this.startMs) / span;
    if (k < 0 || k >= 1) {
      this.mesh.visible = false;
      return;
    }
    this.mesh.visible = true;
    this.material.uniforms.uProgress!.value = calm ? 0 : k;
    this.material.uniforms.uCalm!.value = calm ? 1 : 0;
    this.material.uniforms.uOpacity!.value = 0.5 * (1 - k);
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
