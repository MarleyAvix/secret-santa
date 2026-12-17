import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

/** Étoile à huit branches, motif d'imprimerie du site. */
export function StarMark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path
        d="M24 2 L28.5 19.5 L46 24 L28.5 28.5 L24 46 L19.5 28.5 L2 24 L19.5 19.5 Z"
        fill="currentColor"
      />
      <circle cx="24" cy="24" r="3" fill="var(--paper)" />
    </svg>
  );
}

/**
 * Guirlande dessinée à la main : un fil en festons, de petites ampoules
 * rouge brique, ocre et crème pendues à de courts pendentifs. Construite en
 * segments répétés pour garder ses proportions quelle que soit la largeur ;
 * la profondeur du feston et l'ordre des couleurs varient d'un segment à
 * l'autre, comme accrochée sans règle.
 */
const GARLAND_BULBS = [
  { x: 21, y: 18 },
  { x: 49, y: 26 },
  { x: 80, y: 29 },
  { x: 111, y: 26 },
  { x: 139, y: 18 },
];
const GARLAND_COLORS = ['bulb-red', 'bulb-ochre', 'bulb-cream', 'bulb-red', 'bulb-ochre'];

export function Garland({ className = '' }: { className?: string }) {
  const segments = Array.from({ length: 9 }, (_, index) => index);
  return (
    <div className={`garland ${className}`} aria-hidden="true">
      {segments.map((segment) => {
        const deep = segment % 2 === 0;
        const controlY = deep ? 52 : 42;
        const scaleY = deep ? 1 : 0.8;
        return (
          <svg
            key={segment}
            className="garland-segment"
            viewBox="0 0 160 58"
            focusable="false"
          >
            <path
              className="garland-wire"
              d={`M-6 5 Q80 ${controlY} 166 5`}
              fill="none"
            />
            {GARLAND_BULBS.map((bulb, index) => {
              const y = 5 + (bulb.y - 5) * scaleY;
              const color = GARLAND_COLORS[(index + segment) % GARLAND_COLORS.length];
              return (
                <g
                  key={index}
                  className="garland-bulb"
                  style={{ animationDelay: `${((segment * 0.9 + index * 0.55) % 4.8).toFixed(2)}s` }}
                >
                  <line className="garland-drop" x1={bulb.x} y1={y} x2={bulb.x} y2={y + 7} />
                  <rect
                    className="garland-socket"
                    x={bulb.x - 2.4}
                    y={y + 6}
                    width="4.8"
                    height="4"
                  />
                  <circle className={color} cx={bulb.x} cy={y + 16} r="6" />
                  <circle className="bulb-glint" cx={bulb.x - 2} cy={y + 13.6} r="1.5" />
                </g>
              );
            })}
          </svg>
        );
      })}
    </div>
  );
}

/**
 * Sapin en linogravure : silhouette dentelée asymétrique, hachures crème,
 * étoile à huit branches au sommet, boules plates et guirlande en pointillés.
 * Pas de dégradé, pas de contour mou : un tampon encreur.
 */
