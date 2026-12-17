import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import Database from 'better-sqlite3';
import { createApp, type AppHandle } from '../src/server/app.js';

let handle: AppHandle;
let tempDir: string;
let inviteToken: string;
let adminToken: string;
const participantTokens = new Map<string, string>();

async function call(
  method: string,
  path: string,
  body?: unknown,
): Promise<{ status: number; data: Record<string, unknown> }> {
  const response = await handle.app.request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = (await response.json()) as Record<string, unknown>;
  return { status: response.status, data };
}

before(() => {
  tempDir = mkdtempSync(join(tmpdir(), 'secret-santa-test-'));
  handle = createApp(join(tempDir, 'test.db'));
});

after(() => {
  handle.close();
  rmSync(tempDir, { recursive: true, force: true });
});

describe('parcours complet', () => {
  it('répond sur /healthz', async () => {
    const { status, data } = await call('GET', '/healthz');
    assert.equal(status, 200);
    assert.equal(data.status, 'ok');
  });

  it('crée un événement et renvoie les deux liens secrets', async () => {
    const { status, data } = await call('POST', '/api/events', {
      title: 'Secret Santa du bureau',
      organizerName: 'Camille',
      giftDate: '2027-12-17',
      budget: '20 €',
      message: 'Remise des cadeaux à la pause déjeuner.',
    });
    assert.equal(status, 201);
    inviteToken = data.inviteToken as string;
    adminToken = data.adminToken as string;
    assert.ok(inviteToken.length >= 32);
    assert.ok(adminToken.length >= 32);
    assert.notEqual(inviteToken, adminToken);
    assert.equal(
      (data.event as { organizerSeesAssignments: boolean }).organizerSeesAssignments,
      false,
      'le mode full anonyme est le défaut',
    );
  });

  it('refuse un token invalide sans rien révéler', async () => {
    for (const path of [
      '/api/events/token-invalide',
      '/api/admin/token-invalide',
      '/api/me/token-invalide',
    ]) {
      const { status, data } = await call('GET', path);
      assert.equal(status, 404, path);
      assert.ok(typeof data.error === 'string');
    }
  });

  it('inscrit des participants avec nom et prénom seulement', async () => {
    const people = [
      ['Léa', 'Martin', 'Un livre de cuisine'],
      ['Hugo', 'Bernard', ''],
      ['Chloé', 'Dubois', 'Des chaussettes en laine'],
      ['Louis', 'Petit', ''],
      ['Emma', 'Leroy', 'Un mug'],
    ] as const;
    for (const [firstName, lastName, wish] of people) {
      const { status, data } = await call(
        'POST',
        `/api/events/${inviteToken}/participants`,
        { firstName, lastName, wish },
      );
      assert.equal(status, 201, `${firstName} ${lastName}`);
      participantTokens.set(firstName, data.participantToken as string);
    }

    const { data } = await call('GET', `/api/events/${inviteToken}`);
    assert.equal(data.participantCount, 5);
  });

  it('refuse un doublon malgré la casse et les accents', async () => {
    const { status } = await call('POST', `/api/events/${inviteToken}/participants`, {
      firstName: 'lea',
      lastName: 'MARTIN',
    });
    assert.equal(status, 409);
  });

  it('avant le tirage, la page personnelle ne révèle personne', async () => {
    const token = participantTokens.get('Léa');
    const { status, data } = await call('GET', `/api/me/${token}`);
    assert.equal(status, 200);
    assert.equal(data.receiver, null);
    assert.equal(
      (data.participant as { stayAnonymous: boolean }).stayAnonymous,
      true,
      'l’anonymat du donneur est coché par défaut',
    );
    assert.deepEqual(data.receivedGift, { given: false, giver: null });
  });

  it('permet de modifier son idée de cadeau avant le tirage', async () => {
    const token = participantTokens.get('Hugo');
    const { status, data } = await call('PATCH', `/api/me/${token}`, {
      wish: 'Un jeu de société',
    });
    assert.equal(status, 200);
    assert.equal(data.wish, 'Un jeu de société');
  });

  it('lance le tirage depuis l’administration', async () => {
    const { status, data } = await call('POST', `/api/admin/${adminToken}/draw`);
    assert.equal(status, 200);
    assert.equal(data.drawn, true);
    assert.equal(data.participantCount, 5);
  });

  it('chaque participant voit uniquement sa propre attribution', async () => {
    const receivers = new Set<string>();
    for (const [firstName, token] of participantTokens) {
      const { status, data } = await call('GET', `/api/me/${token}`);
      assert.equal(status, 200);
      const receiver = data.receiver as { firstName: string; lastName: string } | null;
      assert.ok(receiver, `${firstName} doit avoir un destinataire`);
      assert.notEqual(receiver.firstName, firstName, 'pas d’auto-tirage');
      receivers.add(`${receiver.firstName} ${receiver.lastName}`);
      // Aucune autre attribution ne doit apparaître dans la réponse.
      const serialized = JSON.stringify(data);
      assert.ok(!serialized.includes('receiverId'));
    }
    assert.equal(receivers.size, 5, 'chaque personne reçoit exactement une fois');
  });

  it('l’administration ne reçoit ni attribution ni idée de cadeau', async () => {
    const { status, data } = await call('GET', `/api/admin/${adminToken}`);
    assert.equal(status, 200);
    const serialized = JSON.stringify(data);
    assert.ok(!serialized.includes('receiver'));
    // L'idée de cadeau n'est visible que par la personne qui a tiré le
    // participant, comme promis à l'inscription : ni le champ ni son
    // contenu ne doivent apparaître dans le payload admin.
    assert.ok(!serialized.includes('wish'));
    for (const wish of [
      'Un livre de cuisine',
      'Des chaussettes en laine',
      'Un mug',
      'Un jeu de société',
    ]) {
      assert.ok(!serialized.includes(wish), `l’idée « ${wish} » ne doit pas fuiter côté admin`);
    }
    const stats = data.stats as { total: number; giftsGiven: number; giftsPending: number };
    assert.equal(stats.total, 5);
    assert.equal(stats.giftsGiven, 0);
    assert.equal(stats.giftsPending, 5);
    const participants = data.participants as Array<{
      giftGivenAt: string | null;
      remindedAt: string | null;
    }>;
    for (const participant of participants) {
      assert.equal(participant.giftGivenAt, null);
      assert.equal(participant.remindedAt, null);
    }
  });

  it('refuse les inscriptions après le tirage', async () => {
    const { status } = await call('POST', `/api/events/${inviteToken}/participants`, {
      firstName: 'Retardataire',
      lastName: 'Test',
    });
    assert.equal(status, 400);
  });

  it('bascule le statut « cadeau remis » côté participant et côté admin', async () => {
    const token = participantTokens.get('Emma');
    const given = await call('POST', `/api/me/${token}/gift`, { given: true });
    assert.equal(given.status, 200);
    assert.equal(given.data.giftGiven, true);

    let admin = await call('GET', `/api/admin/${adminToken}`);
    assert.equal((admin.data.stats as { giftsGiven: number }).giftsGiven, 1);

    const participants = admin.data.participants as Array<{
      id: string;
      firstName: string;
      giftGiven: boolean;
    }>;
    const louis = participants.find((p) => p.firstName === 'Louis');
    assert.ok(louis);
    const toggled = await call(
      'POST',
      `/api/admin/${adminToken}/participants/${louis.id}/gift`,
      { given: true },
    );
    assert.equal(toggled.status, 200);

    admin = await call('GET', `/api/admin/${adminToken}`);
    assert.equal((admin.data.stats as { giftsGiven: number }).giftsGiven, 2);
    assert.equal((admin.data.stats as { giftsPending: number }).giftsPending, 3);
    const after = admin.data.participants as Array<{
      firstName: string;
      giftGivenAt: string | null;
    }>;
    for (const name of ['Emma', 'Louis']) {
      const row = after.find((p) => p.firstName === name);
      assert.ok(row?.giftGivenAt, `${name} doit avoir une date de remise`);
      assert.ok(!Number.isNaN(Date.parse(row.giftGivenAt)));
    }

    // Emma et Louis sont anonymes par défaut : leurs destinataires savent
    // que le cadeau est remis, sans apprendre de qui il vient.
    let anonymousReveals = 0;
    for (const participantToken of participantTokens.values()) {
      const me = await call('GET', `/api/me/${participantToken}`);
      const receivedGift = me.data.receivedGift as {
        given: boolean;
        giver: unknown;
      };
      if (receivedGift.given) {
        anonymousReveals += 1;
        assert.equal(receivedGift.giver, null);
      }
    }
    assert.equal(anonymousReveals, 2);
  });

  it('annuler un marquage efface la date de remise', async () => {
    const token = participantTokens.get('Emma');
    const undone = await call('POST', `/api/me/${token}/gift`, { given: false });
    assert.equal(undone.status, 200);
    assert.equal(undone.data.giftGivenAt, null);

    let admin = await call('GET', `/api/admin/${adminToken}`);
    let emma = (admin.data.participants as Array<{ firstName: string; giftGivenAt: string | null }>)
      .find((p) => p.firstName === 'Emma');
    assert.equal(emma?.giftGivenAt, null);

    const redone = await call('POST', `/api/me/${token}/gift`, { given: true });
    assert.ok(typeof redone.data.giftGivenAt === 'string');
    admin = await call('GET', `/api/admin/${adminToken}`);
    emma = (admin.data.participants as Array<{ firstName: string; giftGivenAt: string | null }>)
      .find((p) => p.firstName === 'Emma');
    assert.ok(emma?.giftGivenAt);
  });

  it('marque et annule une relance, refuse de relancer un cadeau remis', async () => {
    const admin = await call('GET', `/api/admin/${adminToken}`);
    const participants = admin.data.participants as Array<{ id: string; firstName: string }>;
    const hugo = participants.find((p) => p.firstName === 'Hugo');
    const louis = participants.find((p) => p.firstName === 'Louis');
    assert.ok(hugo && louis);

    const reminded = await call(
      'POST',
      `/api/admin/${adminToken}/participants/${hugo.id}/remind`,
      { reminded: true },
    );
    assert.equal(reminded.status, 200);
    assert.ok(typeof reminded.data.remindedAt === 'string');

    let check = await call('GET', `/api/admin/${adminToken}`);
    let row = (check.data.participants as Array<{ firstName: string; remindedAt: string | null }>)
      .find((p) => p.firstName === 'Hugo');
    assert.ok(row?.remindedAt);

    const cancelled = await call(
      'POST',
      `/api/admin/${adminToken}/participants/${hugo.id}/remind`,
      { reminded: false },
    );
    assert.equal(cancelled.data.remindedAt, null);
    check = await call('GET', `/api/admin/${adminToken}`);
    row = (check.data.participants as Array<{ firstName: string; remindedAt: string | null }>)
      .find((p) => p.firstName === 'Hugo');
    assert.equal(row?.remindedAt, null);

    // On repose la relance : l'annulation du tirage devra l'effacer.
    await call('POST', `/api/admin/${adminToken}/participants/${hugo.id}/remind`, {
      reminded: true,
    });

    const useless = await call(
      'POST',
      `/api/admin/${adminToken}/participants/${louis.id}/remind`,
      { reminded: true },
    );
    assert.equal(useless.status, 400, 'Louis a déjà remis son cadeau');

    const invalid = await call(
      'POST',
      `/api/admin/token-invalide/participants/${hugo.id}/remind`,
      { reminded: true },
    );
    assert.equal(invalid.status, 404);
  });

  it('régénère un lien personnel : l’ancien ne marche plus', async () => {
    const admin = await call('GET', `/api/admin/${adminToken}`);
    const participants = admin.data.participants as Array<{ id: string; firstName: string }>;
    const chloe = participants.find((p) => p.firstName === 'Chloé');
    assert.ok(chloe);

    const oldToken = participantTokens.get('Chloé');
    const { status, data } = await call(
      'POST',
      `/api/admin/${adminToken}/participants/${chloe.id}/token`,
    );
    assert.equal(status, 200);
    const newToken = data.participantToken as string;
    assert.notEqual(newToken, oldToken);

    assert.equal((await call('GET', `/api/me/${oldToken}`)).status, 404);
    assert.equal((await call('GET', `/api/me/${newToken}`)).status, 200);
    participantTokens.set('Chloé', newToken);
  });

  it('annuler le tirage réinitialise tout et rouvre les inscriptions', async () => {
    const { status, data } = await call('POST', `/api/admin/${adminToken}/draw/cancel`);
    assert.equal(status, 200);
    assert.equal(data.registrationsOpen, true);

    const me = await call('GET', `/api/me/${participantTokens.get('Emma')}`);
    assert.equal(me.data.receiver, null);
    assert.equal((me.data.participant as { giftGiven: boolean }).giftGiven, false);

    const admin = await call('GET', `/api/admin/${adminToken}`);
    const rows = admin.data.participants as Array<{
      giftGivenAt: string | null;
      remindedAt: string | null;
    }>;
    for (const row of rows) {
      assert.equal(row.giftGivenAt, null);
      assert.equal(row.remindedAt, null);
    }

    const late = await call('POST', `/api/events/${inviteToken}/participants`, {
      firstName: 'Nina',
      lastName: 'Moreau',
    });
    assert.equal(late.status, 201);
  });

  it('supprime un participant avant le tirage et ferme les inscriptions', async () => {
    const admin = await call('GET', `/api/admin/${adminToken}`);
    const participants = admin.data.participants as Array<{ id: string; firstName: string }>;
    const nina = participants.find((p) => p.firstName === 'Nina');
    assert.ok(nina);
    const deleted = await call(
      'DELETE',
      `/api/admin/${adminToken}/participants/${nina.id}`,
    );
    assert.equal(deleted.status, 200);

    const closed = await call('PATCH', `/api/admin/${adminToken}/registrations`, {
      open: false,
    });
    assert.equal(closed.status, 200);
    const refused = await call('POST', `/api/events/${inviteToken}/participants`, {
      firstName: 'Trop',
      lastName: 'Tard',
    });
    assert.equal(refused.status, 400);
  });
});

