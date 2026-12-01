import { SiteFooter, SiteHeader } from '@/components/site/site-shell';
import '../community-page.css';

/**
 * Slug que não existe, comunidade privada e demo (#416): a mesma tela, sem
 * dizer se a comunidade existe. A prancha (Si-01, "Privada") usa esta frase.
 */
export default function CommunityNotFound() {
  return (
    <>
      <SiteHeader primary={null} signedIn={false} />
      <main id="top" className="wrap invite-main">
        <section className="invite-card card" aria-labelledby="nf-h" data-enter>
          <h1 id="nf-h" className="t-card">
            Código ou link inválido
          </h1>
          <p className="muted">Peça um novo à equipe.</p>
        </section>
      </main>
      <SiteFooter close={null} />
    </>
  );
}
