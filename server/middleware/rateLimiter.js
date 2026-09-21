const rateLimit = (() => {
  const requests = new Map();

  const cleanup = () => {
    const now = Date.now();
    for (const [key, data] of requests.entries()) {
      if (now - data.lastReset > 60000) {
        requests.delete(key);
      }
    }
  };

  setInterval(cleanup, 30000);

  return (limit = 10, windowMs = 60000) => {
    return (req, res, next) => {
      const key = req.ip || req.connection.remoteAddress || "unknown";
      const now = Date.now();

      if (!requests.has(key)) {
        requests.set(key, { count: 0, lastReset: now });
      }

      const data = requests.get(key);

      if (now - data.lastReset > windowMs) {
        data.count = 0;
        data.lastReset = now;
      }

      data.count += 1;

      if (data.count > limit) {
        return res
          .status(429)
          .json({ error: "Muitas requisições. Tente novamente em 1 minuto." });
      }

      return next();
    };
  };
})();

module.exports = rateLimit;
