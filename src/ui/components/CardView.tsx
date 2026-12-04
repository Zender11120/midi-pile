import { CARD_NAME_FR, type Card } from '../../engine/cards.ts';
import { CARD_EMOJI, CARD_SHORT_FR } from '../text/cards.ts';

/** `xl` : la carte posée en grand sur la table ; elle suit la taille de la rue. */
type Size = 'xl' | 'lg' | 'md' | 'sm';

/** Face d'une carte : valeur, emoji du rôle, nom. */
export function CardFace({ card, size = 'md' }: { card: Card; size?: Size }) {
  return (
    <span className={`card card--${size} card--v${card}`}>
      <span className="card__value">{card}</span>
      <span className="card__emoji" aria-hidden="true">
        {CARD_EMOJI[card]}
      </span>
      <span className="card__name">{size === 'xl' || size === 'lg' ? CARD_NAME_FR[card] : CARD_SHORT_FR[card]}</span>
    </span>
  );
}

/** Dos de carte (main d'un adversaire). */
export function CardBack({ size = 'sm' }: { size?: Size }) {
  return <span className={`card card--${size} card--back`} aria-hidden="true" />;
}
