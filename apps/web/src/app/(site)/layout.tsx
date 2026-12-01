import localFont from 'next/font/local';
import './site.css';

/**
 * As páginas da web que o site (`fat.ia.br`) manda para cá (#416): a página
 * pública da comunidade e o link de convite. Sem login obrigatório e com a
 * casca do site (Schibsted Grotesk, a paleta e o cabeçalho de #415); o
 * cabeçalho e o rodapé ficam em cada página, porque a ação principal muda.
 */
const schibsted = localFont({
  src: '../fonts/schibsted-grotesk-latin.woff2',
  weight: '400 900',
  variable: '--font-schibsted',
  display: 'swap',
});

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return <div className={`site ${schibsted.variable}`}>{children}</div>;
}
