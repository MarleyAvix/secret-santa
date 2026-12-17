import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import {
  absoluteUrl,
  api,
  type AdminParticipant,
  type PublicEvent,
  type PublicParticipant,
} from './api';
import {
  ConfirmModal,
  Countdown,
  ErrorState,
  Garland,
  LinkBox,
  Loading,
  PineTree,
  SnowCanvas,
  Stamp,
  StarMark,
} from './components';

type Route =
  | { name: 'home' }
  | { name: 'event'; inviteToken: string }
  | { name: 'personal'; participantToken: string }
  | { name: 'admin'; adminToken: string }
  | { name: 'unknown' };

function parseRoute(pathname: string): Route {
  if (pathname === '/' || pathname === '') return { name: 'home' };
  const event = pathname.match(/^\/e\/([^/]+)\/?$/);
  if (event) return { name: 'event', inviteToken: decodeURIComponent(event[1]) };
  const personal = pathname.match(/^\/p\/([^/]+)\/?$/);
  if (personal) return { name: 'personal', participantToken: decodeURIComponent(personal[1]) };
  const admin = pathname.match(/^\/admin\/([^/]+)\/?$/);
  if (admin) return { name: 'admin', adminToken: decodeURIComponent(admin[1]) };
  return { name: 'unknown' };
}

export default function App() {
  const [route] = useState<Route>(() => parseRoute(window.location.pathname));

  if (route.name === 'home') return <HomePage />;

  return (
    <div className="page">
      <header className="site-header">
        <a className="brand" href="/">
          <StarMark className="brand-star" />
          <span className="brand-name">
            Secret <em>Santa</em>
          </span>
        </a>
        <span className="header-note">Registre du tirage</span>
      </header>
      <main className="container">
        {route.name === 'event' && <EventPage inviteToken={route.inviteToken} />}
        {route.name === 'personal' && <PersonalPage participantToken={route.participantToken} />}
        {route.name === 'admin' && <AdminPage adminToken={route.adminToken} />}
        {route.name === 'unknown' && <ErrorState message="Cette page n’existe pas." />}
      </main>
      <footer className="site-footer">
        <span>Secret Santa — inscription par lien, nom et prénom.</span>
      </footer>
    </div>
  );
}

function statusStamp(event: PublicEvent) {
  if (event.drawn) return <Stamp tone="green">Tirage fait</Stamp>;
  if (event.registrationsOpen) return <Stamp tone="green">Inscriptions ouvertes</Stamp>;
  return <Stamp>Inscriptions fermées</Stamp>;
}

