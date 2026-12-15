import test from 'node:test';
import assert from 'node:assert/strict';
import {directoryMetadata,orderAccounts,readDirectoryOptions} from '../frontend/lib/admin/directory';

test('admin directory orders the full result with stable ties, missing logins last, without mutation',()=>{
  const users=[
    {id:'z',email:'z@example.invalid',created_at:'2026-03-10',last_sign_in_at:null},
    {id:'b',email:'b@example.invalid',created_at:'2026-03-08',last_sign_in_at:'2026-03-09'},
    {id:'c',email:'c@example.invalid',created_at:'2026-03-07',last_sign_in_at:'2026-03-09'},
    {id:'a',email:'a@example.invalid',created_at:'2026-03-04',last_sign_in_at:'2026-03-10'},
  ];
  assert.deepEqual(orderAccounts(users,'login',false).map(v=>v.id),['a','b','c','z']);
  assert.deepEqual(orderAccounts(users,'login',true).map(v=>v.id),['b','c','a','z']);
  assert.deepEqual(orderAccounts(users,'email',true).map(v=>v.id),['a','b','c','z']);
  assert.deepEqual(orderAccounts(users,'created',true).map(v=>v.id),['a','c','b','z']);
  assert.deepEqual(users.map(v=>v.id),['z','b','c','a']);
});
test('directory projection limits metadata and validates sorting and pagination options',()=>{
  const projected=directoryMetadata({id:'a',created_at:'2026-03-10',user_metadata:{private:true},app_metadata:{provider:'email',other:'omit'}});
  assert.deepEqual(projected,{appMetadata:{provider:'email'},userMetadata:null});
  assert.deepEqual(readDirectoryOptions(new URLSearchParams('perPage=-9&sort=unknown&order=other')),{perPage:100,sort:'created',ascending:false});
  assert.deepEqual(readDirectoryOptions(new URLSearchParams('perPage=50&sort=confirmed&order=asc')),{perPage:50,sort:'confirmed',ascending:true});
});
