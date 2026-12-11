import { inject, InjectionToken } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { DEV_FEATURES } from './dev/dev-routes';
import { AUTO_PASS_WINDOWS, type AutoPassWindow } from './game-board/auto-pass-window';

export interface FeatureFlags {
  // Offline play (Setup and Game against bots on this device).
  playOffline: boolean;
  // The playback settings menu.
  playbackSettings: boolean;
  // The phone board for the installed app (and the hint that sends a phone browser to install it). On everywhere; kept
  // as a switch so it can be turned off in one line.
  phoneBoard: boolean;
  // The Tutorial: lessons on the real board against scripted bots. It runs on this device but is not offline play, so it
  // is on in production while Setup and Play vs Bots are not.
  tutorial: boolean;
  // Auto-pass: the response windows whose popup is skipped (the app passes for the seat) when it has nothing to answer
  // with. On for AUTO_PASS_WINDOWS (Sha, Hail of Arrows, Barbarians, Duel); an empty list opens every window, as before. A code constant for now: see
  // docs/deferrals.md, "Experiment flags are code constants, not feature toggles".
  autoPassWindows: readonly AutoPassWindow[];
  // The Blaze card the target showed is also shown in the "discard a card of the same suit" popup. On everywhere; kept as a switch
  // so it can be turned off in one line (see docs/deferrals.md, "Experiment flags are code constants, not feature toggles").
  showBlazeCard: boolean;
  // The action sequence log in the middle of the board: the step lines on the large board and the newest line on the phone board.
  // Off for now; kept as a switch so it can be turned back on in one line (see docs/deferrals.md, "Experiment flags are code constants, not feature toggles").
  sequenceLog: boolean;
  // Identity mode: the Identity deck can be chosen on the local Setup screen (and plays Identity). Test-only for now; the
  // online dialogs keep it disabled until Stage 4.
  identity: boolean;
  // A production build: the Library offers only the modes and content packs whose registration is production.
  productionContent: boolean;
}

// Test-only features (offline play, the playback settings and Identity mode) follow DEV_FEATURES (file-replaced in production builds); the phone board and the Tutorial are on in both.
export function featureFlagsFor(dev: boolean): FeatureFlags {
  return { playOffline: dev, playbackSettings: dev, phoneBoard: true, tutorial: true, autoPassWindows: AUTO_PASS_WINDOWS, showBlazeCard: true, sequenceLog: false, identity: dev, productionContent: !dev };
}

export const FEATURE_FLAGS = new InjectionToken<FeatureFlags>('FEATURE_FLAGS', {
  providedIn: 'root',
  factory: () => featureFlagsFor(DEV_FEATURES),
});

// Sends offline-only routes to the online page when offline play is off.
export const offlineOnly: CanActivateFn = () => {
  const router = inject(Router);
  return inject(FEATURE_FLAGS).playOffline ? true : router.parseUrl('/rooms');
};

// Sends the Identity Rules pages to the Guozhan Overview when Identity mode is off (production builds).
export const identityEnabled: CanActivateFn = () => {
  const router = inject(Router);
  return inject(FEATURE_FLAGS).identity ? true : router.parseUrl('/wiki/rules/overview');
};

// Sends the Tutorial route to the online page when the Tutorial is off.
export const tutorialEnabled: CanActivateFn = () => {
  const router = inject(Router);
  return inject(FEATURE_FLAGS).tutorial ? true : router.parseUrl('/rooms');
};
