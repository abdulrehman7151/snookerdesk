const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#16a34a"/><rect x="4" y="4" width="56" height="56" rx="11" fill="none" stroke="#ffffff" stroke-width="2.5" opacity="0.85"/><circle cx="32" cy="32" r="19" fill="#111827"/><circle cx="32" cy="32" r="10.5" fill="#ffffff"/><text x="32" y="37.5" font-family="Arial, Helvetica, sans-serif" font-size="15" font-weight="800" fill="#111827" text-anchor="middle">8</text><ellipse cx="25" cy="21" rx="6" ry="3.6" fill="#ffffff" opacity="0.28" transform="rotate(-28 25 21)"/></svg>`;
export function GET() {
  return new Response(svg, { headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=86400' } });
}
