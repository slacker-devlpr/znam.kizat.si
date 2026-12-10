export const BOOKMARK_SCROLL_THRESHOLD = 8;

export function hasMeaningfulScroll(
  { scrollHeight = 0, clientHeight = 0, scrollTop = 0 },
  position = scrollTop,
) {
  return (
    scrollHeight - clientHeight > BOOKMARK_SCROLL_THRESHOLD &&
    position > BOOKMARK_SCROLL_THRESHOLD
  );
}
