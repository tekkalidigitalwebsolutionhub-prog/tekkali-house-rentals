const test=require('node:test');
const assert=require('node:assert/strict');
const {hashPassword,checkPassword,signToken,readToken,publicMap}=require('../config/security');
process.env.AUTH_SECRET='test-only-ephemeral-secret-not-production';
test('password hashing and legacy verification',async()=>{const h=await hashPassword('TestPass123');assert.notEqual(h,'TestPass123');assert(await checkPassword('TestPass123',h));assert.equal(await checkPassword('wrong',h),false);assert(await checkPassword('old','old'));assert.notEqual(h,await hashPassword('TestPass123'));});
test('signed sessions reject modified, expired and malformed tokens',()=>{const t=signToken({kind:'user',id:'123'});assert.equal(readToken(t).id,'123');assert.equal(readToken(t+'x'),null);assert.equal(readToken('bad'),null);assert.equal(readToken(signToken({kind:'user'},-1)),null);});
test('exact map remains private without explicit consent',()=>{assert.equal(publicMap({gpsLocation:'18.6,84.2'}),'');assert.match(publicMap({publishLocation:true,gpsLocation:'18.6,84.2'}),/google.com\/maps/);assert.equal(publicMap({publishLocation:true,googleMapsUrl:'javascript:alert(1)'}),'');assert.equal(publicMap({publishLocation:true,googleMapsUrl:'https://example.com/'}),'');});
