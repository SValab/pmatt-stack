export const withdrawOffer = ({ store, toolId }) => {
  const line = store.lines.get(toolId);
  if (line) store.lines.set(toolId, line.map((place) => ({ ...place, offeredOn: null })));
};
