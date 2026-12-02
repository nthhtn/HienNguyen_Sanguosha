import { createGame, createRng, redactStateForSeat } from 'engine';
import { guozhanMode, identityMode } from 'content';
import { registry } from './testing';
import { botViewOf } from './bot-view';

const seats = ['seat-0', 'seat-1', 'seat-2', 'seat-3', 'seat-4'];

describe('botViewOf', () => {
  const modes = [
    ['Guozhan', guozhanMode],
    ['Identity', identityMode],
  ] as const;

  for (const [name, mode] of modes) {
    describe(name, () => {
      const a = createGame(mode, registry, seats, 1);
      const b = createGame(mode, registry, seats, 2);

      it('gives the same rng whatever the seed, so the seed cannot be replayed', () => {
        expect(botViewOf(a, 'seat-0').rng).toEqual(botViewOf(b, 'seat-0').rng);
        expect(botViewOf(a, 'seat-0').rng).toEqual(createRng(0));
        expect(redactStateForSeat(a, 'seat-0').rng).not.toEqual(redactStateForSeat(b, 'seat-0').rng);
      });

      it('keeps everything else as redacted, the log included', () => {
        for (const id of seats) {
          const { rng: _rng, ...rest } = botViewOf(a, id);
          const { rng: _other, ...expected } = redactStateForSeat(a, id);
          expect(rest).toEqual(expected);
        }
      });
    });
  }
});
