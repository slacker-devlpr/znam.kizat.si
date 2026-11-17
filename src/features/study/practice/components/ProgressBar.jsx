import { Zap } from 'lucide-react';
import { StreakLightning } from './StreakLightning.jsx';

export function ProgressBar({ value, className = '', streak }) {
  const level = streak >= 5 ? 2 : streak >= 4 ? 1 : 0;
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
    <div className={`progress-streak progress-streak--${level}`}>
      {bar}
      {level > 0 && <StreakLightning level={level} />}
      {streak >= 2 && (
        <span className="progress-streak__badge" key={streak} aria-label={`Zaporedje: ${streak}`}>
          <Zap size={11} strokeWidth={1.75} aria-hidden="true" />
          <span>{streak}</span>
        </span>
      )}
    </div>
  );
}
