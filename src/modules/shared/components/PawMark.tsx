// Huella plana de una sola tinta — la marca de la app (reemplaza el emoji 🐾).
// Toma el color del texto: el contenedor .brand-mark la pinta de terracota.
export function PawMark({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <ellipse cx="5.2" cy="10.4" rx="2.1" ry="2.6" transform="rotate(-18 5.2 10.4)" />
      <ellipse cx="9.3" cy="5.6" rx="2.2" ry="2.8" transform="rotate(-6 9.3 5.6)" />
      <ellipse cx="14.7" cy="5.6" rx="2.2" ry="2.8" transform="rotate(6 14.7 5.6)" />
      <ellipse cx="18.8" cy="10.4" rx="2.1" ry="2.6" transform="rotate(18 18.8 10.4)" />
      <path d="M12 11.2c-2.7 0-5.6 3.4-5.6 6.2 0 1.8 1.3 2.8 2.9 2.8 1.2 0 1.8-.6 2.7-.6s1.5.6 2.7.6c1.6 0 2.9-1 2.9-2.8 0-2.8-2.9-6.2-5.6-6.2z" />
    </svg>
  );
}