describe('mode organisateur et anonymat du donneur', () => {
  it('montre les attributions à l’organisateur, jamais les idées, et respecte le choix du donneur', async () => {
    const created = await call('POST', '/api/events', {
      title: 'Secret Santa visible par l’organisateur',
      organizerSeesAssignments: true,
    });
    assert.equal(created.status, 201);
    assert.equal(
      (created.data.event as { organizerSeesAssignments: boolean })
        .organizerSeesAssignments,
      true,
    );
    const visibleInvite = created.data.inviteToken as string;
    const visibleAdmin = created.data.adminToken as string;

    const publicEvent = await call('GET', `/api/events/${visibleInvite}`);
    assert.equal(
      (publicEvent.data.event as { organizerSeesAssignments: boolean })
        .organizerSeesAssignments,
      true,
      'le mode est annoncé avant inscription',
    );

    const people = [
      ['Aline', 'Fabre', 'Un carnet en cuir', false],
      ['Bruno', 'Keller', 'Des graines pour le balcon', true],
      ['Clara', 'Nguyen', 'Un puzzle de mille pièces', true],
      ['David', 'Roche', 'Une lampe de bureau', false],
    ] as const;
    const tokens = new Map<string, string>();
    for (const [firstName, lastName, wish, stayAnonymous] of people) {
      const registered = await call(
        'POST',
        `/api/events/${visibleInvite}/participants`,
        { firstName, lastName, wish, stayAnonymous },
      );
      assert.equal(registered.status, 201, `${firstName} ${lastName}`);
      tokens.set(firstName, registered.data.participantToken as string);
    }

    // Aucun endpoint ne permet de changer le mode après la création.
    const modeChange = await call('PATCH', `/api/admin/${visibleAdmin}/privacy`, {
      organizerSeesAssignments: false,
    });
    assert.equal(modeChange.status, 404);

    const drawn = await call('POST', `/api/admin/${visibleAdmin}/draw`);
    assert.equal(drawn.status, 200);

    const admin = await call('GET', `/api/admin/${visibleAdmin}`);
    assert.equal(admin.status, 200);
    const serialized = JSON.stringify(admin.data);
    assert.ok(!serialized.includes('wish'));
    for (const [, , wish] of people) {
      assert.ok(!serialized.includes(wish), `l’idée « ${wish} » ne doit pas fuiter côté admin`);
    }
    const rows = admin.data.participants as Array<{
      firstName: string;
      receiver: { firstName: string; lastName: string } | null;
    }>;
    assert.equal(rows.length, 4);
    const receiverByGiver = new Map<string, string>();
    for (const row of rows) {
      assert.ok(row.receiver, `${row.firstName} doit avoir un destinataire visible`);
      assert.notEqual(row.receiver.firstName, row.firstName);
      receiverByGiver.set(row.firstName, row.receiver.firstName);
    }
    assert.equal(new Set(receiverByGiver.values()).size, 4);

    const receivedGiftForReceiverOf = async (giverFirstName: string) => {
      const receiverFirstName = receiverByGiver.get(giverFirstName);
      assert.ok(receiverFirstName);
      const me = await call('GET', `/api/me/${tokens.get(receiverFirstName)}`);
      assert.equal(me.status, 200);
      return me.data.receivedGift as {
        given: boolean;
        giver: { firstName: string; lastName: string } | null;
      };
    };

    // Aline n'est pas anonyme : rien avant la remise, son nom après.
    assert.deepEqual(await receivedGiftForReceiverOf('Aline'), {
      given: false,
      giver: null,
    });
    await call('POST', `/api/me/${tokens.get('Aline')}/gift`, { given: true });
    const fromAline = await receivedGiftForReceiverOf('Aline');
    assert.equal(fromAline.given, true);
    assert.equal(fromAline.giver?.firstName, 'Aline');

    // Bruno est anonyme pour son destinataire, mais l'organisateur voit
    // quand même son attribution dans le payload ci-dessus.
    await call('POST', `/api/me/${tokens.get('Bruno')}/gift`, { given: true });
    assert.deepEqual(await receivedGiftForReceiverOf('Bruno'), {
      given: true,
      giver: null,
    });

    // Le choix reste modifiable sur la page personnelle, dans les deux sens.
    const claraChoice = await call('PATCH', `/api/me/${tokens.get('Clara')}`, {
      stayAnonymous: false,
    });
    assert.equal(claraChoice.status, 200);
    assert.equal(claraChoice.data.stayAnonymous, false);
    await call('POST', `/api/me/${tokens.get('Clara')}/gift`, { given: true });
    assert.equal((await receivedGiftForReceiverOf('Clara')).giver?.firstName, 'Clara');

    const davidChoice = await call('PATCH', `/api/me/${tokens.get('David')}`, {
      stayAnonymous: true,
    });
    assert.equal(davidChoice.status, 200);
    assert.equal(davidChoice.data.stayAnonymous, true);
    await call('POST', `/api/me/${tokens.get('David')}/gift`, { given: true });
    assert.deepEqual(await receivedGiftForReceiverOf('David'), {
      given: true,
      giver: null,
    });
  });
});

