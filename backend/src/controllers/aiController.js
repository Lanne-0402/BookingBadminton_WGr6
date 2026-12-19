// @ts-check
const { aiAssistantService } = require("../services/aiAssistantService");

/**
 * POST /api/ai/assistant
 * @param {any} req
 * @param {any} res
 * @param {any} next
 */
const chatWithAssistant = async (req, res, next) => {
  try {
    const data = await aiAssistantService.handleMessage({
      message: req.body.message,
      history: req.body.history || [],
      context: req.body.context || {},
      userId: req.user?.id,
    });
    return res.json({
      success: true,
      data,
    });
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  chatWithAssistant,
};
