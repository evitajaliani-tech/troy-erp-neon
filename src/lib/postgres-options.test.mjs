import test from 'node:test';
import assert from 'node:assert/strict';
import {postgresOptions} from './postgres-options.mjs';

const base='postgresql://sample%40user:a%2Bb%2Fc%23%40@db.invalid:5432/example';

test('The pool uses explicit full verification without changing credentials or channel binding',()=>{
 for(const mode of ['prefer','require','verify-ca','verify-full']){
  const {connectionString,ssl}=postgresOptions(base+'?sslmode='+mode+'&channel_binding=require');
  assert.equal(connectionString,base+'?sslmode=verify-full&channel_binding=require');
  assert.equal(ssl,undefined);
 }
});

test('Explicit libpq semantics and certificate URLs remain intact',()=>{
 for(const str of ['?sslmode=require&uselibpqcompat=true','?sslrootcert=%2Ftmp%2Ftest.crt','?sslmode=verify-full&sslcert=client.crt&sslkey=client.key']){
  assert.equal(postgresOptions(base+str).connectionString,base+str);
 }
});

test('A plain URL retains strict certificate verification and the existing timeout',()=>{
 assert.deepEqual(postgresOptions(base),{connectionString:base,connectionTimeoutMillis:12000,ssl:{rejectUnauthorized:true}});
});
