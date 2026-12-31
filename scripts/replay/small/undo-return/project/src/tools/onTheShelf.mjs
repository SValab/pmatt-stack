import { openLoanOf } from "../store.mjs";

export const onTheShelf = ({ store }) => [...store.tools.values()].filter((tool) => !tool.retiredOn && !openLoanOf(store, tool.id)).map(({ id, name }) => ({ id, name }));
