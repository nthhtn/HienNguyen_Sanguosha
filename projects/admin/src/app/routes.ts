import type { Routes } from '@angular/router';
import { Dashboard } from './dashboard';
import { GeneralsPage } from './generals-page';
import { ModesPage } from './modes-page';
import { UserPage } from './user-page';

// Relative to the app's base, /admin/: the user list, a page per user, and the Generals and Modes pages across all users.
export const routes: Routes = [
  { path: '', pathMatch: 'full', component: Dashboard },
  { path: 'users/:id', component: UserPage },
  { path: 'generals', component: GeneralsPage },
  { path: 'modes', component: ModesPage },
  { path: '**', redirectTo: '' },
];
