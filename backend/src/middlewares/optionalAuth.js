// @ts-check
const jwt = require("jsonwebtoken");

/**
 * Optional JWT parser: populates `req.user` when a valid Bearer token is present,
 * otherwise leaves `req.user` undefined and continues without error.
 *
 * @param {import("express").Request & { user?: { id: string, email: string, role: string } }} req
 * @param {import("express").Response} _res
 * @param {import("express").NextFunction} next
 */
const optionalAuthenticate = (req, _res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return next();
  }

  const token = authHeader.split(" ")[1];
  const secret = process.env.JWT_ACCESS_SECRET;
  if (!token || !secret) {
    return next();
  }

  try {
    const decoded = /** @type {{ id: string, email: string, role: string }} */ (
      jwt.verify(token, secret)
    );
    req.user = {
      id: decoded.id,
      email: decoded.email,
      role: decoded.role,
    };
  } catch {
    // Public endpoint: ignore malformed or expired optional token.
  }

  return next();
};

module.exports = { optionalAuthenticate };
