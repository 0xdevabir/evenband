import "server-only";

export const demoEnabled = () => process.env.DEMO_ENABLED !== "false";
export const signupAllowed = () => process.env.ALLOW_SIGNUP !== "false";
export const appOrigin = () => process.env.APP_ORIGIN?.replace(/\/+$/, "") || null;
