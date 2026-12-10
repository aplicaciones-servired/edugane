import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const envPath = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '.env');
dotenv.config({ path: envPath });
