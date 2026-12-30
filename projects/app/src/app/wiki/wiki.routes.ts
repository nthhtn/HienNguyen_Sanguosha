import { inject } from '@angular/core';
import { Route, Router, Routes } from '@angular/router';
import { customRulesOffered, firstOtherRulesEntry, identityRulesOffered, LibraryMode, otherRulesOffered, packRulesOffered } from '../library/library-mode';

// Rules pages that became sections of a bigger page, and the section each now lives in.
const MERGED_RULES_PAGES: Record<string, string> = {
  allegiance: 'setup#allegiance',
  'card-types': 'turn#card-types',
  distance: 'attack#distance',
  response: 'attack#response',
  damage: 'attack#damage',
  chains: 'judgment#chains',
};

const generals = () => import('./wiki-generals').then((m) => m.WikiGenerals);
const kingdomWarsGenerals = () => import('./wiki-kingdom-wars-generals').then((m) => m.WikiKingdomWarsGenerals);
const artSets = () => import('./wiki-art-sets').then((m) => m.WikiArtSets);
const frame = () => import('../library/library-frame').then((m) => m.LibraryFrame);
const cards = () => import('./wiki-cards').then((m) => m.WikiCards);

// Each deck (content pack) has its own set of pages inside the Library frame (mode switch and pack tabs); the deck
// and pack come from the parent route's data. The three card pages share one component, and each route names its
// category. Kingdom Wars' Generals page is its own component.
export const WIKI_ROUTES: Routes = [
  {
    path: 'identity',
    loadComponent: frame,
    data: { deck: 'identity', pack: 'identity' },
    children: [
      { path: 'generals', loadComponent: generals },
      { path: 'basic', loadComponent: cards, data: { category: 'basic' } },
      { path: 'equipment', loadComponent: cards, data: { category: 'equipment' } },
      { path: 'tools', loadComponent: cards, data: { category: 'tool' } },
    ],
  },
  {
    path: 'kingdom-wars',
    loadComponent: frame,
    data: { deck: 'kingdomWars', pack: 'kingdomWars' },
    children: [
      { path: 'generals', loadComponent: kingdomWarsGenerals },
      { path: 'basic', loadComponent: cards, data: { category: 'basic' } },
      { path: 'equipment', loadComponent: cards, data: { category: 'equipment' } },
      { path: 'tools', loadComponent: cards, data: { category: 'tool' } },
    ],
  },
  // The addresses from before the decks had their own pages, or their current
  // names, still work.
  { path: 'default/:page', redirectTo: 'identity/:page' },
  { path: 'dynasty-wars/:page', redirectTo: 'identity/:page' },
  { path: 'alternate/:page', redirectTo: 'kingdom-wars/:page' },
  { path: 'generals', redirectTo: 'identity/generals', pathMatch: 'full' },
  { path: 'basic', redirectTo: 'identity/basic', pathMatch: 'full' },
  { path: 'equipment', redirectTo: 'identity/equipment', pathMatch: 'full' },
  { path: 'tools', redirectTo: 'identity/tools', pathMatch: 'full' },
  {
    path: 'rules',
    loadComponent: () => import('./rules/rules-shell').then((m) => m.RulesShell),
    children: [
      { path: '', redirectTo: 'overview', pathMatch: 'full' },
      { path: 'overview', loadComponent: () => import('./rules/overview').then((m) => m.RulesOverview) },
      { path: 'setup', loadComponent: () => import('./rules/rules-groups').then((m) => m.RulesSetupGroup) },
      { path: 'turn', loadComponent: () => import('./rules/rules-groups').then((m) => m.RulesTurnGroup) },
      { path: 'attack', loadComponent: () => import('./rules/rules-groups').then((m) => m.RulesAttackGroup) },
      { path: 'judgment', loadComponent: () => import('./rules/rules-groups').then((m) => m.RulesJudgmentGroup) },
      { path: 'strategic-advantage', canActivate: [packRulesOffered('strategicAdvantage')], loadComponent: () => import('./rules/strategic-advantage').then((m) => m.RulesStrategicAdvantage) },
      { path: 'formation', canActivate: [packRulesOffered('formation')], loadComponent: () => import('./rules/formation').then((m) => m.RulesFormation) },
      { path: 'glossary', loadComponent: () => import('./rules/glossary').then((m) => m.RulesGlossary) },
      // Identity's Rules pages: its own Overview, Setup and Winning, and the shared Turn, Attack, Judgment and Glossary.
      // Only while the Library offers Identity: otherwise the guard sends the address to the Guozhan Overview.
      {
        path: 'identity',
        canActivate: [identityRulesOffered],
        children: [
          { path: '', redirectTo: 'overview', pathMatch: 'full' },
          { path: 'overview', loadComponent: () => import('./rules/identity/overview').then((m) => m.RulesIdentityOverview) },
          { path: 'setup', loadComponent: () => import('./rules/identity/setup').then((m) => m.RulesIdentitySetup) },
          { path: 'winning', loadComponent: () => import('./rules/identity/winning').then((m) => m.RulesIdentityWinning) },
          { path: 'lord-skills', loadComponent: () => import('./rules/identity/lord-skills').then((m) => m.RulesIdentityLordSkills) },
          // The Landlord page moved out of Identity: its old address goes to the Landlord Overview (the guard there sends it on where the build lacks Landlord).
          { path: 'landlord', pathMatch: 'full', redirectTo: () => inject(Router).parseUrl('/wiki/rules/other/landlord') },
          { path: 'turn', loadComponent: () => import('./rules/rules-groups').then((m) => m.RulesTurnGroup) },
          { path: 'attack', loadComponent: () => import('./rules/rules-groups').then((m) => m.RulesAttackGroup) },
          { path: 'judgment', loadComponent: () => import('./rules/rules-groups').then((m) => m.RulesJudgmentGroup) },
          { path: 'glossary', loadComponent: () => import('./rules/glossary').then((m) => m.RulesGlossary) },
        ],
      },
      // The Other Modes tab: one entry per custom mode, each a page of how it differs from Identity. The bare address opens the first
      // mode this build offers; where it offers none, the guard sends the address to the Identity Overview.
      {
        path: 'other',
        canActivate: [otherRulesOffered],
        children: [
          { path: '', pathMatch: 'full', redirectTo: () => inject(Router).parseUrl(firstOtherRulesEntry()) },
          { path: 'landlord', canActivate: [customRulesOffered('landlord')], loadComponent: () => import('./rules/other/landlord').then((m) => m.RulesOtherLandlord) },
          { path: 'hulao-gate', canActivate: [customRulesOffered('hulao-gate')], loadComponent: () => import('./rules/other/hulao-gate').then((m) => m.RulesOtherHulaoGate) },
        ],
      },
      // The pages that were folded into another keep their addresses: each goes to its section.
      ...Object.entries(MERGED_RULES_PAGES).map(([path, target]): Route => ({ path, pathMatch: 'full', redirectTo: () => inject(Router).parseUrl(`/wiki/rules/${target}`) })),
    ],
  },
  { path: 'art-sets', loadComponent: artSets },
  // The bare address opens the Generals of the remembered mode's pack.
  { path: '', pathMatch: 'full', redirectTo: () => inject(Router).parseUrl(inject(LibraryMode).link('generals')) },
];