describe('migration d’une base existante', () => {
  it('ajoute les colonnes récentes aux anciennes bases, avec les défauts prudents', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'secret-santa-migration-'));
    const dbPath = join(dir, 'ancienne.db');
    const legacy = new Database(dbPath);
    legacy.exec(`
      CREATE TABLE events (
        id TEXT PRIMARY KEY, title TEXT NOT NULL, organizer_name TEXT,
        gift_date TEXT, budget TEXT, message TEXT,
        invite_token_hash TEXT NOT NULL UNIQUE, admin_token_hash TEXT NOT NULL UNIQUE,
        registrations_open INTEGER NOT NULL DEFAULT 1, drawn_at TEXT,
        created_at TEXT NOT NULL
      );
      CREATE TABLE participants (
        id TEXT PRIMARY KEY,
        event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
        first_name TEXT NOT NULL, last_name TEXT NOT NULL,
        normalized_name TEXT NOT NULL, wish TEXT,
        token_hash TEXT NOT NULL UNIQUE, receiver_id TEXT,
        created_at TEXT NOT NULL
      );
    `);
    legacy
      .prepare(
        `INSERT INTO events (
           id, title, invite_token_hash, admin_token_hash, created_at
         ) VALUES (?, ?, ?, ?, ?)`,
      )
      .run('ancien-evenement', 'Ancien', 'invite-hash', 'admin-hash', '2026-12-01T00:00:00Z');
    legacy
      .prepare(
        `INSERT INTO participants (
           id, event_id, first_name, last_name, normalized_name, token_hash, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        'ancien-participant',
        'ancien-evenement',
        'Ancien',
        'Participant',
        'ancien participant',
        'participant-hash',
        '2026-12-01T00:00:00Z',
      );
    legacy.close();

    const migrated = createApp(dbPath);
    try {
      const created = await migrated.app.request('/api/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Ancien événement' }),
      });
      assert.equal(created.status, 201);
      const { inviteToken: legacyInvite } = (await created.json()) as {
        inviteToken: string;
      };
      const registered = await migrated.app.request(
        `/api/events/${legacyInvite}/participants`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ firstName: 'Ancien', lastName: 'Participant' }),
        },
      );
      assert.equal(registered.status, 201);
    } finally {
      migrated.close();
    }

    const check = new Database(dbPath, { readonly: true });
    const participantColumns = (
      check.prepare('PRAGMA table_info(participants)').all() as Array<{ name: string }>
    ).map((column) => column.name);
    const eventColumns = (
      check.prepare('PRAGMA table_info(events)').all() as Array<{ name: string }>
    ).map((column) => column.name);
    const legacyEvent = check
      .prepare(
        'SELECT organizer_sees_assignments FROM events WHERE id = ?',
      )
      .get('ancien-evenement') as { organizer_sees_assignments: number };
    const legacyParticipant = check
      .prepare('SELECT stay_anonymous FROM participants WHERE id = ?')
      .get('ancien-participant') as { stay_anonymous: number };
    check.close();
    assert.ok(participantColumns.includes('gift_given_at'));
    assert.ok(participantColumns.includes('reminded_at'));
    assert.ok(participantColumns.includes('stay_anonymous'));
    assert.ok(eventColumns.includes('organizer_sees_assignments'));
    assert.equal(legacyEvent.organizer_sees_assignments, 0, 'ancien événement : full anonyme');
    assert.equal(legacyParticipant.stay_anonymous, 1, 'ancien participant : anonyme par défaut');
    rmSync(dir, { recursive: true, force: true });
  });
});
