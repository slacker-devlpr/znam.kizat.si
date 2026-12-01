import { useId, useState } from 'react';
import { Sparkles } from 'lucide-react';
import {
  EXTRACT_COST,
  TOKEN_CAP,
  TOKEN_DAILY,
  TOKEN_START,
  TUTOR_COST,
  conversionsLabel,
  creditsLabel,
  messagesLabel,
} from '../credits.js';

const MAX_CONVERSIONS = Math.floor(TOKEN_START / EXTRACT_COST);

// Račun s krediti: koliko sporočil tutorju ostane, ko porabiš nekaj pretvorb gradiva.
export function CreditPlanner() {
  const id = useId();
  const [conversions, setConversions] = useState(5);
  const used = conversions * EXTRACT_COST;
  const left = TOKEN_START - used;
  const messages = Math.floor(left / TUTOR_COST);
  const dailyConversions = Math.floor(TOKEN_DAILY / EXTRACT_COST);

  return (
    <div className="plan">
      <div className="plan__head">
        <Sparkles size={18} strokeWidth={1.75} aria-hidden="true" />
        <h3 className="plan__title">Kaj lahko narediš z začetnimi krediti?</h3>
      </div>

      <label className="plan__label" htmlFor={id}>
        Koliko gradiv bi pretvoril/-a v flashcarde?
        <output className="plan__value" htmlFor={id}>
          {conversions}
        </output>
      </label>
      <input
        id={id}
        className="plan__range"
        type="range"
        min="0"
        max={MAX_CONVERSIONS}
        step="1"
        value={conversions}
        onChange={(event) => setConversions(Number(event.target.value))}
      />

      <div
        className="plan__bar"
        role="img"
        aria-label={`${creditsLabel(used)} za pretvorbe, ${creditsLabel(left)} ostane`}
      >
        <span className="plan__seg plan__seg--used" style={{ width: `${(used / TOKEN_START) * 100}%` }} />
        <span className="plan__seg plan__seg--left" style={{ width: `${(left / TOKEN_START) * 100}%` }} />
      </div>

      <p className="plan__result" aria-live="polite">
        <strong>{conversionsLabel(conversions)}</strong> porabi {creditsLabel(used)}. Ostane ti{' '}
        {creditsLabel(left)}, kar je še do <strong>{messagesLabel(messages)}</strong> tutorju.
      </p>
      <p className="plan__note">
        Vsak dan se ti prišteje {creditsLabel(TOKEN_DAILY)} (skupaj največ {TOKEN_CAP}). To je na
        primer {conversionsLabel(dailyConversions)} ali {messagesLabel(TOKEN_DAILY / TUTOR_COST)}{' '}
        tutorju na dan. Ročno ustvarjanje kartic, vadba in deljenje kreditov ne porabijo.
      </p>
    </div>
  );
}
