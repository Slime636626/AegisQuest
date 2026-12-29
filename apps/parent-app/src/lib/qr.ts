import QRCode from 'qrcode';

const qrCache = new Map<string, string>();

export function getCachedQrSvg(payload: string): string | null {
  return qrCache.get(payload) ?? null;
}

export async function renderQrSvg(payload: string): Promise<string> {
  const key = payload ?? '';
  const cached = qrCache.get(key);
  if (cached) return cached;

  const svg = await QRCode.toString(key, {
    type: 'svg',
    margin: 2,
    width: 220,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#141413',
      light: '#FFFFFF',
    },
  });
  qrCache.set(key, svg);
  return svg;
}
