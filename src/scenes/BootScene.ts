import Phaser from 'phaser';
import { buildProceduralTextures } from '../systems/ProceduralArt';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene');
  }

  create(): void {
    buildProceduralTextures(this);
    this.scene.start('PreloadScene');
  }
}
