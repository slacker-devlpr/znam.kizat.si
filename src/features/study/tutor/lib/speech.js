const BLOCK_ELEMENTS = new Set([
  'P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
  'LI', 'TR', 'TD', 'TH', 'PRE', 'BLOCKQUOTE', 'BR',
]);

export function getSpeechText(root) {
  const parts = [];
  const visit = (node) => {
    if (node.nodeType === 3) {
      parts.push(node.nodeValue);
      return;
    }
    if (node.nodeType !== 1) return;
    const tag = node.tagName.toUpperCase();
    if (
      tag === 'ANNOTATION' ||
      tag === 'SVG' ||
      node.classList.contains('katex-html') ||
      node.getAttribute('aria-hidden') === 'true' ||
      node.getAttribute('data-speech-skip') === 'true'
    ) return;
    if ((tag === 'MFRAC' || tag === 'MSUP') && node.childNodes.length === 2) {
      parts.push(' ');
      visit(node.childNodes[0]);
      parts.push(tag === 'MFRAC' ? ' deljeno z ' : ' na potenco ');
      visit(node.childNodes[1]);
      parts.push(' ');
      return;
    }
    const block = BLOCK_ELEMENTS.has(tag);
    if (block) parts.push(' ');
    for (const child of node.childNodes) visit(child);
    if (block) parts.push(' ');
  };
  visit(root);
  return parts.join('').replace(/\s+/g, ' ').trim();
}

export function splitSpeechText(text, maxLength = 200) {
  const chunks = [];
  let remaining = text.trim();
  while (remaining.length > maxLength) {
    const boundary = remaining.lastIndexOf(' ', maxLength);
    let end = boundary > 0 ? boundary : maxLength;
    if (
      end > 1 &&
      /[\uD800-\uDBFF]/.test(remaining[end - 1]) &&
      /[\uDC00-\uDFFF]/.test(remaining[end])
    ) end -= 1;
    chunks.push(remaining.slice(0, end));
    remaining = remaining.slice(end).trimStart();
  }
  if (remaining) chunks.push(remaining);
  return chunks;
}