function EventHeading({
  event,
  context,
  stamp,
}: {
  event: PublicEvent;
  context: string;
  stamp?: ReactNode;
}) {
  return (
    <div className="event-heading">
      <div className="event-heading-top">
        <p className="context-line">{context}</p>
        {stamp ?? statusStamp(event)}
      </div>
      <h1 className="event-title">{event.title}</h1>
      <dl className="event-meta">
        {event.organizerName && (
          <div>
            <dt>Organisé par</dt>
            <dd>{event.organizerName}</dd>
          </div>
        )}
        {event.budget && (
          <div>
            <dt>Budget</dt>
            <dd>{event.budget}</dd>
          </div>
        )}
      </dl>
      {event.message && <p className="event-message">{event.message}</p>}
      {event.giftDate && <Countdown giftDate={event.giftDate} />}
    </div>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

function anonymityLabel(event: PublicEvent): string {
  return event.organizerSeesAssignments
    ? 'Je veux rester anonyme pour la personne qui recevra mon cadeau. L’organisateur, lui, verra les attributions.'
    : 'Je veux rester anonyme pour la personne qui recevra mon cadeau.';
}

function PrivacyModeNotice({ event }: { event: PublicEvent }) {
  return (
    <div className="privacy-notice">
      <span className="privacy-notice-label">Anonymat</span>
      <p>
        {event.organizerSeesAssignments
          ? 'L’organisateur pourra voir qui offre à qui. Les autres participants ne le sauront pas.'
          : 'L’organisateur ne verra pas qui offre à qui. Il suivra seulement les cadeaux remis.'}
      </p>
    </div>
  );
}

function RegisterList({ participants }: { participants: PublicParticipant[] }) {
  if (participants.length === 0) {
    return <p className="empty-note">Aucun inscrit pour le moment.</p>;
  }
  return (
    <ol className="register">
      {participants.map((participant, index) => (
        <li key={participant.id} className="register-row">
          <span className="register-number">Nº {String(index + 1).padStart(2, '0')}</span>
          <span className="register-name">
            {participant.firstName} {participant.lastName}
          </span>
          <span className="register-dots" aria-hidden="true" />
        </li>
      ))}
    </ol>
  );
}

/* ------------------------------------------------------------------ */
/* Accueil : affiche à gauche, formulaire à droite                     */
/* ------------------------------------------------------------------ */

function Poster() {
  return (
    <aside className="poster">
      <SnowCanvas />
      <Garland className="garland-poster" />
      <p className="poster-top">
        <span>Décembre</span>
        <span>Nº 01</span>
      </p>
      <div className="poster-middle">
        <h1 className="poster-title">
          Secret
          <br />
          <em>Santa</em>
        </h1>
        <div className="poster-scene">
          <p className="poster-text">
            Pour un bureau, une famille, un groupe d’amis. Un lien pour s’inscrire, un tirage au
            sort, et chacun sait à qui offrir son cadeau.
          </p>
          <PineTree className="poster-pine" />
        </div>
      </div>
      <div className="poster-foot">
        <Garland className="garland-poster-foot" />
        <p className="poster-bottom">Tirage au sort · Sans compte · Sans e-mail</p>
      </div>
    </aside>
  );
}

function HomePage() {
  const [title, setTitle] = useState('');
  const [organizerName, setOrganizerName] = useState('');
  const [giftDate, setGiftDate] = useState('');
  const [budget, setBudget] = useState('');
  const [message, setMessage] = useState('');
  const [organizerSeesAssignments, setOrganizerSeesAssignments] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<{
    event: PublicEvent;
    inviteToken: string;
    adminToken: string;
  } | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const result = await api.createEvent({
        title: title.trim(),
        organizerName: organizerName.trim() || undefined,
        giftDate: giftDate || undefined,
        budget: budget.trim() || undefined,
        message: message.trim() || undefined,
        organizerSeesAssignments,
      });
      setCreated(result);
      window.scrollTo({ top: 0 });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Une erreur est survenue.');
    } finally {
      setBusy(false);
    }
  };

  if (created) {
    const inviteUrl = absoluteUrl(`/e/${created.inviteToken}`);
    const adminUrl = absoluteUrl(`/admin/${created.adminToken}`);
    return (
      <div className="home">
        <Poster />
        <main className="home-panel">
          <div className="home-panel-head">
            <Stamp tone="green">Événement créé</Stamp>
            <h2 className="panel-title">« {created.event.title} » : deux liens</h2>
            <p>
              Le premier se partage. Le second se garde. Note-les maintenant, ils ne seront pas
              réaffichés.
            </p>
          </div>

          <section className="link-section">
            <h3 className="section-title">
              <span className="section-number">1</span> Lien à envoyer aux participants
            </h3>
            <p>Chacun s’inscrit avec son nom et son prénom. Pas d’e-mail, pas de mot de passe.</p>
            <LinkBox label="Lien d’inscription" url={inviteUrl} shareTitle={created.event.title} />
          </section>

          <section className="link-section">
            <h3 className="section-title">
              <span className="section-number">2</span> Lien d’administration
            </h3>
            <p>
              Il sert à fermer les inscriptions, lancer le tirage et suivre les cadeaux remis.
              {created.event.organizerSeesAssignments
                ? ' Il montrera aussi qui offre à qui, comme annoncé aux participants.'
                : ' Il ne montre pas qui offre à qui.'}
            </p>
            <LinkBox
              label="Lien d’administration secret"
              url={adminUrl}
              warning="Ne partage pas ce lien. Mets-le en favori : sans lui, impossible d’administrer l’événement."
            />
          </section>

          <p className="panel-note">
            Tu participes aussi ? Inscris-toi avec le lien d’inscription, comme les autres.
          </p>
        </main>
      </div>
    );
  }

  return (
    <div className="home">
      <Poster />
      <main className="home-panel">
        <div className="home-panel-head">
          <h2 className="panel-title">Organiser un Secret Santa</h2>
          <p>
            Remplis ce formulaire. Tu recevras un lien à envoyer aux participants et un lien
            d’administration à garder pour toi.
          </p>
        </div>
        <form className="form" onSubmit={submit}>
          <Field label="Titre de l’événement">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Secret Santa du bureau"
              maxLength={80}
              required
              autoComplete="off"
            />
          </Field>
          <div className="form-grid">
            <Field label="Ton prénom" hint="Facultatif. Affiché aux participants.">
              <input
                value={organizerName}
                onChange={(e) => setOrganizerName(e.target.value)}
                placeholder="Camille"
                maxLength={50}
                autoComplete="given-name"
              />
            </Field>
            <Field label="Date de remise" hint="Facultatif.">
              <input
                type="date"
                value={giftDate}
                onChange={(e) => setGiftDate(e.target.value)}
              />
            </Field>
          </div>
          <Field label="Budget indicatif" hint="Facultatif, en texte libre.">
            <input
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              placeholder="20 € maximum"
              maxLength={40}
              autoComplete="off"
            />
          </Field>
          <Field label="Mot pour les participants" hint="Facultatif.">
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Remise des cadeaux à la pause déjeuner, salle du fond."
              maxLength={500}
              rows={3}
            />
          </Field>
          <fieldset className="choice-group">
            <legend className="field-label">Qui voit les attributions ?</legend>
            <label className={`choice-option${!organizerSeesAssignments ? ' is-selected' : ''}`}>
              <input
                type="radio"
                name="privacy-mode"
                checked={!organizerSeesAssignments}
                onChange={() => setOrganizerSeesAssignments(false)}
              />
              <span>
                <strong>Full anonyme</strong>
                <small>
                  Tu suis les cadeaux remis sans voir qui offre à qui. C’est annoncé aux
                  participants.
                </small>
              </span>
            </label>
            <label className={`choice-option${organizerSeesAssignments ? ' is-selected' : ''}`}>
              <input
                type="radio"
                name="privacy-mode"
                checked={organizerSeesAssignments}
                onChange={() => setOrganizerSeesAssignments(true)}
              />
              <span>
                <strong>L’organisateur voit les attributions</strong>
                <small>
                  Ton tableau indiquera le destinataire de chaque participant. C’est annoncé
                  avant l’inscription.
                </small>
              </span>
            </label>
            <p className="field-hint">Ce choix ne pourra pas être changé après la création.</p>
          </fieldset>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="btn btn-primary btn-large" disabled={busy}>
            {busy ? 'Création…' : 'Créer l’événement'}
          </button>
          <p className="panel-note">
            Aucun compte à créer. Les participants s’inscrivent avec leur nom et leur prénom.
          </p>
        </form>
      </main>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Page événement : inscription                                        */
/* ------------------------------------------------------------------ */

function EventPage({ inviteToken }: { inviteToken: string }) {
  const [data, setData] = useState<{
    event: PublicEvent;
    participants: PublicParticipant[];
  } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [wish, setWish] = useState('');
  const [stayAnonymous, setStayAnonymous] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [registeredToken, setRegisteredToken] = useState<string | null>(null);
  const [knownToken] = useState<string | null>(() =>
    localStorage.getItem(`secret-santa:${inviteToken}`),
  );

  const load = useCallback(async () => {
    try {
      const result = await api.getEvent(inviteToken);
      setData({ event: result.event, participants: result.participants });
      document.title = `${result.event.title} · Secret Santa`;
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Une erreur est survenue.');
    }
  }, [inviteToken]);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const result = await api.register(inviteToken, {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        wish: wish.trim() || undefined,
        stayAnonymous,
      });
      localStorage.setItem(`secret-santa:${inviteToken}`, result.participantToken);
      setRegisteredToken(result.participantToken);
      await load();
      window.scrollTo({ top: 0 });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Une erreur est survenue.');
    } finally {
      setBusy(false);
    }
  };

  if (loadError) return <ErrorState message={loadError} />;
  if (!data) return <Loading />;

  const { event, participants } = data;
  const personalUrl = registeredToken ? absoluteUrl(`/p/${registeredToken}`) : null;

  return (
    <section className="sheet">
      <Garland className="garland-sheet" />
      <EventHeading event={event} context="Inscription" />
      <PrivacyModeNotice event={event} />

      <div className="sheet-section">
        {registeredToken && personalUrl ? (
          <div className="notice">
            <div className="notice-head">
              <h2 className="section-title">Inscription enregistrée, {firstName.trim()}</h2>
              <Stamp tone="green">Inscrit</Stamp>
            </div>
            <p>
              Voici ton lien personnel. Après le tirage, c’est lui qui te montrera à qui offrir
              ton cadeau. Garde-le en favori et ne le partage pas : il tient lieu de compte.
            </p>
            <LinkBox label="Ton lien personnel secret" url={personalUrl} />
            <a className="btn btn-primary btn-large" href={`/p/${registeredToken}`}>
              Voir ma page
            </a>
          </div>
        ) : knownToken ? (
          <div className="notice">
            <h2 className="section-title">Déjà inscrit sur cet appareil</h2>
            <p>Ta page personnelle contient le résultat du tirage, quand il aura eu lieu.</p>
            <a className="btn btn-primary btn-large" href={`/p/${knownToken}`}>
              Voir ma page
            </a>
          </div>
        ) : event.drawn ? (
          <div className="notice">
            <h2 className="section-title">Inscriptions terminées</h2>
            <p>
              Le tirage a eu lieu. Si tu t’étais inscrit, ouvre ton lien personnel pour voir à
              qui tu offres ton cadeau.
            </p>
          </div>
        ) : !event.registrationsOpen ? (
          <div className="notice">
            <h2 className="section-title">Inscriptions fermées</h2>
            <p>L’organisateur les a fermées pour le moment. Demande-lui de les rouvrir.</p>
          </div>
        ) : (
          <form className="form" onSubmit={submit}>
            <h2 className="section-title">S’inscrire</h2>
            <p className="form-intro">Nom et prénom. Pas d’adresse e-mail.</p>
            <div className="form-grid">
              <Field label="Prénom">
                <input
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  maxLength={50}
                  required
                  autoComplete="given-name"
                  placeholder="Léa"
                />
              </Field>
              <Field label="Nom">
                <input
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  maxLength={50}
                  required
                  autoComplete="family-name"
                  placeholder="Martin"
                />
              </Field>
            </div>
            <Field
              label="Une idée de cadeau"
              hint="Facultatif. Seule la personne qui t’a tiré la verra."
            >
              <textarea
                value={wish}
                onChange={(e) => setWish(e.target.value)}
                maxLength={280}
                rows={2}
                placeholder="Un livre, du thé, des chaussettes chaudes…"
              />
            </Field>
            <label className="checkbox-option">
              <input
                type="checkbox"
                checked={stayAnonymous}
                onChange={(e) => setStayAnonymous(e.target.checked)}
              />
              <span>{anonymityLabel(event)}</span>
            </label>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <button type="submit" className="btn btn-primary btn-large" disabled={busy}>
              {busy ? 'Inscription…' : 'S’inscrire'}
            </button>
          </form>
        )}
      </div>

      <div className="sheet-section">
        <h2 className="section-title section-title-row">
          Registre des inscrits
          <span className="count-mono">
            {String(participants.length).padStart(2, '0')} inscrit
            {participants.length > 1 ? 's' : ''}
          </span>
        </h2>
        <RegisterList participants={participants} />
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Page personnelle                                                    */
/* ------------------------------------------------------------------ */

function PersonalPage({ participantToken }: { participantToken: string }) {
  const [data, setData] = useState<Awaited<ReturnType<typeof api.getMe>> | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [wish, setWish] = useState('');
  const [wishSaved, setWishSaved] = useState(false);
  const [anonymitySaved, setAnonymitySaved] = useState(false);
  const [anonymityError, setAnonymityError] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const result = await api.getMe(participantToken);
      setData(result);
      setWish(result.participant.wish ?? '');
      document.title = `${result.event.title} · Ma page`;
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Une erreur est survenue.');
    }
  }, [participantToken]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loadError) return <ErrorState message={loadError} />;
  if (!data) return <Loading />;

  const { participant, event, receiver, receivedGift } = data;

  const saveWish = async (formEvent: FormEvent) => {
    formEvent.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.updateWish(participantToken, wish.trim());
      setWishSaved(true);
      window.setTimeout(() => setWishSaved(false), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Une erreur est survenue.');
    } finally {
      setBusy(false);
    }
  };

  const toggleAnonymity = async (stayAnonymous: boolean) => {
    setBusy(true);
    setAnonymityError(null);
    try {
      await api.updateAnonymity(participantToken, stayAnonymous);
      await load();
      setAnonymitySaved(true);
      window.setTimeout(() => setAnonymitySaved(false), 2500);
    } catch (err) {
      setAnonymityError(err instanceof Error ? err.message : 'Une erreur est survenue.');
    } finally {
      setBusy(false);
    }
  };

  const toggleGift = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.setMyGift(participantToken, !participant.giftGiven);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Une erreur est survenue.');
    } finally {
      setBusy(false);
    }
  };

  const anonymitySection = (
    <div className="sheet-section">
      <h2 className="section-title">Ton anonymat</h2>
      <PrivacyModeNotice event={event} />
      <label className="checkbox-option anonymity-setting">
        <input
          type="checkbox"
          checked={participant.stayAnonymous}
          disabled={busy}
          onChange={(e) => void toggleAnonymity(e.target.checked)}
        />
        <span>{anonymityLabel(event)}</span>
      </label>
      <p className="section-note" aria-live="polite">
        {anonymitySaved
          ? 'Choix enregistré ✓'
          : participant.stayAnonymous
            ? 'Après la remise, ton destinataire saura que son cadeau est arrivé, pas qui l’a offert.'
            : 'Après la remise, ton destinataire verra ton nom sur sa page.'}
      </p>
      {anonymityError && (
        <p className="form-error" role="alert">
          {anonymityError}
        </p>
      )}
    </div>
  );

  const receivedGiftSection = event.drawn ? (
    <div className="sheet-section">
      <div className="notice-head">
        <h2 className="section-title">Ton cadeau</h2>
        {receivedGift.given && <Stamp tone="green">Remis ✓</Stamp>}
      </div>
      {receivedGift.given ? (
        receivedGift.giver ? (
          <p>
            Ton cadeau vient de{' '}
            <strong>
              {receivedGift.giver.firstName} {receivedGift.giver.lastName}
            </strong>
            .
          </p>
        ) : (
          <p>Ton Secret Santa a remis ton cadeau et préfère rester anonyme.</p>
        )
      ) : (
        <p>Ton cadeau n’a pas encore été signalé comme remis.</p>
      )}
    </div>
  ) : null;

  return (
    <section className="sheet">
      <Garland className="garland-sheet" />
      <EventHeading
        event={event}
        context={`Page de ${participant.firstName} ${participant.lastName}`}
        stamp={
          event.drawn ? (
            participant.giftGiven ? (
              <Stamp tone="green">Cadeau remis</Stamp>
            ) : (
              <Stamp tone="green">Tirage fait</Stamp>
            )
          ) : (
            <Stamp>En attente du tirage</Stamp>
          )
        }
      />

      {!event.drawn || !receiver ? (
        <>
          <div className="sheet-section">
            <h2 className="section-title">Le tirage n’a pas encore eu lieu</h2>
            <p>
              Tu es inscrit. Quand l’organisateur lancera le tirage, reviens sur cette page : le
              nom de la personne à qui tu offres ton cadeau y sera inscrit. Garde ce lien en
              favori.
            </p>
          </div>
          <div className="sheet-section">
            <form className="form" onSubmit={saveWish}>
              <h2 className="section-title">Ton idée de cadeau</h2>
              <Field
                label="Une idée qui te ferait plaisir"
                hint="Seule la personne qui t’a tiré la verra. Modifiable jusqu’au tirage."
              >
                <textarea
                  value={wish}
                  onChange={(e) => setWish(e.target.value)}
                  maxLength={280}
                  rows={2}
                  placeholder="Un livre, du thé, des chaussettes chaudes…"
                />
              </Field>
              {error && (
                <p className="form-error" role="alert">
                  {error}
                </p>
              )}
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {wishSaved ? 'Enregistré ✓' : busy ? 'Enregistrement…' : 'Enregistrer'}
              </button>
            </form>
          </div>
          {anonymitySection}
        </>
      ) : (
        <>
          <div className="sheet-section">
            <h2 className="section-title">Ton destinataire</h2>
            <div className="fold">
              <SnowCanvas density={0.7} />
              <Garland className="garland-fold" />
              <PineTree className="fold-pine" />
              {!revealed ? (
                <div className="fold-closed">
                  <StarMark className="fold-star" />
                  <p className="fold-for">Pour :</p>
                  <p className="fold-hidden" aria-hidden="true">
                    · · · · · · · ·
                  </p>
                  <p className="fold-note">
                    Le nom est dans ce pli. Vérifie que personne ne regarde par-dessus ton épaule.
                  </p>
                  <button
                    type="button"
                    className="btn btn-light btn-large"
                    onClick={() => setRevealed(true)}
                  >
                    Ouvrir le pli
                  </button>
                </div>
              ) : (
                <div className="fold-open">
                  <p className="fold-for">Pour :</p>
                  <p className="receiver-name">
                    {receiver.firstName} {receiver.lastName}
                  </p>
                  {receiver.wish ? (
                    <div className="receiver-wish">
                      <span className="receiver-wish-label">Son idée de cadeau</span>
                      <p>« {receiver.wish} »</p>
                    </div>
                  ) : (
                    <p className="fold-note">
                      {receiver.firstName} n’a pas laissé d’idée. À toi de trouver.
                    </p>
                  )}
                  {event.budget && <p className="fold-budget">Budget : {event.budget}</p>}
                </div>
              )}
            </div>
          </div>

          <div className="sheet-section">
            <div className="notice-head">
              <h2 className="section-title">
                {participant.giftGiven ? 'Cadeau remis' : 'Quand ton cadeau est remis'}
              </h2>
              {participant.giftGiven && <Stamp tone="green">Remis ✓</Stamp>}
            </div>
            <p>
              {participant.giftGiven
                ? event.organizerSeesAssignments
                  ? 'L’organisateur voit les attributions et que ton cadeau est arrivé.'
                  : 'L’organisateur voit que ton cadeau est arrivé. Il ne sait pas à qui tu l’as offert.'
                : event.organizerSeesAssignments
                  ? 'Signale-le ici. L’organisateur voit les attributions et suit les remises dans son tableau.'
                  : 'Signale-le ici. L’organisateur suit les remises sans voir les attributions.'}
            </p>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <button
              type="button"
              className={`btn btn-large ${participant.giftGiven ? 'btn-outline' : 'btn-primary'}`}
              onClick={toggleGift}
              disabled={busy}
            >
              {busy
                ? 'Un instant…'
                : participant.giftGiven
                  ? 'Annuler : pas encore remis'
                  : 'Marquer comme remis'}
            </button>
          </div>
          {anonymitySection}
          {receivedGiftSection}
        </>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Administration                                                      */
/* ------------------------------------------------------------------ */

type AdminAction =
  | { kind: 'draw' }
  | { kind: 'cancel-draw' }
  | { kind: 'delete'; participant: AdminParticipant }
  | { kind: 'regenerate'; participant: AdminParticipant }
  | null;

type TrackingFilter = 'all' | 'pending' | 'given';

function formatShortDate(iso: string | null): string {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(iso));
}

function formatLongDate(giftDate: string): string {
  return new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(`${giftDate}T12:00:00`));
}

/** Jours calendaires entre aujourd’hui et la date de remise (négatif si passée). */
function daysUntil(giftDate: string): number {
  const [year, month, day] = giftDate.split('-').map(Number);
  const target = Date.UTC(year, month - 1, day);
  const now = new Date();
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target - today) / 86_400_000);
}

