const jwt = require("jsonwebtoken");

// ========================================
// Verify JWT Token
// ========================================
const verifyToken = async (req, res, next) => {

    try {

        const authHeader = req.headers.authorization;

        // Token Missing
        if (!authHeader || !authHeader.startsWith("Bearer ")) {

            return res.status(401).json({
                success: false,
                message: "Access denied. Token not provided."
            });

        }

        // Get Token
        const token = authHeader.split(" ")[1];

        // Verify Token
        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET
        );

        if (!req.sessionValidated) await require("../services/loginSessions").validate(req, decoded, token);

        // Save User Data
        req.user = { ...decoded, ...(req.portalRole ? {portal_role:req.portalRole} : {}) };
        if (!req.user.client_id && req.clientInfo?.id) {
            req.user.client_id = req.clientInfo.id;
        }

        next();

    } catch (error) {

        return res.status(error.status || (error.name === "JsonWebTokenError" || error.name === "TokenExpiredError" ? 401 : 503)).json({
            success: false,
            code: error.code || ((error.name === "JsonWebTokenError" || error.name === "TokenExpiredError") ? "SESSION_ENDED" : undefined),
            message: error.status ? error.message : "Invalid or unavailable session."
        });

    }

};

module.exports = {
    verifyToken,
    authMiddleware: verifyToken
};
