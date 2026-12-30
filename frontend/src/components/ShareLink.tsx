import { useState } from 'react';
import { Copy, QrCode, Share2 } from 'lucide-react';
import { Qr } from './GoldPass';
import { Dialog, toast } from './ui';
import { useT } from '../lib/i18n';
import type { Member } from '../lib/types';

/** A family member's private check-in link, as a QR to scan or a link to send. */
export function ShareLink({ member }: { member: Member }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const url = `${window.location.origin}/f/${member.link}`;
  const canShare = typeof navigator.share === 'function';

  return (
    <>
      <button type="button" className="btn-line mt-3 w-full" onClick={() => setOpen(true)}>
        <QrCode className="h-4 w-4" />
        {t('shareLink')}
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title={`${t('shareLink')}: ${member.name}`}>
        <p className="text-muted">{t('shareExplain', { name: member.name })}</p>
        <div className="mx-auto mt-4 w-52 rounded-2xl bg-white p-3">
          <Qr value={url} label={`QR code for ${member.name}'s check-in link`} className="block h-full w-full" />
        </div>
        <p className="mt-3 break-all rounded-xl border border-line px-3 py-2 text-xs text-muted">{url}</p>
        <div className="mt-4 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            className="btn-gold"
            onClick={() => {
              navigator.clipboard
                ?.writeText(url)
                .then(() => toast(t('linkCopied')))
                .catch(() => {});
            }}
          >
            <Copy className="h-4 w-4" />
            {t('copyLink')}
          </button>
          {canShare && (
            <button type="button" className="btn-line" onClick={() => void navigator.share({ title: 'TTD Smart Queue', url }).catch(() => {})}>
              <Share2 className="h-4 w-4" />
              {t('shareNow')}
            </button>
          )}
        </div>
      </Dialog>
    </>
  );
}
