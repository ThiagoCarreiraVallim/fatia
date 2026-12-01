import { Link2 } from 'lucide-react';
import { SiteFooter, SiteHeader } from '@/components/site/site-shell';
import '../community-page.css';

/**
 * Slug que não existe, comunidade privada e demo (#416): o cartão do estado
 * "Privada" da Si-01, sem a capa nem o nome, para não dizer se a comunidade
 * existe.
 */
export default function CommunityNotFound() {
  return (
    <>
      <SiteHeader signedIn={false} />
      <main id="top" className="cv">
        <div className="cp-nf">
          <div className="card pop">
            <span className="chipic">
              <Link2 size={20} aria-hidden />
            </span>
            <h1 className="h2">Código ou link inválido</h1>
            <span className="b2">Peça um novo à equipe.</span>
          </div>
        </div>
      </main>
      <SiteFooter close={null} />
    </>
  );
}
