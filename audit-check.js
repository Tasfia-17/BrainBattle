// Simple utility function
function validateInput(data) {
  if (!data) return false;
  return typeof data === 'string' && data.length > 0;
}

module.exports = { validateInput };