function joinFirstNames(participants: AdminParticipant[]): string {
  const names = participants.map((participant) => participant.firstName);
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} et ${names[names.length - 1]}`;
}

/**
 * Message de relance prêt à coller. Le site n’a aucune adresse où écrire :
 * l’organisateur l’envoie par son canal habituel.
 */
function reminderMessage(event: PublicEvent, pending: AdminParticipant[]): string {
  const count = pending.length;
  const deadline = event.giftDate ? ` avant le ${formatLongDate(event.giftDate)}` : '';
  const names = joinFirstNames(pending);
  const call =
    count === 1
      ? `${names}, pense à déposer le tien et à le signaler sur ta page personnelle.`
      : `${names}, pensez à déposer le vôtre et à le signaler sur votre page personnelle.`;
  const heading = /^secret santa\b/i.test(event.title)
    ? `« ${event.title} »`
    : `Secret Santa « ${event.title} »`;
  return `${heading} : il reste ${count} cadeau${count > 1 ? 'x' : ''} à remettre${deadline}. ${call} Merci !`;
}

function AdminPage({ adminToken }: { adminToken: string }) {
  const [data, setData] = useState<Awaited<ReturnType<typeof api.getAdmin>> | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [action, setAction] = useState<AdminAction>(null);
  const [filter, setFilter] = useState<TrackingFilter>('all');
  const [reminderCopied, setReminderCopied] = useState(false);
  const [newPersonalLink, setNewPersonalLink] = useState<{
    participant: AdminParticipant;
    url: string;
  } | null>(null);

  const load = useCallback(async () => {
    try {
      const result = await api.getAdmin(adminToken);
      setData(result);
      document.title = `${result.event.title} · Administration`;
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Une erreur est survenue.');
    }
  }, [adminToken]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loadError) return <ErrorState message={loadError} />;
  if (!data) return <Loading />;

  const { event, participants, stats } = data;
  const pending = participants.filter((participant) => !participant.giftGiven);
  const given = participants.filter((participant) => participant.giftGiven);
  const visibleParticipants = participants
    .map((participant, index) => ({ participant, index }))
    .filter(({ participant }) => {
      if (filter === 'pending') return !participant.giftGiven;
      if (filter === 'given') return participant.giftGiven;
      return true;
    });
  const remainingDays = event.giftDate ? daysUntil(event.giftDate) : null;
  const overdue = event.drawn && remainingDays !== null && remainingDays < 0 && pending.length > 0;

  const run = async (operation: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await operation();
      await load();
      setAction(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Une erreur est survenue.');
      setAction(null);
    } finally {
      setBusy(false);
    }
  };

  const confirmAction = () => {
    if (!action) return;
    if (action.kind === 'draw') void run(() => api.draw(adminToken));
    if (action.kind === 'cancel-draw') void run(() => api.cancelDraw(adminToken));
    if (action.kind === 'delete') {
      void run(() => api.deleteParticipant(adminToken, action.participant.id));
    }
    if (action.kind === 'regenerate') {
      const { participant } = action;
      void run(async () => {
        const result = await api.regenerateToken(adminToken, participant.id);
        setNewPersonalLink({
          participant,
          url: absoluteUrl(`/p/${result.participantToken}`),
        });
      });
    }
  };

  const copyReminder = async () => {
    const text = reminderMessage(event, pending);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      textarea.remove();
    }
    setReminderCopied(true);
    window.setTimeout(() => setReminderCopied(false), 2600);
  };

  const markAllPendingReminded = () =>
    run(async () => {
      for (const participant of pending) {
        await api.setParticipantReminded(adminToken, participant.id, true);
      }
    });

  const participantActions = (participant: AdminParticipant) => (
    <>
      {event.drawn && !participant.giftGiven && !participant.remindedAt && (
        <button
          type="button"
          className="text-action"
          disabled={busy}
          onClick={() =>
            void run(() => api.setParticipantReminded(adminToken, participant.id, true))
          }
        >
          Marquer relancé
        </button>
      )}
      {event.drawn && participant.remindedAt && (
        <button
          type="button"
          className="text-action"
          disabled={busy}
          onClick={() =>
            void run(() => api.setParticipantReminded(adminToken, participant.id, false))
          }
        >
          Annuler la relance
        </button>
      )}
      <button
        type="button"
        className="text-action"
        disabled={busy}
        onClick={() => setAction({ kind: 'regenerate', participant })}
      >
        Nouveau lien
      </button>
      {!event.drawn && (
        <button
          type="button"
          className="text-action text-action-danger"
          disabled={busy}
          onClick={() => setAction({ kind: 'delete', participant })}
        >
          Retirer
        </button>
      )}
    </>
  );

  const giftToggle = (participant: AdminParticipant) => (
    <button
      type="button"
      className="check-toggle"
      disabled={busy}
      aria-pressed={participant.giftGiven}
      aria-label={
        participant.giftGiven
          ? `${participant.firstName} ${participant.lastName} : annuler le marquage « cadeau remis »`
          : `${participant.firstName} ${participant.lastName} : marquer le cadeau comme remis`
      }
      onClick={() =>
        void run(() =>
          api.setParticipantGift(adminToken, participant.id, !participant.giftGiven),
        )
      }
      title="Basculer le statut à la main"
    >
      <span
        className={`check-box${participant.giftGiven ? ' is-checked' : ''}`}
        aria-hidden="true"
      >
        {participant.giftGiven ? '✓' : ''}
      </span>
      {participant.giftGiven ? 'Remis' : 'En attente'}
    </button>
  );

  const trackingSection = (
    <div className="sheet-section">
      <h2 className="section-title section-title-row">
        Tableau de suivi des remises
        {overdue && <Stamp>En retard</Stamp>}
        {!overdue && pending.length === 0 && stats.total > 0 && (
          <Stamp tone="green">Tous remis</Stamp>
        )}
      </h2>
      <div className="tally">
        <span className="tally-count">
          {stats.giftsGiven}
          <span className="tally-separator">/</span>
          {stats.total}
        </span>
        <span className="tally-label">
          cadeaux remis
          {pending.length > 0 && (
            <>
              {' · '}
              {pending.length} en attente
            </>
          )}
        </span>
      </div>
      <div
        className="segments"
        role="progressbar"
        aria-valuenow={stats.giftsGiven}
        aria-valuemin={0}
        aria-valuemax={stats.total}
        aria-label="Cadeaux remis"
      >
        {participants.map((participant) => (
          <span
            key={participant.id}
            className={`segment${participant.giftGiven ? ' is-filled' : ''}`}
          />
        ))}
        {stats.total === 0 && <span className="segment" />}
      </div>
      <p className="deadline-line">
        {event.giftDate && remainingDays !== null ? (
          <>
            Remise le {formatLongDate(event.giftDate)}
            {remainingDays > 0 && ` — dans ${remainingDays} j`}
            {remainingDays === 0 && ' — c’est aujourd’hui'}
            {remainingDays < 0 &&
              ` — date passée depuis ${Math.abs(remainingDays)} j`}
            .
          </>
        ) : (
          'Aucune date de remise fixée.'
        )}
      </p>
      <p className="section-note">
        {event.organizerSeesAssignments
          ? 'Tu vois qui offre à qui, comme annoncé aux participants avant leur inscription. Coche la case quand quelqu’un te dit de vive voix que son cadeau est remis, ou laisse chacun le signaler sur sa page personnelle.'
          : 'Tu vois qui a remis son cadeau, jamais à qui il l’a offert. Coche la case quand quelqu’un te le dit de vive voix, ou laisse chacun signaler sa remise sur sa page personnelle.'}
      </p>

      {pending.length > 0 ? (
        <div className="reminder-box">
          <p className="reminder-intro">
            {pending.length} cadeau{pending.length > 1 ? 'x' : ''} en attente. Le site n’a
            aucune adresse où écrire : copie ce message et envoie-le par ton canal habituel,
            puis marque les relances dans le tableau.
          </p>
          <blockquote className="reminder-preview">
            {reminderMessage(event, pending)}
          </blockquote>
          <div className="reminder-actions">
            <button
              type="button"
              className="btn btn-primary btn-small"
              onClick={() => void copyReminder()}
              aria-live="polite"
            >
              {reminderCopied ? 'Message copié ✓' : 'Copier le message de relance'}
            </button>
            <button
              type="button"
              className="btn btn-outline btn-small"
              disabled={busy}
              onClick={() => void markAllPendingReminded()}
            >
              Marquer les en attente comme relancés
            </button>
          </div>
        </div>
      ) : (
        stats.total > 0 && <p className="all-given-note">Tous les cadeaux sont remis.</p>
      )}

      <div className="tracking-filters" role="group" aria-label="Filtrer les participants">
        <button
          type="button"
          className={`filter-btn${filter === 'all' ? ' is-active' : ''}`}
          aria-pressed={filter === 'all'}
          onClick={() => setFilter('all')}
        >
          Tous ({stats.total})
        </button>
        <button
          type="button"
          className={`filter-btn${filter === 'pending' ? ' is-active' : ''}`}
          aria-pressed={filter === 'pending'}
          onClick={() => setFilter('pending')}
        >
          En attente ({pending.length})
        </button>
        <button
          type="button"
          className={`filter-btn${filter === 'given' ? ' is-active' : ''}`}
          aria-pressed={filter === 'given'}
          onClick={() => setFilter('given')}
        >
          Remis ({given.length})
        </button>
      </div>

      {visibleParticipants.length === 0 ? (
        <p className="empty-note">
          {filter === 'pending'
            ? 'Personne en attente.'
            : filter === 'given'
              ? 'Aucun cadeau remis pour le moment.'
              : 'Aucun inscrit.'}
        </p>
      ) : (
        <table
          className={`admin-table tracking-table${
            event.organizerSeesAssignments ? ' has-assignments' : ''
          }`}
        >
          <thead>
            <tr>
              <th scope="col" className="col-number">
                Nº
              </th>
              <th scope="col">Participant</th>
              {event.organizerSeesAssignments && (
                <th scope="col" className="col-receiver-head">
                  Offre à
                </th>
              )}
              <th scope="col">Cadeau</th>
              <th scope="col">Remis le</th>
              <th scope="col">Dernière relance</th>
              <th scope="col" className="col-actions">
                Actions
              </th>
            </tr>
          </thead>
          <tbody>
            {visibleParticipants.map(({ participant, index }) => (
              <tr key={participant.id}>
                <td className="col-number">{String(index + 1).padStart(2, '0')}</td>
                <td className="col-participant">
                  <span className="admin-name">
                    {participant.firstName} {participant.lastName}
                  </span>
                </td>
                {event.organizerSeesAssignments && (
                  <td className="col-receiver" data-label="Offre à">
                    {participant.receiver
                      ? `${participant.receiver.firstName} ${participant.receiver.lastName}`
                      : '—'}
                  </td>
                )}
                <td className="col-gift">{giftToggle(participant)}</td>
                <td className="col-date col-given-at" data-label="Remis le">
                  {formatShortDate(participant.giftGivenAt)}
                </td>
                <td className="col-date col-reminded-at" data-label="Dernière relance">
                  {participant.remindedAt ? formatShortDate(participant.remindedAt) : 'jamais'}
                </td>
                <td className="col-actions">{participantActions(participant)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );

  const drawSection = (
    <div className="sheet-section">
      <h2 className="section-title">Tirage et inscriptions</h2>
      <p className="state-line">
        État :{' '}
        {event.drawn
          ? 'tirage effectué, inscriptions terminées.'
          : event.registrationsOpen
            ? 'inscriptions ouvertes, tirage pas encore lancé.'
            : 'inscriptions fermées, tirage pas encore lancé.'}
      </p>
      <div className="admin-controls">
        {!event.drawn && (
          <>
            <button
              type="button"
              className="btn btn-outline"
              disabled={busy}
              onClick={() =>
                void run(() => api.setRegistrations(adminToken, !event.registrationsOpen))
              }
            >
              {event.registrationsOpen ? 'Fermer les inscriptions' : 'Rouvrir les inscriptions'}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy || participants.length < 3}
              onClick={() => setAction({ kind: 'draw' })}
            >
              Lancer le tirage
            </button>
            {participants.length < 3 && (
              <p className="section-note">
                Il faut au moins 3 participants. Pour l’instant : {participants.length}.
              </p>
            )}
          </>
        )}
        {event.drawn && (
          <button
            type="button"
            className="btn btn-danger-outline"
            disabled={busy}
            onClick={() => setAction({ kind: 'cancel-draw' })}
          >
            Annuler le tirage
          </button>
        )}
      </div>
    </div>
  );

  const participantsSection = (
    <div className="sheet-section">
      <h2 className="section-title section-title-row">
        Participants
        <span className="count-mono">{String(participants.length).padStart(2, '0')}</span>
      </h2>
      <p className="section-note">
        {event.organizerSeesAssignments
          ? 'Le tableau de suivi des remises apparaîtra ici après le tirage, avec la colonne « Offre à ». Pour l’instant, le tirage n’est pas encore fait.'
          : 'Le tableau de suivi des remises apparaîtra ici après le tirage.'}
      </p>
      {participants.length === 0 ? (
        <p className="empty-note">Aucun inscrit. Envoie le lien d’inscription aux participants.</p>
      ) : (
        <table
          className={`admin-table participants-table${
            event.organizerSeesAssignments ? ' has-assignments' : ''
          }`}
        >
          <thead>
            <tr>
              <th scope="col" className="col-number">
                Nº
              </th>
              <th scope="col">Participant</th>
              {event.organizerSeesAssignments && (
                <th scope="col" className="col-receiver-head">
                  Offre à
                </th>
              )}
              <th scope="col" className="col-actions">
                Actions
              </th>
            </tr>
          </thead>
          <tbody>
            {participants.map((participant, index) => (
              <tr key={participant.id}>
                <td className="col-number">{String(index + 1).padStart(2, '0')}</td>
                <td className="col-participant">
                  <span className="admin-name">
                    {participant.firstName} {participant.lastName}
                  </span>
                </td>
                {event.organizerSeesAssignments && (
                  <td className="col-receiver" data-label="Offre à">
                    —
                  </td>
                )}
                <td className="col-actions">{participantActions(participant)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );

  return (
    <section className="sheet">
      <Garland className="garland-sheet" />
      <EventHeading event={event} context="Administration — lien à garder pour toi" />
      <PrivacyModeNotice event={event} />

      {error && (
        <p className="form-error sheet-error" role="alert">
          {error}
        </p>
      )}

      {newPersonalLink && (
        <div className="sheet-section">
          <div className="notice">
            <h2 className="section-title">
              Nouveau lien pour {newPersonalLink.participant.firstName}{' '}
              {newPersonalLink.participant.lastName}
            </h2>
            <p>
              Transmets-le lui par message privé. L’ancien lien ne fonctionne plus. Celui-ci ne
              s’affichera plus après avoir quitté la page.
            </p>
            <LinkBox label="Lien personnel régénéré" url={newPersonalLink.url} />
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setNewPersonalLink(null)}
            >
              Lien transmis
            </button>
          </div>
        </div>
      )}

      {event.drawn ? (
        <>
          {trackingSection}
          {drawSection}
        </>
      ) : (
        <>
          {drawSection}
          {participantsSection}
        </>
      )}

      {action?.kind === 'draw' && (
        <ConfirmModal
          title="Lancer le tirage ?"
          confirmLabel="Lancer le tirage"
          busy={busy}
          onConfirm={confirmAction}
          onCancel={() => setAction(null)}
        >
          <p>
            {participants.length} participants seront tirés au sort. Personne ne tombera sur
            soi-même. Ensuite, les inscriptions seront fermées et chacun verra son destinataire
            sur sa page personnelle.
            {event.organizerSeesAssignments
              ? ' Ton tableau montrera aussi qui offre à qui.'
              : ' Ton tableau ne montrera pas les attributions.'}
          </p>
        </ConfirmModal>
      )}
      {action?.kind === 'cancel-draw' && (
        <ConfirmModal
          title="Annuler le tirage ?"
          confirmLabel="Annuler le tirage"
          danger
          busy={busy}
          onConfirm={confirmAction}
          onCancel={() => setAction(null)}
        >
          <p>
            Les attributions, les statuts « cadeau remis » et les traces de relance seront
            effacés, et les inscriptions rouvriront. Ceux qui avaient déjà vu leur destinataire
            s’en souviendront : le site ne peut rien y faire.
          </p>
        </ConfirmModal>
      )}
      {action?.kind === 'delete' && (
        <ConfirmModal
          title={`Retirer ${action.participant.firstName} ${action.participant.lastName} ?`}
          confirmLabel="Retirer"
          danger
          busy={busy}
          onConfirm={confirmAction}
          onCancel={() => setAction(null)}
        >
          <p>Son inscription et son lien personnel seront supprimés.</p>
        </ConfirmModal>
      )}
      {action?.kind === 'regenerate' && (
        <ConfirmModal
          title={`Nouveau lien pour ${action.participant.firstName} ?`}
          confirmLabel="Régénérer le lien"
          busy={busy}
          onConfirm={confirmAction}
          onCancel={() => setAction(null)}
        >
          <p>
            Son ancien lien personnel cessera de fonctionner. Le nouveau s’affichera une seule
            fois, à toi de le lui transmettre.
          </p>
        </ConfirmModal>
      )}
    </section>
  );
}
