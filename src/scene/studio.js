import {
  BackSide, BoxGeometry, Color, DirectionalLight, Group, Mesh, MeshBasicMaterial, MeshDepthMaterial,
  OrthographicCamera, PlaneGeometry, PMREMGenerator, Scene, ShaderMaterial, WebGLRenderTarget
} from 'three';
import { HorizontalBlurShader } from 'three/addons/shaders/HorizontalBlurShader.js';
import { VerticalBlurShader } from 'three/addons/shaders/VerticalBlurShader.js';
import { disposeTree } from './assets.js';

/**
 * Product-photography lighting: a softbox environment built in code (no HDR download)
 * plus one key light for the cast shadow.
 * @param {import('three').WebGLRenderer} renderer
 * @param {Scene} scene
 */
export function createStudio(renderer, scene) {
  const room = new Scene();
  const walls = new Mesh(new BoxGeometry(12, 8, 12), new MeshBasicMaterial({ color: '#8b9485', side: BackSide }));
  walls.position.y = 2.5;
  room.add(walls);
  /** @param {string} color @param {number} power @param {number[]} size @param {number[]} position */
  const softbox = (color, power, size, position) => {
    const panel = new Mesh(new BoxGeometry(...size), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power) }));
    panel.position.set(position[0], position[1], position[2]);
    room.add(panel);
  };
  softbox('#fff4e2', 11, [0.1, 4, 4.5], [-5.6, 3, 2]);   // warm key, camera left
  softbox('#e9f4ff', 6, [0.1, 5, 1.4], [5.6, 2.4, -1.5]); // cool strip, gives the edges a rim
  softbox('#ffffff', 7, [5, 0.1, 3.5], [0, 6.2, 0.5]);    // overhead
  softbox('#f6ffe4', 1.6, [7, 2.2, 0.1], [0, 1.4, 5.8]);  // low front fill

  const pmrem = new PMREMGenerator(renderer);
  const environment = pmrem.fromScene(room, 0.035);
  pmrem.dispose();
  disposeTree(room);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.72;

  const key = new DirectionalLight('#fff1dc', 2);
  key.position.set(-3.2, 5.4, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.radius = 5;
  key.shadow.normalBias = 0.025;
  Object.assign(key.shadow.camera, { left: -2.6, right: 2.6, top: 2.6, bottom: -2.6, near: 1, far: 14 });
  scene.add(key);

  return { dispose: () => { environment.dispose(); key.dispose(); } };
}

/**
 * Soft contact shadow: depth is rendered once from below the floor and blurred.
 * Call `update` again only if the objects on the desk move.
 */
export class ContactShadow {
  /** @param {number} size @param {number} height how far above the floor objects still darken it */
  constructor(size, height) {
    this.group = new Group();
    this.size = size;
    this.target = new WebGLRenderTarget(512, 512);
    this.scratch = new WebGLRenderTarget(512, 512);
    this.camera = new OrthographicCamera(-size / 2, size / 2, size / 2, -size / 2, 0, height);
    this.camera.rotation.x = Math.PI / 2;
    this.depth = new MeshDepthMaterial({ depthTest: false, depthWrite: false });
    this.depth.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace(
        'gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );',
        'gl_FragColor = vec4( vec3( 0.0 ), ( 1.0 - fragCoordZ ) * 1.15 );'
      );
    };
    const plane = new PlaneGeometry(size, size).rotateX(Math.PI / 2);
    this.plane = new Mesh(plane, new MeshBasicMaterial({ map: this.target.texture, color: '#16281f', opacity: 0.62, transparent: true, depthWrite: false }));
    this.plane.scale.y = -1;
    this.plane.renderOrder = 1;
    this.blurPlane = new Mesh(plane);
    this.blurPlane.visible = false;
    this.blurs = [HorizontalBlurShader, VerticalBlurShader].map(shader => new ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, h: { value: 0 }, v: { value: 0 } },
      vertexShader: shader.vertexShader,
      fragmentShader: shader.fragmentShader,
      depthTest: false
    }));
    this.group.add(this.plane, this.blurPlane, this.camera);
  }

  /** @param {import('three').WebGLRenderer} renderer @param {Scene} scene */
  update(renderer, scene) {
    const { background, overrideMaterial } = scene;
    const alpha = renderer.getClearAlpha();
    const shadows = renderer.shadowMap.enabled;
    this.plane.visible = false;
    scene.background = null;
    scene.overrideMaterial = this.depth;
    renderer.shadowMap.enabled = false;
    renderer.setClearAlpha(0);
    scene.updateMatrixWorld(true);
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(scene, this.camera);
    scene.overrideMaterial = overrideMaterial;
    for (const radius of [3.2, 1.3]) this.#blur(renderer, radius / 512);
    renderer.setRenderTarget(null);
    renderer.setClearAlpha(alpha);
    renderer.shadowMap.enabled = shadows;
    scene.background = background;
    this.plane.visible = true;
  }

  /** @param {import('three').WebGLRenderer} renderer @param {number} amount */
  #blur(renderer, amount) {
    const [horizontal, vertical] = this.blurs;
    this.blurPlane.visible = true;
    horizontal.uniforms.h.value = amount;
    horizontal.uniforms.tDiffuse.value = this.target.texture;
    this.blurPlane.material = horizontal;
    renderer.setRenderTarget(this.scratch);
    renderer.render(this.blurPlane, this.camera);
    vertical.uniforms.v.value = amount;
    vertical.uniforms.tDiffuse.value = this.scratch.texture;
    this.blurPlane.material = vertical;
    renderer.setRenderTarget(this.target);
    renderer.render(this.blurPlane, this.camera);
    this.blurPlane.visible = false;
  }

  dispose() {
    this.target.dispose();
    this.scratch.dispose();
    this.depth.dispose();
    this.blurs.forEach(material => material.dispose());
  }
}