export function PineTree({ className = '' }: { className?: string }) {
  const clipId = useId().replace(/[^a-zA-Z0-9]/g, '');
  const silhouette =
    'M112 40 L134 80 L117 74 L147 110 L124 102 L161 142 L133 132 L176 174 L143 162 ' +
    'L189 206 L153 192 L199 237 L23 237 L58 195 L31 205 L69 165 L43 175 L82 137 ' +
    'L57 145 L93 107 L72 113 L98 78 L83 84 Z';
  const hatches: Array<[number, number, number, number]> = [
    [96, 84, 118, 76], [88, 104, 116, 94], [118, 112, 140, 103],
    [76, 132, 108, 120], [116, 138, 148, 127], [64, 162, 100, 149],
    [112, 166, 152, 153], [52, 194, 94, 180], [110, 198, 158, 184],
    [44, 222, 92, 208], [108, 224, 166, 209], [96, 58, 112, 51],
  ];
  const baubles: Array<{ x: number; y: number; r: number; tone: string }> = [
    { x: 104, y: 96, r: 5.5, tone: 'bulb-red' },
    { x: 130, y: 124, r: 5, tone: 'bulb-ochre' },
    { x: 82, y: 140, r: 6, tone: 'bulb-cream' },
    { x: 148, y: 162, r: 5.5, tone: 'bulb-red' },
    { x: 70, y: 186, r: 5, tone: 'bulb-ochre' },
    { x: 118, y: 184, r: 6, tone: 'bulb-red' },
    { x: 162, y: 206, r: 5, tone: 'bulb-cream' },
    { x: 52, y: 218, r: 5.5, tone: 'bulb-red' },
    { x: 102, y: 222, r: 5, tone: 'bulb-ochre' },
  ];
  const snowDots: Array<[number, number, number]> = [
    [88, 82, 2], [138, 106, 2.2], [64, 144, 2], [166, 170, 2.2],
    [40, 204, 2], [186, 202, 2], [112, 132, 1.8], [92, 204, 1.8],
  ];
  return (
    <svg className={`pine-tree ${className}`} viewBox="0 0 220 292" aria-hidden="true" focusable="false">
      <defs>
        <clipPath id={clipId}>
          <path d={silhouette} />
        </clipPath>
      </defs>
      {/* Étoile du sommet, même motif que le reste du site */}
      <path
        className="pine-star"
        d="M112 4 L116.5 20.5 L133 25 L116.5 29.5 L112 46 L107.5 29.5 L91 25 L107.5 20.5 Z"
      />
      <circle className="pine-star-center" cx="112" cy="25" r="2.6" />
      {/* Silhouette et hachures */}
      <path className="pine-body" d={silhouette} />
      <g clipPath={`url(#${clipId})`}>
        {hatches.map(([x1, y1, x2, y2], index) => (
          <line key={index} className="pine-hatch" x1={x1} y1={y1} x2={x2} y2={y2} />
        ))}
        {/* Guirlande en pointillés accrochée aux branches */}
        <path className="pine-garland" d="M62 108 Q112 138 164 102" fill="none" />
        <path className="pine-garland" d="M46 158 Q112 194 180 150" fill="none" />
        <path className="pine-garland" d="M36 210 Q112 244 190 204" fill="none" />
      </g>
      {snowDots.map(([cx, cy, r], index) => (
        <circle key={index} className="pine-snow" cx={cx} cy={cy} r={r} />
      ))}
      {baubles.map((bauble, index) => (
        <g key={index}>
          <line
            className="pine-bauble-string"
            x1={bauble.x}
            y1={bauble.y - bauble.r - 6}
            x2={bauble.x}
            y2={bauble.y - bauble.r}
          />
          <circle className={bauble.tone} cx={bauble.x} cy={bauble.y} r={bauble.r} />
          <circle className="bulb-glint" cx={bauble.x - 1.8} cy={bauble.y - 1.8} r="1.4" />
        </g>
      ))}
      {/* Tronc et sol enneigé */}
      <path className="pine-trunk" d="M103 237 L121 237 L118 262 L106 262 Z" />
      <path className="pine-ground" d="M14 266 Q62 256 112 264 Q164 272 208 262" fill="none" />
      <path className="pine-ground pine-ground-faint" d="M34 278 Q104 270 186 276" fill="none" />
      <circle className="pine-snow" cx="30" cy="252" r="2" />
      <circle className="pine-snow" cx="196" cy="250" r="2.2" />
      <circle className="pine-snow" cx="168" cy="282" r="1.8" />
    </svg>
  );
}

/**
 * Neige qui tombe, dosée : flocons peu nombreux, petits et lents, pensés
 * pour les fonds vert pin. Coupée si l'utilisateur préfère réduire les
 * animations (les points de neige imprimés du motif restent), en pause
 * quand l'onglet est caché, densité réduite sur petit écran.
 */
export function SnowCanvas({ density = 1 }: { density?: number }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const parent = canvas?.parentElement;
    if (!canvas || !parent) return;
    const context = canvas.getContext('2d');
    if (!context) return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let width = 0;
    let height = 0;
    let frame = 0;
    let lastTime = 0;
    let running = false;

    type Flake = {
      x: number;
      y: number;
      radius: number;
      speed: number;
      sway: number;
      phase: number;
      alpha: number;
    };
    let flakes: Flake[] = [];

    const seed = () => {
      const area = width * height;
      const count = Math.max(
        14,
        Math.min(72, Math.round((area / 15000) * density)),
      );
      flakes = Array.from({ length: count }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        radius: 0.8 + Math.random() * 1.5,
        speed: 13 + Math.random() * 22,
        sway: 6 + Math.random() * 14,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.3 + Math.random() * 0.5,
      }));
    };

    const resize = () => {
      const rect = parent.getBoundingClientRect();
      width = Math.max(1, Math.round(rect.width));
      height = Math.max(1, Math.round(rect.height));
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      seed();
    };

    const draw = (time: number) => {
      if (!running) return;
      const delta = Math.min(0.05, lastTime ? (time - lastTime) / 1000 : 0.016);
      lastTime = time;
      context.clearRect(0, 0, width, height);
      for (const flake of flakes) {
        flake.y += flake.speed * delta;
        flake.phase += delta * 0.7;
        if (flake.y > height + 4) {
          flake.y = -4;
          flake.x = Math.random() * width;
        }
        const x = flake.x + Math.sin(flake.phase) * flake.sway * 0.35;
        context.beginPath();
        context.arc(x, flake.y, flake.radius, 0, Math.PI * 2);
        context.fillStyle = `rgba(244, 239, 227, ${flake.alpha.toFixed(2)})`;
        context.fill();
      }
      frame = window.requestAnimationFrame(draw);
    };

    const start = () => {
      if (running || motionQuery.matches || document.hidden) return;
      running = true;
      lastTime = 0;
      frame = window.requestAnimationFrame(draw);
    };
    const stop = () => {
      running = false;
      window.cancelAnimationFrame(frame);
      context.clearRect(0, 0, width, height);
    };
    const onVisibility = () => {
      if (document.hidden) stop();
      else start();
    };
    const onMotionChange = () => {
      if (motionQuery.matches) stop();
      else start();
    };

    resize();
    start();
    const observer = new ResizeObserver(resize);
    observer.observe(parent);
    document.addEventListener('visibilitychange', onVisibility);
    motionQuery.addEventListener('change', onMotionChange);
    return () => {
      stop();
      observer.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      motionQuery.removeEventListener('change', onMotionChange);
    };
  }, [density]);

  return <canvas ref={canvasRef} className="snow-canvas" aria-hidden="true" />;
}

