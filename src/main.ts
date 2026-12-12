import { MycoralGame } from './Game';

async function bootstrap(): Promise<void> {
  try {
    await document.fonts.ready;
  } catch {
    // Continue even if font readiness check fails
  }

  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
  const uiRoot = document.getElementById('ui-root');
  if (!canvas || !uiRoot) {
    throw new Error('Missing #game-canvas or #ui-root');
  }

  const game = new MycoralGame(canvas, uiRoot);
  await game.init();
}

void bootstrap();
