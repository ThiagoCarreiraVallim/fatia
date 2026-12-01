import { ImageResponse } from 'next/og';
import { COMMUNITY_SHORT_HOST } from '@fatia/api-client';
import { fetchPublicCommunity } from '@/lib/community-page.server';

export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const alt = 'Comunidade no Fatia';

/**
 * A prévia ao compartilhar (WhatsApp, Instagram), 1200×630 (#416): a capa da
 * comunidade, "<Nome> no Fatia", membros e o endereço curto. Comunidade que
 * não é pública ganha a imagem neutra do Fatia, sem nome.
 */
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const r = await fetchPublicCommunity(slug);
  const c = r === 'unavailable' ? null : r;
  const brand = c?.brandColor ?? '#ff7a1a';
  const line = c
    ? `${c.members === null ? 'Comunidade nova' : `${c.members} membros`} · ${COMMUNITY_SHORT_HOST}/${c.slug}`
    : COMMUNITY_SHORT_HOST;
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        position: 'relative',
        background: `linear-gradient(150deg, ${brand}, #120a04 80%)`,
        color: '#fff',
      }}
    >
      {c?.coverUrl && (
        <img
          src={c.coverUrl}
          alt=""
          width={1200}
          height={630}
          style={{ position: 'absolute', inset: 0, objectFit: 'cover' }}
        />
      )}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'flex-end',
          padding: 64,
          background: 'linear-gradient(180deg, rgba(0,0,0,0.05) 30%, rgba(0,0,0,0.8))',
        }}
      >
        <div style={{ fontSize: 72, fontWeight: 700, letterSpacing: -2, lineHeight: 1.05 }}>
          {c ? `${c.name} no Fatia` : 'Fatia'}
        </div>
        <div style={{ fontSize: 32, marginTop: 16, color: 'rgba(255,255,255,0.85)' }}>{line}</div>
      </div>
    </div>,
    size,
  );
}
