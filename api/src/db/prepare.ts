import { requireEnv } from '../env';
import { prepareDatabase } from './prepare-database';

await prepareDatabase(requireEnv('DATABASE_URL'));
