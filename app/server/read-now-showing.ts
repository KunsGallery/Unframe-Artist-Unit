import { findNowShowing } from "./now-showing";
import { listPublicDocuments, readChallengeDocument, readPublicDocument } from "./public-firestore";

/** Never delays or blocks a mail: gives up after three seconds. */
export async function readNowShowing() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), 3000); });
  try {
    return await Promise.race([findNowShowing({
      list: (fields) => listPublicDocuments("exhibitions", fields),
      readProfile: (slug) => readPublicDocument("public_profiles", slug),
      readChallenge: readChallengeDocument,
    }), limit]);
  } catch { return null; } finally { clearTimeout(timer); }
}
