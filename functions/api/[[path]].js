import { dispatch } from "../../api/feynman.mjs";

export async function onRequest(context) {
  return dispatch(context.request, context.env);
}
