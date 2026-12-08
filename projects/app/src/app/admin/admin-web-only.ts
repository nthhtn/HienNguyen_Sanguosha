import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Layout } from '../layout.service';

// The admin dashboard is for the web version: the installed app (fullscreen or standalone) has no use for it and goes on to Play.
export const webOnly: CanActivateFn = () => (inject(Layout).installed() ? inject(Router).parseUrl('/play') : true);
