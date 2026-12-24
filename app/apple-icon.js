import { ImageResponse } from 'next/og';
export const size = { width: 180, height: 180 };
export const contentType = 'image/png';
export default function AppleIcon() {
  return new ImageResponse(
    (<div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#16a34a', borderRadius: 36 }}>
      <div style={{ width: 112, height: 112, borderRadius: 999, background: '#111827', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '4px solid rgba(255,255,255,0.5)' }}>
        <div style={{ width: 62, height: 62, borderRadius: 999, background: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 42, fontWeight: 800, color: '#111827' }}>8</div>
      </div>
    </div>),
    size
  );
}
