import type { Routes } from '@angular/router';
import { Dashboard } from './dashboard';
import { UserPage } from './user-page';

// Relative to the app's base, /admin/: the list, and one page per user.
export const routes: Routes = [
  { path: '', pathMatch: 'full', component: Dashboard },
  { path: 'users/:id', component: UserPage },
  { path: '**', redirectTo: '' },
];
