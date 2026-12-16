import pg from 'pg';
import {postgresOptions} from './postgres-options.mjs';

const {Pool}=pg;
let pool;

export function getPool(){
 const url=process.env.DATABASE_URL;
 if(!url)throw new Error('DATABASE_URL belum dikonfigurasi di Vercel. Hubungkan Neon production terlebih dahulu.');
 if(!pool)pool=new Pool({...postgresOptions(url),max:4,idleTimeoutMillis:30000});
 return pool;
}
