import { Box3, Group, Mesh, Texture, Vector3 } from 'three';

/** Frees every geometry, material and texture under `root`. @param {import('three').Object3D} root */
export function disposeTree(root) {
  /** @type {Set<{ dispose: () => void }>} */
  const resources = new Set();
  root.traverse(node => {
    if (!(node instanceof Mesh)) return;
    resources.add(node.geometry);
    for (const material of [node.material].flat()) {
      resources.add(material);
      for (const value of Object.values(material)) if (value instanceof Texture) resources.add(value);
    }
    if ('dispose' in node && typeof node.dispose === 'function') node.dispose(); // InstancedMesh buffers
  });
  resources.forEach(resource => resource.dispose());
}

/**
 * Loads a .glb/.gltf (Draco supported), scales it to `height` and stands it on y = 0.
 * The loaders are split into their own chunk, so pages without a model never download them.
 * @param {string} url
 * @param {(ratio: number) => void} [onProgress]
 * @param {number} [height]
 */
export async function loadModel(url, onProgress = () => {}, height = 2.1) {
  const [{ GLTFLoader }, { DRACOLoader }] = await Promise.all([
    import('three/addons/loaders/GLTFLoader.js'),
    import('three/addons/loaders/DRACOLoader.js')
  ]);
  const draco = new DRACOLoader().setDecoderPath('/3d/draco/').setWorkerLimit(2);
  try {
    const gltf = await new GLTFLoader().setDRACOLoader(draco)
      .loadAsync(url, event => { if (event.total) onProgress(event.loaded / event.total); });
    const model = new Group().add(gltf.scene);
    const box = new Box3().setFromObject(gltf.scene);
    const size = box.getSize(new Vector3());
    const centre = box.getCenter(new Vector3());
    gltf.scene.position.sub(new Vector3(centre.x, box.min.y, centre.z));
    model.scale.setScalar(height / (size.y || 1));
    model.traverse(node => {
      if (node instanceof Mesh) node.castShadow = node.receiveShadow = true;
    });
    return model;
  } finally {
    draco.dispose();
  }
}
