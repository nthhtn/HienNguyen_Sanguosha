import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Layout } from '../layout.service';

// The admin dashboard is for the web version: the installed app has no use for it and goes on to Play.
// A browser window in fullscreen (F11) also reports `fullscreen`, so that mode counts as the installed app only on a
// touch screen, which is where the installed app runs in fullscreen. A standalone window is always the installed app.
export const webOnly: CanActivateFn = () => {
  const layout = inject(Layout);
  const mode = layout.displayMode();
  const installedApp = mode === 'standalone' || (mode === 'fullscreen' && layout.coarsePointer());
  return installedApp ? inject(Router).parseUrl('/play') : true;
};
