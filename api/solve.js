import { createHandler } from '../server.mjs';

// Keep one handler per warm instance. Counters are instance-local, not global.
export default createHandler();
