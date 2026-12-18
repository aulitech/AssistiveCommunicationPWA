// **Remote help's housekeeping**, every five minutes: whatever the server keeps
// to introduce a helper is taken away once its time is up — see `sweep` in
// `helper.ts`. Scheduled, so it is never reached by an address, and needs no
// redirect.

import { blobStore, sweep } from './helper'

export default async (): Promise<Response> => {
  await sweep(blobStore(), Date.now())
  return new Response(null, { status: 204 })
}

export const config = { schedule: '*/5 * * * *' }
