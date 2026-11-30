// Local development only. LOCAL_DATA_DIR lets two copies of the site run side by side on one computer
// (the Essential and Signature demos), each with its own embedded database and uploads.
// COOKIE_PREFIX keeps their sign-ins apart, because browsers share cookies across localhost ports.
export const LOCAL_DATA_DIR = (process.env.LOCAL_DATA_DIR || "./.data").replace(/\/$/, "");
export const COOKIE_PREFIX = (process.env.COOKIE_PREFIX || "hw").replace(/[^a-z0-9]/gi, "");
