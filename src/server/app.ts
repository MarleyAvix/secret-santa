import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Hono, type Context } from 'hono';
import { and, asc, eq } from 'drizzle-orm';
import { openDatabase, type DatabaseHandle } from './db.js';
import { events, participants, type EventRow, type ParticipantRow } from './schema.js';
import { drawAssignments } from './draw.js';
import { generateId, generateToken, hashToken } from './tokens.js';

export interface AppHandle {
  app: Hono;
  close: () => void;
}

const LIMITS = {
  title: 80,
  organizerName: 50,
  budget: 40,
  message: 500,
  firstName: 50,
  lastName: 50,
  wish: 280,
} as const;

/** Normalise un nom pour détecter les doublons : casse, accents, espaces. */
export function normalizeName(firstName: string, lastName: string): string {
  return `${firstName} ${lastName}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanText(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null;
  const cleaned = value.replace(/\s+/g, ' ').trim();
  if (!cleaned) return null;
  return cleaned.slice(0, maxLength);
}

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function publicEvent(event: EventRow) {
  return {
    title: event.title,
    organizerName: event.organizerName,
    giftDate: event.giftDate,
    budget: event.budget,
    message: event.message,
    registrationsOpen: event.registrationsOpen === 1 && !event.drawnAt,
    organizerSeesAssignments: event.organizerSeesAssignments === 1,
    drawn: Boolean(event.drawnAt),
    createdAt: event.createdAt,
  };
}

function publicParticipant(participant: ParticipantRow) {
  return {
    id: participant.id,
    firstName: participant.firstName,
    lastName: participant.lastName,
  };
}

/** Limiteur de débit en mémoire, par adresse IP et par action. */
class RateLimiter {
  private hits = new Map<string, number[]>();

  constructor(
    private readonly maxHits: number,
    private readonly windowMs: number,
  ) {}

  allow(key: string): boolean {
    const now = Date.now();
    const recent = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs);
    if (recent.length >= this.maxHits) {
      this.hits.set(key, recent);
      return false;
    }
    recent.push(now);
    this.hits.set(key, recent);
    return true;
  }
}

function clientKey(c: Context): string {
  const forwarded = c.req.header('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return c.req.header('x-real-ip') ?? 'local';
}

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
  '.map': 'application/json',
};

export function createApp(databasePath: string): AppHandle {
  const handle: DatabaseHandle = openDatabase(databasePath);
  const { db } = handle;
  const app = new Hono();

  const createLimiter = new RateLimiter(30, 15 * 60 * 1000);
  const registerLimiter = new RateLimiter(120, 15 * 60 * 1000);

  // En-têtes de sécurité. Le no-referrer compte double ici : les liens
  // secrets vivent dans l'URL, ils ne doivent pas fuiter vers des tiers.
  app.use('*', async (c, next) => {
    await next();
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('X-Frame-Options', 'DENY');
    c.header('Referrer-Policy', 'no-referrer');
    c.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    c.header(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com",
        "img-src 'self' data:",
        "connect-src 'self'",
        "frame-ancestors 'none'",
        "base-uri 'self'",
        "form-action 'self'",
      ].join('; '),
    );
  });

  const notFound = (c: Context) => c.json({ error: 'Ce lien ne correspond à rien.' }, 404);
  const badRequest = (c: Context, error: string) => c.json({ error }, 400);

  async function readJson(c: Context): Promise<Record<string, unknown>> {
    try {
      const body = await c.req.json();
      return body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }

  function eventByInviteToken(token: string): EventRow | undefined {
    return db
      .select()
      .from(events)
      .where(eq(events.inviteTokenHash, hashToken(token)))
      .get();
  }

  function eventByAdminToken(token: string): EventRow | undefined {
    return db
      .select()
      .from(events)
      .where(eq(events.adminTokenHash, hashToken(token)))
      .get();
  }

  function participantByToken(token: string): ParticipantRow | undefined {
    return db
      .select()
      .from(participants)
      .where(eq(participants.tokenHash, hashToken(token)))
      .get();
  }

  function participantsOf(eventId: string): ParticipantRow[] {
    return db
      .select()
      .from(participants)
      .where(eq(participants.eventId, eventId))
      .orderBy(asc(participants.createdAt))
      .all();
  }

  app.get('/healthz', (c) => c.json({ status: 'ok' }));

  // --- Création d'un événement -------------------------------------------
  app.post('/api/events', async (c) => {
    if (!createLimiter.allow(clientKey(c))) {
      return c.json({ error: 'Trop de créations depuis cette adresse. Réessaie dans quelques minutes.' }, 429);
    }
    const body = await readJson(c);
    const title = cleanText(body.title, LIMITS.title);
    if (!title) return badRequest(c, 'Donne un titre à ton Secret Santa.');

    const giftDate = cleanText(body.giftDate, 10);
    if (giftDate && !isValidDate(giftDate)) {
      return badRequest(c, 'La date de remise n’est pas valide.');
    }

    const inviteToken = generateToken();
    const adminToken = generateToken();
    const event: EventRow = {
      id: generateId(),
      title,
      organizerName: cleanText(body.organizerName, LIMITS.organizerName),
      giftDate,
      budget: cleanText(body.budget, LIMITS.budget),
      message: cleanText(body.message, LIMITS.message),
      inviteTokenHash: hashToken(inviteToken),
      adminTokenHash: hashToken(adminToken),
      registrationsOpen: 1,
      organizerSeesAssignments: body.organizerSeesAssignments === true ? 1 : 0,
      drawnAt: null,
      createdAt: new Date().toISOString(),
    };
    db.insert(events).values(event).run();

    return c.json({ event: publicEvent(event), inviteToken, adminToken }, 201);
  });

  // --- Page publique de l'événement ---------------------------------------
  app.get('/api/events/:inviteToken', (c) => {
    const event = eventByInviteToken(c.req.param('inviteToken'));
    if (!event) return notFound(c);
    const list = participantsOf(event.id);
    return c.json({
      event: publicEvent(event),
      participants: list.map(publicParticipant),
      participantCount: list.length,
    });
  });

  // --- Inscription ---------------------------------------------------------
  app.post('/api/events/:inviteToken/participants', async (c) => {
    if (!registerLimiter.allow(clientKey(c))) {
      return c.json({ error: 'Trop d’inscriptions depuis cette adresse. Réessaie dans quelques minutes.' }, 429);
    }
    const event = eventByInviteToken(c.req.param('inviteToken'));
    if (!event) return notFound(c);
    if (event.drawnAt) {
      return badRequest(c, 'Le tirage a déjà eu lieu, les inscriptions sont terminées.');
    }
    if (event.registrationsOpen !== 1) {
      return badRequest(c, 'Les inscriptions sont fermées pour le moment.');
    }

    const body = await readJson(c);
    const firstName = cleanText(body.firstName, LIMITS.firstName);
    const lastName = cleanText(body.lastName, LIMITS.lastName);
    if (!firstName || !lastName) {
      return badRequest(c, 'Indique ton prénom et ton nom.');
    }
    const normalizedName = normalizeName(firstName, lastName);
    const existing = db
      .select()
      .from(participants)
      .where(
        and(eq(participants.eventId, event.id), eq(participants.normalizedName, normalizedName)),
      )
      .get();
    if (existing) {
      return c.json(
        {
          error:
            'Ce nom est déjà inscrit. Si c’est toi, retrouve ta page personnelle avec le lien reçu à l’inscription.',
        },
        409,
      );
    }

    const participantToken = generateToken();
    const participant: ParticipantRow = {
      id: generateId(),
      eventId: event.id,
      firstName,
      lastName,
      normalizedName,
      wish: cleanText(body.wish, LIMITS.wish),
      tokenHash: hashToken(participantToken),
      receiverId: null,
      stayAnonymous: body.stayAnonymous === false ? 0 : 1,
      giftGivenAt: null,
      remindedAt: null,
      createdAt: new Date().toISOString(),
    };
    db.insert(participants).values(participant).run();

    return c.json(
      { participantToken, participant: publicParticipant(participant) },
      201,
    );
  });

  // --- Page personnelle ----------------------------------------------------
  app.get('/api/me/:participantToken', (c) => {
    const participant = participantByToken(c.req.param('participantToken'));
    if (!participant) return notFound(c);
    const event = db.select().from(events).where(eq(events.id, participant.eventId)).get();
    if (!event) return notFound(c);

    let receiver: { firstName: string; lastName: string; wish: string | null } | null = null;
    if (event.drawnAt && participant.receiverId) {
      const row = db
        .select()
        .from(participants)
        .where(eq(participants.id, participant.receiverId))
        .get();
      if (row) {
        receiver = { firstName: row.firstName, lastName: row.lastName, wish: row.wish };
      }
    }

    // Côté destinataire, le donneur n'apparaît qu'après la remise et
    // seulement s'il a choisi de ne pas rester anonyme.
    let receivedGift: {
      given: boolean;
      giver: { firstName: string; lastName: string } | null;
    } = { given: false, giver: null };
    if (event.drawnAt) {
      const giver = db
        .select()
        .from(participants)
        .where(
          and(
            eq(participants.eventId, event.id),
            eq(participants.receiverId, participant.id),
          ),
        )
        .get();
      if (giver?.giftGivenAt) {
        receivedGift = {
          given: true,
          giver:
            giver.stayAnonymous === 1
              ? null
              : { firstName: giver.firstName, lastName: giver.lastName },
        };
      }
    }

    return c.json({
      participant: {
        firstName: participant.firstName,
        lastName: participant.lastName,
        wish: participant.wish,
        stayAnonymous: participant.stayAnonymous === 1,
        giftGiven: Boolean(participant.giftGivenAt),
      },
      event: publicEvent(event),
      receiver,
      receivedGift,
    });
  });

  app.patch('/api/me/:participantToken', async (c) => {
    const participant = participantByToken(c.req.param('participantToken'));
    if (!participant) return notFound(c);
    const event = db.select().from(events).where(eq(events.id, participant.eventId)).get();
    if (!event) return notFound(c);
    const body = await readJson(c);
    const changesWish = Object.prototype.hasOwnProperty.call(body, 'wish');
    if (changesWish && event.drawnAt) {
      return badRequest(c, 'Le tirage a eu lieu : ton idée de cadeau ne peut plus changer.');
    }

    const updates: Partial<ParticipantRow> = {};
    if (changesWish) updates.wish = cleanText(body.wish, LIMITS.wish);
    if (typeof body.stayAnonymous === 'boolean') {
      updates.stayAnonymous = body.stayAnonymous ? 1 : 0;
    }
    if (Object.keys(updates).length > 0) {
      db.update(participants)
        .set(updates)
        .where(eq(participants.id, participant.id))
        .run();
    }
    return c.json({
      wish: changesWish ? (updates.wish ?? null) : participant.wish,
      stayAnonymous: (updates.stayAnonymous ?? participant.stayAnonymous) === 1,
    });
  });

  app.post('/api/me/:participantToken/gift', async (c) => {
    const participant = participantByToken(c.req.param('participantToken'));
    if (!participant) return notFound(c);
    const event = db.select().from(events).where(eq(events.id, participant.eventId)).get();
    if (!event) return notFound(c);
    if (!event.drawnAt) {
      return badRequest(c, 'Le tirage n’a pas encore eu lieu.');
    }
    const body = await readJson(c);
    const given = body.given === true;
    const giftGivenAt = given ? new Date().toISOString() : null;
    db.update(participants)
      .set({ giftGivenAt })
      .where(eq(participants.id, participant.id))
      .run();
    return c.json({ giftGiven: given, giftGivenAt });
  });

  // --- Administration -------------------------------------------------------
  // Le mode est choisi à la création et annoncé aux participants avant leur
  // inscription. En « full anonyme », aucun champ d'attribution ne sort par
  // ces routes. Si l'organisateur a choisi de voir les attributions, le
  // payload contient le destinataire de chaque participant, y compris quand
  // le donneur reste anonyme pour son destinataire. Dans les deux modes,
  // les idées de cadeau ne sortent jamais côté admin.
  app.get('/api/admin/:adminToken', (c) => {
    const event = eventByAdminToken(c.req.param('adminToken'));
    if (!event) return notFound(c);
    const list = participantsOf(event.id);
    const byId = new Map(list.map((participant) => [participant.id, participant]));
    return c.json({
      event: publicEvent(event),
      participants: list.map((p) => {
        const participant = {
          ...publicParticipant(p),
          giftGiven: Boolean(p.giftGivenAt),
          giftGivenAt: p.giftGivenAt,
          remindedAt: p.remindedAt,
        };
        if (event.organizerSeesAssignments !== 1) return participant;
        const receiver = p.receiverId ? byId.get(p.receiverId) : undefined;
        return {
          ...participant,
          receiver: receiver
            ? { firstName: receiver.firstName, lastName: receiver.lastName }
            : null,
        };
      }),
      stats: {
        total: list.length,
        giftsGiven: list.filter((p) => p.giftGivenAt).length,
        giftsPending: list.filter((p) => !p.giftGivenAt).length,
      },
    });
  });

  app.patch('/api/admin/:adminToken/registrations', async (c) => {
    const event = eventByAdminToken(c.req.param('adminToken'));
    if (!event) return notFound(c);
    if (event.drawnAt) {
      return badRequest(c, 'Le tirage a déjà eu lieu. Annule-le pour rouvrir les inscriptions.');
    }
    const body = await readJson(c);
    const open = body.open === true;
    db.update(events)
      .set({ registrationsOpen: open ? 1 : 0 })
      .where(eq(events.id, event.id))
      .run();
    return c.json({ registrationsOpen: open });
  });

  app.post('/api/admin/:adminToken/draw', (c) => {
    const event = eventByAdminToken(c.req.param('adminToken'));
    if (!event) return notFound(c);
    if (event.drawnAt) return badRequest(c, 'Le tirage a déjà eu lieu.');
    const list = participantsOf(event.id);
    if (list.length < 3) {
      return badRequest(c, 'Il faut au moins 3 participants pour lancer le tirage.');
    }
    const assignments = drawAssignments(list.map((p) => p.id));
    const drawnAt = new Date().toISOString();
    handle.sqlite.transaction(() => {
      for (const [giverId, receiverId] of assignments) {
        db.update(participants)
          .set({ receiverId, giftGivenAt: null, remindedAt: null })
          .where(eq(participants.id, giverId))
          .run();
      }
      db.update(events)
        .set({ drawnAt, registrationsOpen: 0 })
        .where(eq(events.id, event.id))
        .run();
    })();
    return c.json({ drawn: true, drawnAt, participantCount: list.length });
  });

  app.post('/api/admin/:adminToken/draw/cancel', (c) => {
    const event = eventByAdminToken(c.req.param('adminToken'));
    if (!event) return notFound(c);
    if (!event.drawnAt) return badRequest(c, 'Aucun tirage à annuler.');
    handle.sqlite.transaction(() => {
      db.update(participants)
        .set({ receiverId: null, giftGivenAt: null, remindedAt: null })
        .where(eq(participants.eventId, event.id))
        .run();
      db.update(events)
        .set({ drawnAt: null, registrationsOpen: 1 })
        .where(eq(events.id, event.id))
        .run();
    })();
    return c.json({ drawn: false, registrationsOpen: true });
  });

  app.delete('/api/admin/:adminToken/participants/:participantId', (c) => {
    const event = eventByAdminToken(c.req.param('adminToken'));
    if (!event) return notFound(c);
    if (event.drawnAt) {
      return badRequest(c, 'Impossible de retirer un participant après le tirage. Annule d’abord le tirage.');
    }
    const participantId = c.req.param('participantId');
    const target = db
      .select()
      .from(participants)
      .where(and(eq(participants.id, participantId), eq(participants.eventId, event.id)))
      .get();
    if (!target) return notFound(c);
    db.delete(participants).where(eq(participants.id, participantId)).run();
    return c.json({ deleted: true });
  });

  app.post('/api/admin/:adminToken/participants/:participantId/token', (c) => {
    const event = eventByAdminToken(c.req.param('adminToken'));
    if (!event) return notFound(c);
    const participantId = c.req.param('participantId');
    const target = db
      .select()
      .from(participants)
      .where(and(eq(participants.id, participantId), eq(participants.eventId, event.id)))
      .get();
    if (!target) return notFound(c);
    const participantToken = generateToken();
    db.update(participants)
      .set({ tokenHash: hashToken(participantToken) })
      .where(eq(participants.id, participantId))
      .run();
    return c.json({ participantToken });
  });

  app.post('/api/admin/:adminToken/participants/:participantId/gift', async (c) => {
    const event = eventByAdminToken(c.req.param('adminToken'));
    if (!event) return notFound(c);
    if (!event.drawnAt) return badRequest(c, 'Le tirage n’a pas encore eu lieu.');
    const participantId = c.req.param('participantId');
    const target = db
      .select()
      .from(participants)
      .where(and(eq(participants.id, participantId), eq(participants.eventId, event.id)))
      .get();
    if (!target) return notFound(c);
    const body = await readJson(c);
    const given = body.given === true;
    const giftGivenAt = given ? new Date().toISOString() : null;
    db.update(participants)
      .set({ giftGivenAt })
      .where(eq(participants.id, participantId))
      .run();
    return c.json({ giftGiven: given, giftGivenAt });
  });

  // Trace de relance : le site n'envoie rien (aucune adresse), l'organisateur
  // relance par son canal habituel et marque ici qui a été relancé, et quand.
  app.post('/api/admin/:adminToken/participants/:participantId/remind', async (c) => {
    const event = eventByAdminToken(c.req.param('adminToken'));
    if (!event) return notFound(c);
    if (!event.drawnAt) return badRequest(c, 'Le tirage n’a pas encore eu lieu.');
    const participantId = c.req.param('participantId');
    const target = db
      .select()
      .from(participants)
      .where(and(eq(participants.id, participantId), eq(participants.eventId, event.id)))
      .get();
    if (!target) return notFound(c);
    const body = await readJson(c);
    const reminded = body.reminded === true;
    if (reminded && target.giftGivenAt) {
      return badRequest(c, 'Ce cadeau est déjà remis, pas besoin de relance.');
    }
    const remindedAt = reminded ? new Date().toISOString() : null;
    db.update(participants)
      .set({ remindedAt })
      .where(eq(participants.id, participantId))
      .run();
    return c.json({ remindedAt });
  });

  app.all('/api/*', (c) => c.json({ error: 'Route inconnue.' }, 404));

  // --- Fichiers statiques et repli SPA --------------------------------------
  const clientDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'dist', 'client');
  const indexHtmlPath = join(clientDir, 'index.html');

  app.get('*', (c) => {
    const pathname = decodeURIComponent(new URL(c.req.url).pathname);
    if (pathname.startsWith('/api/')) {
      return c.json({ error: 'Route inconnue.' }, 404);
    }
    const candidate = normalize(join(clientDir, pathname));
    if (
      candidate.startsWith(clientDir) &&
      existsSync(candidate) &&
      statSync(candidate).isFile()
    ) {
      const type = MIME_TYPES[extname(candidate)] ?? 'application/octet-stream';
      const cache = pathname.startsWith('/assets/')
        ? 'public, max-age=31536000, immutable'
        : 'no-cache';
      return new Response(readFileSync(candidate), {
        headers: { 'Content-Type': type, 'Cache-Control': cache },
      });
    }
    if (existsSync(indexHtmlPath)) {
      return new Response(readFileSync(indexHtmlPath), {
        headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' },
      });
    }
    return c.text('Le client n’est pas construit. Lance « npm run build » ou utilise « npm run dev ».', 503);
  });

  return { app, close: handle.close };
}
