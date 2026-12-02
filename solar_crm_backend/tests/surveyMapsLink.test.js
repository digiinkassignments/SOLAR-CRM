const test=require('node:test'),assert=require('node:assert/strict');
const booking=require('../services/surveyBooking');
const site={site_address:'42 Green Road, Jaipur',landmark:'City school'};
test('shared Maps links save without coordinates and legacy coordinates remain supported',()=>{
 for(const link of ['https://maps.app.goo.gl/abc123','https://goo.gl/maps/abc123','https://www.google.com/maps?q=26.91,75.78','https://maps.google.co.in/?q=Jaipur']){
  const result=booking.location({...site,google_maps_link:link});assert.equal(result.google_maps_link,link);assert.equal(result.site_latitude,null);assert.equal(result.site_longitude,null);
 }
 assert.equal(booking.location({...site,site_latitude:26.91,site_longitude:75.78}).site_latitude,26.91);
 assert.equal(booking.location(site).google_maps_link,null);
});
test('invalid or unrelated links are rejected',()=>{
 for(const link of ['javascript:alert(1)','http://maps.app.goo.gl/test','https://google.evil.com/maps','https://example.com','https://google.com/search?q=test','https://maps.app.goo.gl@evil.com'])assert.throws(()=>booking.location({...site,google_maps_link:link}),{status:400});
});
