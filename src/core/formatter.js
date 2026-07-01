// Markdown-like text to HTML formatting

function formatExplanation(text) {
  let html = escapeHtml(text);

  // Headings (## Heading)
  html = html.replace(/^###\s+(.+)$/gm, "<h4>$1</h4>");
  html = html.replace(/^##\s+(.+)$/gm, "<h3>$1</h3>");

  // Bold
  html = html.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>");

  // Italic
  html = html.replace(/\*(.*?)\*/g, "<em>$1</em>");

  // Inline code
  html = html.replace(/`([^`]+)`/g, "<code>$1</code>");

  // List items first, then wrap only consecutive runs to avoid swallowing unrelated content.
  html = html.replace(/^[-•*]\s+(.+)$/gm, '<li data-list="ul">$1</li>');
  html = html.replace(/^\d+\.\s+(.+)$/gm, '<li data-list="ol">$1</li>');
  html = html.replace(/(?:^<li data-list="ul">.*<\/li>\n?)+/gm, (match) => {
    const items = match.replace(/\n/g, "").replace(/ data-list="ul"/g, "");
    return `<ul>${items}</ul>`;
  });
  html = html.replace(/(?:^<li data-list="ol">.*<\/li>\n?)+/gm, (match) => {
    const items = match.replace(/\n/g, "").replace(/ data-list="ol"/g, "");
    return `<ol>${items}</ol>`;
  });

  // Paragraphs from double newlines (but not inside lists)
  html = html.replace(/\n\n/g, "</p><p>");
  html = html.replace(/\n/g, "<br>");
  html = `<p>${html}</p>`;

  // Clean up empty paragraphs around block elements
  html = html.replace(/<p>(<(?:ul|ol|h[1-6])>)/g, "$1");
  html = html.replace(/(<\/(?:ul|ol|h[1-6])>)<\/p>/g, "$1");

  return html;
}

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}
