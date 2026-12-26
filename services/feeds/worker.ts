import { serve } from './api'
import { D1Store, type Database } from './storage'
import { sync } from './sync'

import type { PublicationConfig } from './publication'

interface Env extends PublicationConfig { DB: Database; ENABLE_USGS?: string; ENABLE_ECB?: string }

function channels(env: Env) {
  return { usgs: env.ENABLE_USGS === 'true', ecb: env.ENABLE_ECB === 'true' }
}

export default {
  fetch(request: Request, env: Env) {
    return serve(request, new D1Store(env.DB), channels(env), Date.now(), env)
  },
  scheduled(controller: { scheduledTime: number }, env: Env) {
    return sync(new D1Store(env.DB), channels(env), controller.scheduledTime)
  },
}
