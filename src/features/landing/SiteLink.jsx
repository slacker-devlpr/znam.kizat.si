import { navigate } from './router.js';

// Povezava med javnimi stranmi: ohrani pravi href (odpiranje v novem zavihku,
// kopiranje, indeksiranje), navadne klike pa obravni brez ponovnega nalaganja.
export function SiteLink({ to, onClick, children, ...rest }) {
  const handleClick = (event) => {
    onClick?.(event);
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      (rest.target && rest.target !== '_self')
    ) {
      return;
    }
    event.preventDefault();
    navigate(to);
  };

  return (
    <a href={to} onClick={handleClick} {...rest}>
      {children}
    </a>
  );
}
