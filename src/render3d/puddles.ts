import type { ReadonlyWorld } from '../render/readonly-world';
import * as THREE from 'three';
import { PUDDLES } from '../config/tuning-more/world-overview-puddles';
import { puddleFill } from '../render/puddles';

/**
 * R0137 (WORLD-71): the Grove's rain puddles in Full 3D. One merged mesh of flat discs (one
 * draw call, 3 × 20 triangles) laid just above the meadow, shown only while it rains at home
 * and scaled by how full they are. `heightAt` lifts each to the ground under it.
 *
 * Visual pass: shader-driven soft shorelines, wet rim + sky glint, and animated raindrop
 * ripples (paused under reduced motion) so puddles blend naturally into the grass.
 */
const PUDDLE_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec2 vWorldXZ;
  #include <fog_pars_vertex>
  void main() {
    vUv = uv;
    vec4 world = modelMatrix * vec4( position, 1.0 );
    vWorldXZ = world.xz;
    vec4 mvPosition = viewMatrix * world;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const PUDDLE_FRAG = /* glsl */ `
  uniform float uFill;
  uniform float uTime;
  uniform float uLight;
  uniform vec3 uRim;
  uniform vec3 uInner;
  uniform vec3 uGlint;
  varying vec2 vUv;
  varying vec2 vWorldXZ;
  #include <common>
  #include <fog_pars_fragment>
  void main() {
    vec2 p = ( vUv - 0.5 ) * 2.0;
    float r = length( p );
    float angle = atan( p.y, p.x );
    float phase = vWorldXZ.x * 0.73 + vWorldXZ.y * 1.19;
    float wobble = sin( angle * 3.0 + phase ) * 0.06 + cos( angle * 5.0 - phase * 1.3 ) * 0.04;
    float edgeR = r + wobble;
    float alpha = ( 1.0 - smoothstep( 0.72, 1.0, edgeR ) ) * ( 0.42 + uFill * 0.36 );
    if ( alpha < 0.004 ) discard;

    // Darker wet rim transitioning into brighter sky-tinted pool + soft upper-left glint.
    vec3 col = mix( uRim, uInner, 1.0 - smoothstep( 0.38, 0.86, edgeR ) );
    float skyGlint = smoothstep( 0.25, 0.85, dot( p, vec2( -0.5, -0.6 ) ) ) * ( 1.0 - smoothstep( 0.3, 0.75, r ) );
    col = mix( col, uGlint, skyGlint * 0.45 );

    // Expanding raindrop ripples (static when uTime == 0 under reduced motion).
    if ( uTime > 0.0 ) {
      float wave = sin( r * 20.0 - uTime * 5.0 + phase * 3.0 );
      float ring = smoothstep( 0.72, 0.96, wave ) * ( 1.0 - smoothstep( 0.15, 0.88, r ) );
      col = mix( col, uGlint, ring * 0.35 * uFill );
    }

    gl_FragColor = vec4( col * uLight, alpha );
    #include <fog_fragment>
  }
`;

export class GrovePuddles {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.ShaderMaterial;

  constructor(parent: THREE.Object3D, heightAt: (x: number, z: number) => number) {
    const parts: THREE.BufferGeometry[] = [];
    for (const p of PUDDLES.spots) {
      const g = new THREE.CircleGeometry(PUDDLES.radius, 20);
      g.rotateX(-Math.PI / 2);
      g.scale(1, 1, 0.75);
      g.translate(p.x, heightAt(p.x, p.z) + 0.04, p.z);
      parts.push(g);
    }
    const geo = new THREE.BufferGeometry();
    const pos: number[] = [];
    const uvs: number[] = [];
    const idx: number[] = [];
    let base = 0;
    for (const g of parts) {
      const a = g.attributes.position!;
      const u = g.attributes.uv!;
      for (let i = 0; i < a.count; i++) {
        pos.push(a.getX(i), a.getY(i), a.getZ(i));
        uvs.push(u.getX(i), u.getY(i));
      }
      for (const i of g.index!.array) idx.push(base + i);
      base += a.count;
      g.dispose();
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
        uFill: { value: 0 },
        uTime: { value: 0 },
        uLight: { value: 1 },
        uRim: { value: new THREE.Color('#5f86b4') },
        uInner: { value: new THREE.Color('#8fb4dc') },
        uGlint: { value: new THREE.Color('#e8f2ff') },
      },
      vertexShader: PUDDLE_VERT,
      fragmentShader: PUDDLE_FRAG,
      transparent: true,
      depthWrite: false,
      fog: true,
    });
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.renderOrder = 2;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.name = 'grove-puddles';
    parent.add(this.mesh);
  }

  update(world: ReadonlyWorld, t = 0, calm = false, light = 1): void {
    const fill = puddleFill(world);
    this.mesh.visible = fill > 0;
    if (fill > 0) {
      this.material.uniforms.uFill!.value = fill;
      this.material.uniforms.uTime!.value = calm || !Number.isFinite(t) ? 0 : t;
      this.material.uniforms.uLight!.value = Number.isFinite(light) ? light : 1;
    }
  }
}
