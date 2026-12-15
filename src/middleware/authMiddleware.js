const jwt = require("jsonwebtoken");

function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      success: false,
      error: "Unauthorized: missing Bearer token",
    });
  }

  if (!process.env.JWT_SECRET) {
    return res.status(500).json({
      success: false,
      error: "JWT_SECRET is not configured",
    });
  }

  const token = authHeader.slice(7).trim();

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.user = {
      id: payload.id,
      userId: payload.userId,
      name: payload.name,
    };
    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      error: "Unauthorized: invalid or expired token",
    });
  }
}

module.exports = requireAuth