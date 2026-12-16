interface TiedBeltIconProps {
  beltColor?: string | null
  /** Franja central de los grados de dos colores (p. ej. Verde-Blanca). */
  beltSecondaryColor?: string | null
  className?: string
}

const DEFAULT_BELT_COLOR = '#FFFFFF'

const BAND = 'M2 9.5 Q24 14.5 46 9.5 V17.5 Q24 22.5 2 17.5 Z'
const LEFT_TAIL = 'M19.5 18.5 L10 32 L17 35.5 L25.5 21 Z'
const RIGHT_TAIL = 'M28.5 18.5 L38 32 L31 35.5 L22.5 21 Z'
const KNOT = 'M18.5 10.5 Q24 8 29.5 10.5 L28.5 20.5 Q24 23 19.5 20.5 Z'

/**
 * Cinturón de karate amarrado con el color del grado. Decorativo: el nombre del
 * grado lo aporta quien lo usa. El contorno hereda `currentColor` para que el
 * cinturón blanco y el negro se distingan en los dos temas.
 */
export function TiedBeltIcon({ beltColor, beltSecondaryColor, className = '' }: TiedBeltIconProps) {
  const color = beltColor ?? DEFAULT_BELT_COLOR
  return (
    <svg aria-hidden="true" className={className} fill={color} stroke="currentColor" strokeLinejoin="round" strokeWidth="1.5" viewBox="0 0 48 38">
      <path d={BAND} />
      {beltSecondaryColor && <path d="M2.8 13.5 Q24 18.5 45.2 13.5" fill="none" stroke={beltSecondaryColor} strokeWidth="2.5" />}
      <path d={RIGHT_TAIL} />
      {beltSecondaryColor && <path d="M26.5 21.5 L34 32.8" fill="none" stroke={beltSecondaryColor} strokeWidth="2.5" />}
      <path d={LEFT_TAIL} />
      {beltSecondaryColor && <path d="M21.5 21.5 L14 32.8" fill="none" stroke={beltSecondaryColor} strokeWidth="2.5" />}
      <path d={KNOT} />
    </svg>
  )
}
