/**
 * Boardroom — POST /api/boardroom { action, ... }
 * Authorization: Bearer <save key> for everything but register and leaderboard.
 * See lib/boardroom.js.
 */
const { handler } = require("../lib/boardroom");

module.exports = function boardroom(req, res) {
  return handler(req, res);
};
