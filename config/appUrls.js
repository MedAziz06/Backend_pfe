const trimTrailingSlash = (value) => String(value || '').replace(/\/+$/, '');

const withLeadingSlash = (path = '') => (path.startsWith('/') ? path : `/${path}`);

const getClientUrl = () => trimTrailingSlash(process.env.CLIENT_URL || 'http://localhost:5173');

const clientUrl = (path = '') => `${getClientUrl()}${withLeadingSlash(path)}`;

const getServerUrl = () => {
  const fallbackPort = process.env.PORT || 5000;
  return trimTrailingSlash(process.env.SERVER_URL || process.env.API_URL || `http://localhost:${fallbackPort}`);
};

const serverAssetUrl = (path) => {
  if (!path || typeof path !== 'string') return '';
  if (/^(https?:|data:|blob:)/i.test(path)) return path;

  const normalizedPath = path.replace(/\\/g, '/').replace(/^\/+/, '');
  return `${getServerUrl()}/${normalizedPath}`;
};

module.exports = {
  getClientUrl,
  clientUrl,
  getServerUrl,
  serverAssetUrl,
};
