import { Zap } from 'lucide-react';
import { StreakLightning } from './StreakLightning.jsx';

export function ProgressBar({ value, className = '', streak, endingStreak = 0, onStreakEnd }) {
  const ending = streak === 0 && endingStreak >= 2;
  const displayedStreak = ending ? endingStreak : streak;
  const level = displayedStreak >= 5 ? 3 : displayedStreak >= 4 ? 2 : displayedStreak >= 3 ? 1 : 0;
  const bar = (
    <div
      className={`progress${className ? ` ${className}` : ''}`}
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className="progress__bar" style={{ width: `${value}%` }} />
    </div>
  );

  if (streak === undefined) return bar;

  return (
    <div className={`progress-streak progress-streak--${level}${ending ? ' progress-streak--ending' : ''}`}>
      {bar}
      {level > 0 && <StreakLightning level={level} />}
      {displayedStreak >= 2 && (
        <span
          className="progress-streak__badge"
          key={displayedStreak}
          aria-label={ending ? undefined : `Zaporedje: ${displayedStreak}`}
          aria-hidden={ending ? 'true' : undefined}
          onAnimationEnd={(event) => {
            if (ending && event.target === event.currentTarget && event.animationName === 'streak-die') {
              onStreakEnd?.();
            }
          }}
        >
          <Zap size={11} strokeWidth={1.75} aria-hidden="true" />
          <span>{displayedStreak}</span>
        </span>
      )}
    </div>
  );
}
