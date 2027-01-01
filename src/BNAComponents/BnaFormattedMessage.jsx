import { cleanMathText } from '../utils/bnaAiClient';

function isEquationLine(line) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 85) return false;
  if (/^[-*•0-9]+[.)]\s/.test(trimmed)) return false;
  return (
    trimmed.includes('=') ||
    trimmed.includes('≈') ||
    trimmed.includes('→') ||
    /[²³⁴⁵⁶⁷⁸⁹₀₁₂₃₄₅₆⁷⁸⁹√]/.test(trimmed)
  );
}

const PUBLIC_LINKS = new Set([
  'https://www.bnaeducation.org/enrollment','https://www.bnaeducation.org/blueprints',
  'https://www.bnaeducation.org/past-papers','https://www.bnaeducation.org/courses',
  'https://www.bnaeducation.org/resources','https://www.bnaeducation.org','https://wa.me/923162527814'
]);
function renderStyledSpans(text, keyPrefix, publicLinks = false) {
  const tokens = text.split(/(\*\*[^*\n]+?\*\*|\*[^*\n]+?\*)/g);

  return tokens.map((tok, idx) => {
    if (tok.startsWith('**') && tok.endsWith('**')) {
      return <strong key={`${keyPrefix}-${idx}`}>{tok.slice(2, -2)}</strong>;
    }
    if (tok.startsWith('*') && tok.endsWith('*') && tok.length > 2) {
      return <em key={`${keyPrefix}-${idx}`}>{tok.slice(1, -1)}</em>;
    }
    if (publicLinks) {
      const pieces = tok.split(/(https:\/\/[^\s<>"']+)/g);
      return <span key={`${keyPrefix}-${idx}`}>{pieces.map((piece, i) => {
        const url = piece.replace(/[.,;!?۔،]+$/, '');
        const suffix = piece.slice(url.length);
        return PUBLIC_LINKS.has(url) ? <span key={i}><a href={url} target="_blank" rel="noopener noreferrer" className="bna-ai-public-link">{url.includes('wa.me') ? 'WhatsApp BNA' : url.endsWith('/enrollment') ? 'Official enrollment form' : url}</a>{suffix}</span> : piece;
      })}</span>;
    }
    return <span key={`${keyPrefix}-${idx}`}>{tok}</span>;
  });
}

function renderRichLine(line, keyPrefix, publicLinks = false) {
  const parts = line.split(
    /(\b[A-Za-z₀-₉]+[²³⁴⁵⁶⁷⁸⁹₀₁₂₃₄₅₆⁷⁸⁹]*\s*=\s*[^.\n,;]+|\b√\([^)\n]+\))/g
  );

  return parts.map((part, pIdx) => {
    if (!part) return null;
    const cleanPart = part.trim();
    const looksLikeFormula =
      cleanPart.length >= 3 &&
      cleanPart.length <= 45 &&
      (cleanPart.includes('=') || cleanPart.startsWith('√')) &&
      !/\s{2,}/.test(cleanPart);

    if (looksLikeFormula) {
      return (
        <span key={`${keyPrefix}-${pIdx}`} className="bna-ai-eq-inline">
          {cleanPart.replace(/\*\*/g, '')}
        </span>
      );
    }

    return renderStyledSpans(part, `${keyPrefix}-${pIdx}`, publicLinks);
  });
}

export default function BnaFormattedMessage({ text, publicLinks = false }) {
  const withoutTablesAndBr = (text || '')
    .replace(/<br\s*\/?>/gi, ' — ')
    .replace(/^\|.*\|$/gm, '')
    .replace(/^\|?[\s:-]+\|[\s|:-]*$/gm, '');

  const cleaned = cleanMathText(withoutTablesAndBr);
  const lines = cleaned.split('\n');

  return (
    <div className="bna-ai-formatted">
      {lines.map((line, idx) => {
        const trimmed = line.trim();

        if (!trimmed) {
          return <div key={idx} className="bna-ai-spacer" />;
        }

        if (/^-{3,}$/.test(trimmed)) {
          return <hr key={idx} className="bna-ai-divider" />;
        }

        const headingMatch = trimmed.match(/^#{1,4}\s+(.+)$/);
        if (headingMatch) {
          return (
            <h4 key={idx} className="bna-ai-heading">
              {renderStyledSpans(headingMatch[1].replace(/\*\*/g, ''), `h-${idx}`)}
            </h4>
          );
        }

        if (isEquationLine(trimmed)) {
          return (
            <div key={idx} className="bna-ai-eq-block">
              <span>{trimmed.replace(/\*\*/g, '')}</span>
            </div>
          );
        }

        const bulletMatch = trimmed.match(/^[-*•]\s+(.+)$/);
        if (bulletMatch) {
          return (
            <div key={idx} className="bna-ai-bullet">
              <span className="bna-ai-bullet-dot" aria-hidden="true">•</span>
              <div className="bna-ai-bullet-text">
                {renderRichLine(bulletMatch[1], `b-${idx}`, publicLinks)}
              </div>
            </div>
          );
        }

        const numberedMatch = trimmed.match(/^(\d+)[.)]\s+(.+)$/);
        if (numberedMatch) {
          return (
            <div key={idx} className="bna-ai-bullet">
              <span className="bna-ai-num-badge">{numberedMatch[1]}.</span>
              <div className="bna-ai-bullet-text">
                {renderRichLine(numberedMatch[2], `n-${idx}`, publicLinks)}
              </div>
            </div>
          );
        }

        return (
          <div key={idx} className="bna-ai-line">
            {renderRichLine(trimmed, `l-${idx}`, publicLinks)}
          </div>
        );
      })}
    </div>
  );
}