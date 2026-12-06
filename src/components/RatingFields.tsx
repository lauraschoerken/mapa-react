import { useId, useState } from 'react'
import { Star } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { detailedRatings, ratingDimensions } from '../models'
import type { ReviewInput } from '../models'

function StarRating({ name, label, initial, required = false }: { name: string; label: string; initial: number | null; required?: boolean }) {
  const { t } = useTranslation()
  const id = useId()
  const [value, setValue] = useState(initial)
  const [hover, setHover] = useState<number | null>(null)
  const displayed = hover ?? value
  return <fieldset className="star-rating">
    <legend>{t(label)}</legend>
    <div className="star-options" onMouseLeave={() => setHover(null)}>
      {Array.from({ length: 10 }, (_, index) => {
        const rating = index + 1
        const description = t('{{rating}} de 10 ({{percent}} %)', { rating, percent: rating * 10 })
        return <label className="star-option" key={rating} title={description} onMouseEnter={() => setHover(rating)}>
          <input type="radio" name={name} value={rating} required={required} checked={value === rating} onChange={() => setValue(rating)} aria-label={description} aria-describedby={`${id}-value`} />
          <Star aria-hidden="true" className={displayed !== null && rating <= displayed ? 'filled' : ''} />
        </label>
      })}
    </div>
    <output id={`${id}-value`} aria-live="polite">{displayed === null ? t('No aplica / sin valorar') : `${displayed}/10 · ${displayed * 10} %`}</output>
    {!required && <label className="unrated-option"><input type="radio" name={name} value="" checked={value === null} onChange={() => setValue(null)} />{t('No aplica / sin valorar')}</label>}
  </fieldset>
}

export default function RatingFields({ initial = {} }: { initial?: Partial<ReviewInput> }) {
  const { t } = useTranslation()
  return <>
    <StarRating name="rating" label="Nota general (1–10)" initial={initial.rating ?? 7} required />
    <fieldset className="detailed-rating-form"><legend>{t('Valora los detalles (opcional)')}</legend>
      {detailedRatings.map(({ field, dimension }) => <StarRating key={field} name={field} label={ratingDimensions[dimension]} initial={initial[field] ?? null} />)}
    </fieldset>
    <p className="muted small">{t('Si un apartado no aplica a este sitio, déjalo sin valorar.')}</p>
  </>
}
