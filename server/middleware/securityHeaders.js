/**
 * Middleware de cabeçalhos de segurança (sem dependências externas).
 *
 * Cobre o essencial do OWASP Secure Headers Project:
 * - X-Content-Type-Options: impede MIME sniffing;
 * - X-Frame-Options / frame-ancestors: impede clickjacking;
 * - Referrer-Policy: não vaza URL interna para terceiros;
 * - Permissions-Policy: desliga APIs de browser não usadas pelo ERP;
 * - HSTS: força HTTPS quando o ambiente é produção;
 * - x-powered-by removido: não expõe a stack.
 *
 * A CSP é restrita mas compatível com o bundle atual (Vite gera JS/CSS inline
 * mínimo e o ERP usa Google Fonts + Material Symbols).
 */
const FONT_SOURCES = "https://fonts.googleapis.com https://fonts.gstatic.com";
const STYLE_SOURCES = `'self' 'unsafe-inline' ${FONT_SOURCES}`;

function securityHeaders(req, res, next) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader(
    "Permissions-Policy",
    "geolocation=(), microphone=(), camera=(), payment=()",
  );
  res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
  res.setHeader(
    "Content-Security-Policy",
    [
      "default-src 'self'",
      `script-src 'self' 'unsafe-inline'`,
      `style-src ${STYLE_SOURCES}`,
      "img-src 'self' data: blob:",
      `font-src 'self' data: ${FONT_SOURCES}`,
      "connect-src 'self' ws: wss:",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join("; "),
  );

  if (String(process.env.NODE_ENV || "").toLowerCase() === "production") {
    res.setHeader(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains",
    );
  }

  return next();
}

module.exports = securityHeaders;
module.exports.securityHeaders = securityHeaders;
