/** Stands in for the voice connector. Nothing outside can reach a page, so nobody is connected. */
export const connectorApi = () => ({
  listUserGrants: () => Promise.resolve({ items: [] }),
  revokeGrant: () => Promise.resolve(),
});
