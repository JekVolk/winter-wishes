import Phaser from 'phaser';
import './styles/main.css';
import { loadGameData } from './game/DataLoader';
import { GameSession } from './game/GameState';
import { BootScene } from './scenes/BootScene';
import { EndingScene } from './scenes/EndingScene';
import { PreloadScene } from './scenes/PreloadScene';
import { WorldScene } from './scenes/WorldScene';
import { AppUI } from './ui/AppUI';

async function bootstrap(): Promise<void> {
  const root = document.getElementById('ui-root');
  try {
    const data = await loadGameData('./data');
    const session = new GameSession(data, true);
    let game: Phaser.Game | null = null;

    const launchGame = (continueSave: boolean) => {
      if (!continueSave) {
        session.resetProgress();
      }
      if (game) {
        game.destroy(true);
        game = null;
      }
      game = new Phaser.Game({
        type: Phaser.AUTO,
        parent: 'game-container',
        backgroundColor: '#101c2e',
        pixelArt: false,
        antialias: true,
        scale: {
          mode: Phaser.Scale.RESIZE,
          autoCenter: Phaser.Scale.CENTER_BOTH,
          width: window.innerWidth,
          height: window.innerHeight,
        },
        scene: [BootScene, PreloadScene, WorldScene, EndingScene],
      });
      game.registry.set('session', session);
    };

    new AppUI(session, launchGame);
  } catch (err) {
    if (root) {
      root.innerHTML = `<div class="title-screen pointer-auto"><div class="title-card">
        <h2 class="title-main" style="font-size:24px">Ой, снігова завірюха!</h2>
        <p class="title-sub">Не вдалося завантажити дані гри: ${String(err)}</p>
      </div></div>`;
    }
  }
}

void bootstrap();
