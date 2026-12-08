import { Component } from '@angular/core';

// The admin dashboard: its own app, apart from the game.
@Component({
  selector: 'adm-root',
  template: `
    <header class="bar">
      <h1>Admin</h1>
    </header>
    <main></main>
  `,
})
export class App {}
