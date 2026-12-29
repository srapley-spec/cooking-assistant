/** Stands in for the connection to a model. The page has no key, so it only ever gives examples. */
export const claudeModel = {
  isExample: false,
  ask: () => Promise.reject(new Error('There is no model in the preview')),
};
