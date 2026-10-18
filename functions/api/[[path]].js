import { dispatch } from "../../api/feynman.mjs";
import { dispatchAuth } from "../../api/auth.mjs";
import { dispatchTranscript } from "../../api/transcript.mjs";

export async function onRequest(context) {
  const path = new URL(context.request.url).pathname;
  if (path.startsWith("/api/transcript")) {
    return dispatchTranscript(context.request, context.env);
  }
  if (
    path.startsWith("/api/auth") ||
    path.startsWith("/api/book") ||
    path.startsWith("/api/run") ||
    path.startsWith("/api/prefs")
  ) {
    return dispatchAuth(context.request, context.env);
  }
  return dispatch(context.request, context.env);
}
