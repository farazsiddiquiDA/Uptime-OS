import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { CheckCircle2, Clock, MapPin, ShieldCheck } from 'lucide-react';
import type { GatePassItem } from '../types/uptime';

interface QrCodeDisplayProps {
  gatePass: GatePassItem;
  viewerRole: 'buyer' | 'supplier';
  onAgreeCollection?: (gatePassId: number) => void;
  agreeing?: boolean;
}

export function QrCodeDisplay({
  gatePass,
  viewerRole,
  onAgreeCollection,
  agreeing,
}: QrCodeDisplayProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  useEffect(() => {
    let mounted = true;
    if (gatePass.status === 'active' && gatePass.qrToken) {
      const payload = JSON.stringify({
        passCode: gatePass.passCode,
        token: gatePass.qrToken,
        requestId: gatePass.requestId,
      });
      QRCode.toDataURL(payload, { width: 220, margin: 2 })
        .then((url) => {
          if (mounted) setQrDataUrl(url);
        })
        .catch(() => {
          if (mounted) setQrDataUrl('');
        });
    } else {
      setQrDataUrl('');
    }
    return () => {
      mounted = false;
    };
  }, [gatePass.passCode, gatePass.qrToken, gatePass.requestId, gatePass.status]);

  const needsMyAgreement =
    (viewerRole === 'buyer' && !gatePass.buyerAgreed) ||
    (viewerRole === 'supplier' && !gatePass.supplierAgreed);

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <p className="text-xs font-medium text-slate-500">Digital Gate Pass</p>
          <h4 className="mt-0.5 font-mono text-lg font-semibold text-slate-900 tabular-nums">
            {gatePass.passCode}
          </h4>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
          {gatePass.status === 'verified_collected' ? (
            <>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              Verified & Collected
            </>
          ) : gatePass.status === 'active' ? (
            <>
              <ShieldCheck className="h-4 w-4 text-sky-600" />
              Active for Pickup
            </>
          ) : (
            <>
              <Clock className="h-4 w-4 text-amber-600" />
              Awaiting Collection Agreement
            </>
          )}
        </span>
      </div>

      <div className="mt-4 grid gap-5 md:grid-cols-[1fr_auto]">
        <div className="space-y-2.5 text-sm">
          <div>
            <span className="text-xs text-slate-500">Part & Quantity</span>
            <p className="font-medium text-slate-900">
              {gatePass.partSummary} <span className="font-mono tabular-nums">× {gatePass.quantity}</span>
            </p>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <span className="text-xs text-slate-500">Buyer</span>
              <p className="text-slate-800">{gatePass.buyerLabel}</p>
            </div>
            <div>
              <span className="text-xs text-slate-500">Supplier</span>
              <p className="text-slate-800">{gatePass.supplierLabel}</p>
            </div>
          </div>
          <div className="flex items-start gap-1.5 text-slate-700">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
            <span>{gatePass.collectionLocation}</span>
          </div>
          <div className="text-xs text-slate-500 tabular-nums">
            Valid until: {new Date(gatePass.validUntil).toLocaleString()}
          </div>

          <div className="pt-1 text-xs text-slate-600">
            Agreement: Buyer {gatePass.buyerAgreed ? 'Confirmed' : 'Pending'} · Supplier{' '}
            {gatePass.supplierAgreed ? 'Confirmed' : 'Pending'}
          </div>

          {needsMyAgreement && onAgreeCollection && (
            <button
              type="button"
              disabled={agreeing}
              onClick={() => onAgreeCollection(gatePass.id)}
              className="mt-2 inline-flex items-center justify-center rounded-lg bg-sky-700 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-800 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {agreeing ? 'Confirming...' : 'Confirm Collection Arrangement'}
            </button>
          )}

          <p className="pt-2 text-xs text-slate-500">
            Notice: A gate pass is collection authorization only — not proof of payment or legal ownership. Final release remains subject to supplier authorization.
          </p>
        </div>

        <div className="flex flex-col items-center justify-center rounded-lg border border-slate-200 bg-slate-50 p-3 min-w-[200px]">
          {gatePass.status === 'active' && qrDataUrl ? (
            <>
              <img
                src={qrDataUrl}
                alt={`QR Code for gate pass ${gatePass.passCode}`}
                referrerPolicy="no-referrer"
                className="h-40 w-40 rounded bg-white p-1"
              />
              {gatePass.qrToken && (
                <div className="mt-2 text-center">
                  <p className="text-[11px] text-slate-500">Verification Token</p>
                  <p className="font-mono text-xs font-medium text-slate-800 select-all">
                    {gatePass.qrToken}
                  </p>
                </div>
              )}
            </>
          ) : gatePass.status === 'verified_collected' ? (
            <div className="py-6 text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
              <p className="mt-2 text-xs font-semibold text-emerald-800">Pass Redeemed</p>
            </div>
          ) : (
            <div className="py-6 px-3 text-center">
              <Clock className="mx-auto h-8 w-8 text-amber-600" />
              <p className="mt-2 text-xs text-slate-600">
                QR activates once both parties confirm collection terms.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
