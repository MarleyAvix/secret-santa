import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { drawAssignments } from '../src/server/draw.js';

describe('tirage au sort', () => {
  it('refuse moins de 3 participants', () => {
    assert.throws(() => drawAssignments(['a', 'b']));
    assert.throws(() => drawAssignments([]));
  });

  it('personne ne tombe sur soi-même et chaque destinataire est unique', () => {
    for (const size of [3, 4, 5, 8, 12, 30, 80]) {
      const ids = Array.from({ length: size }, (_, i) => `participant-${i}`);
      for (let run = 0; run < 200; run += 1) {
        const assignments = drawAssignments(ids);
        assert.equal(assignments.size, size);
        const receivers = new Set<string>();
        for (const [giver, receiver] of assignments) {
          assert.notEqual(giver, receiver, `auto-tirage pour ${giver} (taille ${size})`);
          assert.ok(ids.includes(receiver));
          receivers.add(receiver);
        }
        assert.equal(receivers.size, size, `destinataires en double (taille ${size})`);
      }
    }
  });

  it('avec 3 participants, le tirage forme un cycle complet', () => {
    for (let run = 0; run < 100; run += 1) {
      const assignments = drawAssignments(['a', 'b', 'c']);
      // Pas de paire réciproque possible à 3 : si a offre à b, b offre à c.
      for (const [giver, receiver] of assignments) {
        assert.notEqual(assignments.get(receiver), giver);
      }
    }
  });
});
