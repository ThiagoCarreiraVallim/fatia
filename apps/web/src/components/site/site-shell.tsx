import { SITE_URL } from '@/lib/community-page';
import { signInHref } from '@/lib/next-path';

/**
 * Cabeçalho e rodapé das páginas públicas da web em fat.ia.br (#416): o mesmo
 * menu e o mesmo rodapé do site (`apps/site/src/components/site/`, #415), com
 * os links apontando para o site. A ação principal muda por página.
 */
export type SiteAction = { label: string; href: string };

const NAV = [
  { href: `${SITE_URL}/`, label: 'App' },
  { href: `${SITE_URL}/#equipes`, label: 'Equipes' },
  { href: `${SITE_URL}/planos/`, label: 'Planos' },
  { href: `${SITE_URL}/ajuda/`, label: 'Ajuda' },
];

function Logo() {
  return (
    <a className="nav__logo" href={`${SITE_URL}/`} aria-label="Fatia">
      {/* eslint-disable-next-line @next/next/no-img-element -- ícone fixo de 24 px */}
      <img src="/icons/icon-48.png" width={24} height={24} alt="" />
      <span className="logo__name" aria-hidden>
        Fatia
      </span>
    </a>
  );
}

export function SiteHeader({
  primary,
  signedIn,
}: {
  primary: SiteAction | null;
  signedIn: boolean;
}) {
  return (
    <header className="nav">
      <div className="wrap nav__bar">
        <a className="skip-link" href="#top">
          Pular para o conteúdo
        </a>
        <Logo />
        <nav className="nav__links" aria-label="Principal">
          {NAV.map((l) => (
            <a key={l.label} className="nav__link" href={l.href}>
              {l.label}
            </a>
          ))}
        </nav>
        <div className="nav__actions">
          {signedIn ? (
            <a className="nav__link" href="/">
              Abrir o app
            </a>
          ) : (
            <a className="nav__link" href={signInHref(null)}>
              Entrar
            </a>
          )}
          {primary && (
            <a className="btn btn--primary btn--sm" href={primary.href}>
              {primary.label}
            </a>
          )}
          <details className="nav__menu">
            <summary aria-label="Abrir o menu">
              <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
                <path
                  d="M2 5h14M2 13h14"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
              </svg>
            </summary>
            <nav className="nav__sheet" aria-label="Menu">
              {NAV.map((l) => (
                <a key={l.label} href={l.href}>
                  {l.label}
                </a>
              ))}
              <a href={signedIn ? '/' : signInHref(null)}>{signedIn ? 'Abrir o app' : 'Entrar'}</a>
            </nav>
          </details>
        </div>
      </div>
    </header>
  );
}

const COLUMNS = [
  {
    title: 'Produto',
    links: [
      { href: `${SITE_URL}/`, label: 'O app' },
      { href: `${SITE_URL}/planos/`, label: 'Planos' },
      { href: `${SITE_URL}/claude-connect/`, label: 'Conectar sua IA' },
    ],
  },
  {
    title: 'Equipes',
    links: [
      { href: `${SITE_URL}/academias/`, label: 'Academias' },
      { href: `${SITE_URL}/personais/`, label: 'Personais e nutris' },
      { href: `${SITE_URL}/criadores/`, label: 'Criadores' },
    ],
  },
  {
    title: 'Ajuda',
    links: [
      { href: `${SITE_URL}/ajuda/`, label: 'Central de ajuda' },
      { href: `${SITE_URL}/docs/`, label: 'Documentação' },
    ],
  },
  {
    title: 'Legal',
    links: [
      { href: '/terms', label: 'Termos' },
      { href: '/privacy', label: 'Privacidade' },
      { href: `${SITE_URL}/apagar-conta/`, label: 'Apagar conta' },
    ],
  },
];

export function SiteFooter({
  close,
}: {
  /** O fechamento `close-type` do site: título, uma linha e a ação da página. */
  close: { title: string; line: string; action: SiteAction | null } | null;
}) {
  return (
    <footer className="footer" aria-labelledby={close ? 'close-h' : undefined}>
      <div className="wrap">
        {close && (
          <div className="footer__close">
            <h2 id="close-h" className="t-h2">
              {close.title}
            </h2>
            <p className="t-lead muted">{close.line}</p>
            {close.action && (
              <a className="btn btn--primary" href={close.action.href}>
                {close.action.label}
              </a>
            )}
          </div>
        )}
        <div className="footer__cols">
          <div>
            <Logo />
            <p className="t-small muted">
              Nutrição e treino com comida brasileira, para quem treina e para quem acompanha.
            </p>
          </div>
          {COLUMNS.map((c) => (
            <div key={c.title}>
              <h3>{c.title}</h3>
              <ul>
                {c.links.map((l) => (
                  <li key={l.label}>
                    <a href={l.href}>{l.label}</a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="footer__legal muted">© {new Date().getFullYear()} Fatia</div>
      </div>
    </footer>
  );
}
