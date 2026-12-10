const catalogError = (status, message) => Object.assign(new Error(message), { status });

const slugFromName = (name) => name
  .normalize("NFD")
  .replace(/\p{M}/gu, "")
  .toLowerCase()
  .replace(/đ/g, "d")
  .replace(/[^a-z0-9]+/g, "-")
  .replace(/^-+|-+$/g, "");

module.exports = { catalogError, slugFromName };
