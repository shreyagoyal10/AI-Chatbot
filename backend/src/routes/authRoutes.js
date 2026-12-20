const crypto = require("crypto");
const express = require("express");
const requireAuth = require("../middleware/authMiddleware");
const {
  registerUser,
  loginUser,
  getUserProfile,
} = require("../services/authService");

const router = express.Router();

function isValidAdminSecret(providedSecret) {
  const configured = process.env.ADMIN_SECRET;
  if (!configured || typeof providedSecret !== "string") {
    return false;
  }

  const a = Buffer.from(configured, "utf8");
  const b = Buffer.from(providedSecret, "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

router.post("/register", async (req, res) => {
  try {
    if (!process.env.ADMIN_SECRET) {
      return res.status(403).json({
        success: false,
        error: "Public registration is disabled. Contact an administrator.",
      });
    }

    if (!isValidAdminSecret(req.headers["x-admin-secret"])) {
      return res.status(403).json({
        success: false,
        error: "Forbidden: valid admin secret required to create accounts.",
      });
    }

    const { userId, name, password } = req.body || {};
    const result = await registerUser({ userId, name, password });

    res.status(201).json({
      success: true,
      ...result,
    });
  } catch (error) {
    console.error("Register error:", error.message);
    res.status(error.statusCode || 500).json({
      success: false,
      error: error.statusCode ? error.message : "Unable to register user",
    });
  }
});

router.post("/login", async (req, res) => {
  try {
    const { userId, password } = req.body || {};
    const result = await loginUser({ userId, password });

    res.json({
      success: true,
      ...result,
    });
  } catch (error) {
    console.error("Login error:", error.message);
    res.status(error.statusCode || 500).json({
      success: false,
      error: error.statusCode ? error.message : "Unable to log in",
    });
  }
});

router.get("/me", requireAuth, async (req, res) => {
  try {
    const user = await getUserProfile(req.user.userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        error: "User not found",
      });
    }

    res.json({
      success: true,
      user,
    });
  } catch (error) {
    console.error("Profile error:", error.message);
    res.status(500).json({
      success: false,
      error: "Unable to fetch user profile",
    });
  }
});

module.exports = router;