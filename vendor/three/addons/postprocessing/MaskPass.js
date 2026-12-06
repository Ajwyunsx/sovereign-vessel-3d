import { Pass } from './Pass.js';

export class MaskPass extends Pass {
  constructor(scene, camera) {
    super();
    this.scene = scene;
    this.camera = camera;
    this.clear = true;
    this.needsSwap = false;
    this.inverse = false;
  }
  render() {}
}

export class ClearMaskPass extends Pass {
  constructor() {
    super();
    this.needsSwap = false;
  }
  render() {}
}
