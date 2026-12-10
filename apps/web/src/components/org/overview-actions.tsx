'use client';

import Link from 'next/link';
import { Megaphone, Plus } from 'lucide-react';
import { panelHref, panelSections } from '@fatia/api-client';
import { headerButtonClass } from '@/components/layout/tab-header';
import { Button, buttonVariants } from '@/components/ui/button';
import { AnnouncementEditor } from './announcement-editor';
import { useOrgGroup } from './org-shell';
import { PanelActions } from './panel-actions';
import { useOptionalSidePanel } from './side-panel';

/** As ações padrão do painel, só na Visão geral (Pn-01): Comunicado e Novo plano. */
export function OverviewActions() {
  const g = useOrgGroup();
  // Fora da moldura (teste da página) não há painel lateral, nem Comunicado.
  const painel = useOptionalSidePanel();
  const pode = new Set(panelSections(g.role).map((s) => s.section));
  const abrirComunicado = () =>
    painel?.open({
      title: 'Novo comunicado',
      subtitle: `Mural de ${g.name}`,
      body: <AnnouncementEditor group={g} onDone={() => painel?.close()} />,
    });
  const novoPlano = panelHref(g.id, 'content');
  return (
    <PanelActions
      mobile={
        pode.has('content') ? (
          <Link href={novoPlano} aria-label="Novo plano" className={headerButtonClass('lime')}>
            <Plus size={20} aria-hidden />
          </Link>
        ) : null
      }
    >
      {painel && pode.has('announcements') && (
        <Button variant="outline" size="bar" onClick={abrirComunicado}>
          <Megaphone aria-hidden /> Comunicado
        </Button>
      )}
      {pode.has('content') && (
        <Link href={novoPlano} className={buttonVariants({ size: 'bar' })}>
          <Plus aria-hidden /> Novo plano
        </Link>
      )}
    </PanelActions>
  );
}