/** Tampon de statut, légèrement de travers, comme posé à la main. */
export function Stamp({
  children,
  tone = 'red',
}: {
  children: ReactNode;
  tone?: 'red' | 'green';
}) {
  return <span className={`stamp stamp-${tone}`}>{children}</span>;
}

export function CopyButton({ text, label = 'Copier' }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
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
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2200);
  };
  return (
    <button type="button" className="btn btn-small" onClick={copy} aria-live="polite">
      {copied ? 'Copié ✓' : label}
    </button>
  );
}

export function ShareButton({ url, title }: { url: string; title: string }) {
  if (typeof navigator === 'undefined' || !('share' in navigator)) return null;
  const share = async () => {
    try {
      await navigator.share({ title, url });
    } catch {
      // Partage annulé par l'utilisateur : rien à faire.
    }
  };
  return (
    <button type="button" className="btn btn-small btn-outline" onClick={share}>
      Partager
    </button>
  );
}

export function LinkBox({
  label,
  url,
  shareTitle,
  warning,
}: {
  label: string;
  url: string;
  shareTitle?: string;
  warning?: string;
}) {
  return (
    <div className={`link-box${warning ? ' link-box-warning' : ''}`}>
      <span className="link-box-label">{label}</span>
      <code className="link-box-url">{url}</code>
      <div className="link-box-actions">
        <CopyButton text={url} label="Copier le lien" />
        {shareTitle ? <ShareButton url={url} title={shareTitle} /> : null}
      </div>
      {warning ? <p className="link-box-warning-text">{warning}</p> : null}
    </div>
  );
}

export function ConfirmModal({
  title,
  children,
  confirmLabel,
  danger,
  busy,
  onConfirm,
  onCancel,
}: {
  title: string;
  children: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  return (
    <div className="modal-backdrop" role="presentation" onClick={onCancel}>
      <div
        className="modal"
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
      >
        <h2 className="modal-title">{title}</h2>
        <div className="modal-body">{children}</div>
        <div className="modal-actions">
          <button type="button" className="btn btn-outline" onClick={onCancel} disabled={busy}>
            Retour
          </button>
          <button
            type="button"
            className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`}
            onClick={onConfirm}
            disabled={busy}
            autoFocus
          >
            {busy ? 'Un instant…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Ligne d'imprimerie : date de remise et temps restant, en mono. */
export function Countdown({ giftDate }: { giftDate: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const target = new Date(`${giftDate}T12:00:00`).getTime();
  const diff = target - now;
  const formatted = new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(`${giftDate}T12:00:00`));

  if (diff <= 0) {
    return <p className="countdown">Remise des cadeaux : {formatted}. C’est aujourd’hui.</p>;
  }
  const days = Math.floor(diff / 86_400_000);
  const hours = Math.floor((diff % 86_400_000) / 3_600_000);
  const minutes = Math.floor((diff % 3_600_000) / 60_000);
  const parts: string[] = [];
  if (days > 0) parts.push(`${days} j`);
  if (hours > 0) parts.push(`${hours} h`);
  if (days === 0) parts.push(`${minutes} min`);
  return (
    <p className="countdown">
      Remise : {formatted} — dans {parts.join(' ')}
    </p>
  );
}

export function Loading() {
  return (
    <div className="sheet state-sheet" role="status">
      <Garland className="garland-sheet" />
      <StarMark className="state-star" />
      <p className="state-mono">Chargement…</p>
    </div>
  );
}

export function ErrorState({ message }: { message: string }) {
  return (
    <div className="sheet state-sheet" role="alert">
      <Garland className="garland-sheet" />
      <Stamp>Lien introuvable</Stamp>
      <h1 className="state-title">Ce lien ne mène nulle part</h1>
      <p>{message}</p>
      <p>
        Vérifie que le lien est complet. Ils sont longs et personnels : un copier-coller coupé
        suffit à les casser.
      </p>
      <a className="btn btn-primary" href="/">
        Organiser un Secret Santa
      </a>
    </div>
  );
}
